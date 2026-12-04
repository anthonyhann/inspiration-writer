import { randomBytes } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { normalizeOpenAiBaseUrl } from '@iw/adapters'
import type { GeneratedImage, ImageGenerationInput } from '@iw/shared'
import { SecretStore } from './secrets.ts'
import { Store } from './store.ts'

interface ImageProviderResponse {
  data?: Array<{
    b64_json?: string
    url?: string
    revised_prompt?: string
  }>
}

function imageError(code: string, message: string): Error {
  return Object.assign(new Error(message), { code })
}

function imageSize(aspectRatio: string | undefined, configured?: string): string {
  if (configured?.trim()) return configured.trim()
  if (aspectRatio === '3:4') return '1024x1536'
  return '1536x1024'
}

function extensionFor(contentType: string | null, buffer: Buffer): string {
  if (contentType?.includes('jpeg') || contentType?.includes('jpg')) return 'jpg'
  if (contentType?.includes('webp')) return 'webp'
  if (buffer[0] === 0xff && buffer[1] === 0xd8) return 'jpg'
  if (buffer[0] === 0x52 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x46) return 'webp'
  return 'png'
}

export class ImageService {
  private readonly store: Store
  private readonly secrets: SecretStore

  constructor(store: Store, secrets: SecretStore) {
    this.store = store
    this.secrets = secrets
  }

  list(itemId: string): GeneratedImage[] {
    return this.store.generatedImages(itemId)
  }

  async generate(input: ImageGenerationInput): Promise<GeneratedImage> {
    const config = this.secrets.imageConfig()
    if (!config) throw imageError('IMAGE_MODEL_NOT_CONFIGURED', '请先在设置 → 模型连接配置图片模型')
    const prompt = input.prompt?.trim().slice(0, 2400)
    if (!prompt) throw imageError('IMAGE_PROMPT_EMPTY', '图片提示词不能为空')
    const size = imageSize(input.aspectRatio, input.size || config.size)
    const endpoint = `${normalizeOpenAiBaseUrl(config.baseUrl)}/images/generations`
    const headers: Record<string, string> = { 'content-type': 'application/json' }
    if (config.apiKey) headers.authorization = `Bearer ${config.apiKey}`
    const request = {
      model: config.model,
      prompt: [
        prompt,
        'Editorial illustration for a Chinese social media creator.',
        'No text, no letters, no watermark, no logos.',
      ].join('\n'),
      n: 1,
      size,
      response_format: 'b64_json',
    }
    let response = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(120_000),
    })
    if (!response.ok && response.status === 400) {
      const retry = { ...request }
      delete (retry as { response_format?: string }).response_format
      response = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(retry),
        signal: AbortSignal.timeout(120_000),
      })
    }
    if (!response.ok) {
      const text = await response.text().catch(() => '')
      throw imageError('IMAGE_GENERATION_FAILED', `图片模型 HTTP ${response.status}${text ? ` · ${text.slice(0, 240)}` : ''}`)
    }
    const data = await response.json() as ImageProviderResponse
    const image = data.data?.[0]
    if (!image) throw imageError('IMAGE_EMPTY', '图片模型没有返回图片')
    let buffer: Buffer
    let contentType: string | null = null
    if (image.b64_json) {
      const raw = image.b64_json.replace(/^data:image\/[a-z0-9+.-]+;base64,/i, '')
      buffer = Buffer.from(raw, 'base64')
    } else if (image.url) {
      const downloaded = await fetch(image.url, {
        headers: config.apiKey ? { authorization: `Bearer ${config.apiKey}` } : {},
        signal: AbortSignal.timeout(60_000),
      })
      if (!downloaded.ok) throw imageError('IMAGE_DOWNLOAD_FAILED', `图片下载失败 HTTP ${downloaded.status}`)
      contentType = downloaded.headers.get('content-type')
      buffer = Buffer.from(await downloaded.arrayBuffer())
    } else {
      throw imageError('IMAGE_EMPTY', '图片模型没有返回 b64_json 或 url')
    }
    if (!buffer.length) throw imageError('IMAGE_EMPTY', '图片内容为空')
    const ext = extensionFor(contentType, buffer)
    const dir = join(this.store.filesDir(), 'generated')
    mkdirSync(dir, { recursive: true })
    const filename = `img_${Date.now().toString(36)}${randomBytes(4).toString('hex')}.${ext}`
    writeFileSync(join(dir, filename), buffer)
    const record: GeneratedImage = {
      id: `gen_${Date.now().toString(36)}${randomBytes(4).toString('hex')}`,
      itemId: input.itemId,
      ...(input.productionId ? { productionId: input.productionId } : {}),
      kind: input.kind === 'cover' ? 'cover' : 'image',
      ...(typeof input.index === 'number' ? { index: Math.max(0, Math.round(input.index)) } : {}),
      prompt,
      ...(input.caption?.trim() ? { caption: input.caption.trim().slice(0, 200) } : {}),
      url: `/files/generated/${filename}`,
      model: config.model,
      createdAt: new Date().toISOString(),
    }
    this.store.saveGeneratedImage(record)
    return record
  }

  async test(): Promise<{ ok: boolean; latencyMs: number; detail: string }> {
    const config = this.secrets.imageConfig()
    if (!config) return { ok: false, latencyMs: 0, detail: '还没有配置图片模型' }
    const started = Date.now()
    try {
      const response = await fetch(`${normalizeOpenAiBaseUrl(config.baseUrl)}/models`, {
        headers: { authorization: `Bearer ${config.apiKey}` },
        signal: AbortSignal.timeout(8_000),
      })
      if (response.ok) {
        return { ok: true, latencyMs: Date.now() - started, detail: `图片端点已连通 · ${config.model}` }
      }
      if (response.status === 404) {
        return { ok: true, latencyMs: Date.now() - started, detail: '图片端点可达，未暴露 /models；直接生成即可' }
      }
      return { ok: false, latencyMs: Date.now() - started, detail: `HTTP ${response.status}` }
    } catch (error) {
      return { ok: false, latencyMs: Date.now() - started, detail: error instanceof Error ? error.message : '连接失败' }
    }
  }
}
