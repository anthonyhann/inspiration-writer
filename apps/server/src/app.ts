import { randomBytes } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { Hono } from 'hono'
import type { Context } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { streamSSE } from 'hono/streaming'
import { serveStatic } from '@hono/node-server/serve-static'
import { join, resolve } from 'node:path'
import { createAdapter, normalizeOpenAiBaseUrl, type ApiLlmConfig } from '@iw/adapters'
import { DRAFT_FORMATS, newId, type DraftFormat } from '@iw/core'
import type {
  ByokProfileInput,
  CollectRunLog,
  CollectRunSummary,
  ImageGenerationInput,
  ImageProviderInput,
  PerformanceSnapshot,
  PerformanceSnapshotInput,
  ProviderInput,
  Settings,
  TopicSourceId,
  TopicTrack,
  User,
} from '@iw/shared'
import { TOPIC_TRACKS } from '@iw/shared'
import { CHANNEL_PROFILES } from '@iw/channels'
import { Store } from './store.ts'
import { SecretStore } from './secrets.ts'
import { ProductionManager } from './production.ts'
import { ChannelService } from './channels.ts'
import { ImageService } from './images.ts'
import { EmailError, type EmailPurpose, type EmailService } from './email.ts'
import { detectLocalRuntimes, testLocalRuntime } from './local-runtimes.ts'
import { collectTopics, importTopicFromUrl } from './collector.ts'
import { hashPassword, MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH, verifyPassword } from './passwords.ts'

interface AppOptions {
  store: Store
  secrets: SecretStore
  production: ProductionManager
  channels: ChannelService
  images: ImageService
  email: EmailService
  staticDir?: string
}

type Variables = {
  user: User
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const PUBLIC_AUTH_PATHS = new Set([
  '/api/health',
  '/api/auth/login',
  '/api/auth/register',
  '/api/auth/email/send',
  '/api/auth/email/status',
  '/api/auth/password/reset',
  '/api/auth/logout',
  '/api/auth/me',
])
const MEDIA_TYPES: Record<string, { kind: 'image' | 'video'; ext: string; limit: number }> = {
  'image/jpeg': { kind: 'image', ext: '.jpg', limit: 20 * 1024 * 1024 },
  'image/png': { kind: 'image', ext: '.png', limit: 20 * 1024 * 1024 },
  'image/webp': { kind: 'image', ext: '.webp', limit: 20 * 1024 * 1024 },
  'image/gif': { kind: 'image', ext: '.gif', limit: 20 * 1024 * 1024 },
  'video/mp4': { kind: 'video', ext: '.mp4', limit: 120 * 1024 * 1024 },
  'video/quicktime': { kind: 'video', ext: '.mov', limit: 120 * 1024 * 1024 },
  'video/webm': { kind: 'video', ext: '.webm', limit: 120 * 1024 * 1024 },
}

const TOPIC_SOURCE_IDS: TopicSourceId[] = ['hacker-news', 'product-hunt', 'devto']

function isTopicTrack(value: unknown): value is TopicTrack {
  return typeof value === 'string' && (TOPIC_TRACKS as readonly string[]).includes(value)
}

function isTopicSource(value: unknown): value is TopicSourceId {
  return typeof value === 'string' && (TOPIC_SOURCE_IDS as string[]).includes(value)
}

function metricValue(value: unknown): number {
  const numeric = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(numeric) ? Math.max(0, Math.min(1_000_000_000_000, Math.round(numeric))) : 0
}

function performanceTime(value: unknown): string {
  if (typeof value === 'string' && value.trim()) {
    const parsed = new Date(value)
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString()
  }
  return new Date().toISOString()
}

function collectStatus(failedSources: number, added: number): CollectRunSummary['status'] {
  if (failedSources === 0) return 'done'
  return added > 0 ? 'partial' : 'failed'
}

function normalizeEmail(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase().slice(0, 254) : ''
}

function validEmail(email: string): boolean {
  return EMAIL_RE.test(email)
}

function validPassword(password: string): boolean {
  return password.length >= MIN_PASSWORD_LENGTH && password.length <= MAX_PASSWORD_LENGTH
}

type EmailErrorStatus = 400 | 409 | 429 | 502 | 503

function emailErrorResponse(c: Context, error: unknown) {
  if (error instanceof EmailError) {
    if (error.retryAfter) c.header('Retry-After', String(error.retryAfter))
    return c.json({
      error: error.code,
      message: error.message,
      ...(error.retryAfter ? { retryAfter: error.retryAfter } : {}),
    }, error.status as EmailErrorStatus)
  }
  console.error('[iw:email] unexpected error', error)
  return c.json({ error: 'EMAIL_FAILED', message: '邮件验证失败，请稍后重试' }, 500)
}

export function createApp({ store, secrets, production, channels, images, email: emailService, staticDir }: AppOptions) {
  const app = new Hono<{ Variables: Variables }>()

  app.use('/api/*', async (c, next) => {
    if (PUBLIC_AUTH_PATHS.has(c.req.path)) return next()
    const token = getCookie(c, 'iw_session') ?? c.req.header('authorization')?.replace(/^Bearer\s+/i, '')
    const user = store.getSession(token)
    if (!user) return c.json({ error: 'AUTH_REQUIRED', message: '请先登录' }, 401)
    c.set('user', user)
    await next()
  })

  app.get('/api/health', c => c.json({ ok: true, service: 'iw-server', at: new Date().toISOString() }))

  app.get('/api/auth/email/status', c => c.json({ email: emailService.info }))

  app.post('/api/auth/email/send', async c => {
    const body = await c.req.json().catch(() => ({})) as {
      email?: unknown
      purpose?: unknown
      deviceId?: unknown
    }
    const address = normalizeEmail(body.email)
    const purpose: EmailPurpose | null =
      body.purpose === 'register' || body.purpose === 'reset_password' ? body.purpose : null
    if (!validEmail(address)) {
      return c.json({ error: 'INVALID_EMAIL', message: '请输入有效的邮箱地址' }, 400)
    }
    if (!purpose) {
      return c.json({ error: 'INVALID_PURPOSE', message: '验证码用途无效' }, 400)
    }
    try {
      const result = await emailService.sendCode({
        email: address,
        purpose,
        ...(typeof body.deviceId === 'string' ? { deviceId: body.deviceId } : {}),
      })
      return c.json(result)
    } catch (error) {
      return emailErrorResponse(c, error)
    }
  })

  app.post('/api/auth/register', async c => {
    const body = await c.req.json().catch(() => ({})) as {
      email?: unknown
      password?: unknown
      challengeId?: unknown
      code?: unknown
      remember?: unknown
      deviceId?: string
      deviceName?: string
    }
    const email = normalizeEmail(body.email)
    const password = typeof body.password === 'string' ? body.password : ''
    if (!validEmail(email)) {
      return c.json({ error: 'INVALID_EMAIL', message: '请输入有效的邮箱地址' }, 400)
    }
    if (!validPassword(password)) {
      return c.json({ error: 'INVALID_PASSWORD', message: `密码至少 ${MIN_PASSWORD_LENGTH} 位，最多 ${MAX_PASSWORD_LENGTH} 位` }, 400)
    }
    if (store.account(email)) {
      return c.json({ error: 'EMAIL_TAKEN', message: '这个邮箱已经有本机账号，请直接登录' }, 409)
    }
    const challengeId = typeof body.challengeId === 'string' ? body.challengeId.trim() : ''
    const code = typeof body.code === 'string' ? body.code.trim() : ''
    if (!challengeId || !code) {
      return c.json({ error: 'EMAIL_CODE_REQUIRED', message: '请先获取邮箱验证码' }, 400)
    }
    let verification: { verifiedAt: string; provider: string }
    try {
      verification = emailService.verifyCode({ challengeId, email, code, purpose: 'register' })
    } catch (error) {
      return emailErrorResponse(c, error)
    }
    const user = store.createAccount(email, hashPassword(password), {
      verifiedAt: verification.verifiedAt,
      provider: verification.provider,
    })
    const remember = body.remember !== false
    const session = store.createSession(email, body.deviceId, body.deviceName, remember)
    setCookie(c, 'iw_session', session.token, {
      httpOnly: true,
      sameSite: 'Lax',
      path: '/',
      ...(remember ? { maxAge: 30 * 24 * 60 * 60 } : {}),
    })
    return c.json({ user })
  })

  app.post('/api/auth/login', async c => {
    const body = await c.req.json().catch(() => ({})) as {
      email?: unknown
      password?: unknown
      remember?: unknown
      deviceId?: string
      deviceName?: string
    }
    const email = normalizeEmail(body.email)
    const password = typeof body.password === 'string' ? body.password : ''
    if (!validEmail(email)) {
      return c.json({ error: 'INVALID_EMAIL', message: '请输入有效的邮箱地址' }, 400)
    }
    const account = store.account(email)
    if (!account || !verifyPassword(password, account.passwordHash)) {
      return c.json({ error: 'INVALID_CREDENTIALS', message: '邮箱或密码不正确；第一次使用请先注册' }, 401)
    }
    const remember = body.remember !== false
    const session = store.createSession(email, body.deviceId, body.deviceName, remember)
    setCookie(c, 'iw_session', session.token, {
      httpOnly: true,
      sameSite: 'Lax',
      path: '/',
      ...(remember ? { maxAge: 30 * 24 * 60 * 60 } : {}),
    })
    return c.json({ user: session.user })
  })

  app.post('/api/auth/logout', c => {
    store.deleteSession(getCookie(c, 'iw_session'))
    deleteCookie(c, 'iw_session', { path: '/' })
    return c.json({ ok: true })
  })

  app.get('/api/auth/me', c => {
    const token = getCookie(c, 'iw_session') ?? c.req.header('authorization')?.replace(/^Bearer\s+/i, '')
    const user = store.getSession(token)
    if (!user) return c.json({ error: 'AUTH_REQUIRED', message: '请先登录' }, 401)
    return c.json({ user })
  })

  app.post('/api/auth/password', async c => {
    const body = await c.req.json().catch(() => ({})) as {
      currentPassword?: unknown
      newPassword?: unknown
    }
    const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : ''
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : ''
    const user = c.get('user')
    const account = store.account(user.id)
    if (!account || !verifyPassword(currentPassword, account.passwordHash)) {
      return c.json({ error: 'INVALID_PASSWORD', message: '当前密码不正确' }, 400)
    }
    if (!validPassword(newPassword)) {
      return c.json({ error: 'INVALID_NEW_PASSWORD', message: `新密码至少 ${MIN_PASSWORD_LENGTH} 位，最多 ${MAX_PASSWORD_LENGTH} 位` }, 400)
    }
    if (verifyPassword(newPassword, account.passwordHash)) {
      return c.json({ error: 'PASSWORD_UNCHANGED', message: '新密码不能和当前密码相同' }, 400)
    }
    store.updateAccountPassword(user.id, hashPassword(newPassword))
    const token = getCookie(c, 'iw_session') ?? c.req.header('authorization')?.replace(/^Bearer\s+/i, '')
    store.deleteOtherSessions(user.id, token)
    return c.json({ ok: true })
  })

  app.post('/api/auth/password/reset', async c => {
    const body = await c.req.json().catch(() => ({})) as {
      email?: unknown
      newPassword?: unknown
      challengeId?: unknown
      code?: unknown
      remember?: unknown
      deviceId?: string
      deviceName?: string
    }
    const address = normalizeEmail(body.email)
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : ''
    if (!validEmail(address)) {
      return c.json({ error: 'INVALID_EMAIL', message: '请输入有效的邮箱地址' }, 400)
    }
    if (!validPassword(newPassword)) {
      return c.json({ error: 'INVALID_NEW_PASSWORD', message: `新密码至少 ${MIN_PASSWORD_LENGTH} 位，最多 ${MAX_PASSWORD_LENGTH} 位` }, 400)
    }
    const account = store.account(address)
    if (!account) {
      return c.json({ error: 'EMAIL_NOT_FOUND', message: '这台电脑上没有这个本机账号' }, 404)
    }
    if (verifyPassword(newPassword, account.passwordHash)) {
      return c.json({ error: 'PASSWORD_UNCHANGED', message: '新密码不能和当前密码相同' }, 400)
    }
    const challengeId = typeof body.challengeId === 'string' ? body.challengeId.trim() : ''
    const code = typeof body.code === 'string' ? body.code.trim() : ''
    if (!challengeId || !code) {
      return c.json({ error: 'EMAIL_CODE_REQUIRED', message: '请先获取邮箱验证码' }, 400)
    }
    try {
      emailService.verifyCode({ challengeId, email: address, code, purpose: 'reset_password' })
    } catch (error) {
      return emailErrorResponse(c, error)
    }
    store.updateAccountPassword(address, hashPassword(newPassword))
    store.deleteOtherSessions(address)
    const remember = body.remember !== false
    const session = store.createSession(address, body.deviceId, body.deviceName, remember)
    setCookie(c, 'iw_session', session.token, {
      httpOnly: true,
      sameSite: 'Lax',
      path: '/',
      ...(remember ? { maxAge: 30 * 24 * 60 * 60 } : {}),
    })
    return c.json({ user: session.user, reset: true })
  })

  app.get('/api/devices', c => c.json({ devices: store.devices(c.get('user').id) }))

  app.get('/api/backups', c => c.json({ backups: store.backups() }))

  app.post('/api/backup', c => c.json({ backup: store.backup() }))

  app.post('/api/backups/:name/restore', c => {
    try {
      store.restore(c.req.param('name'))
      return c.json({ ok: true })
    } catch (error) {
      return c.json({ error: 'RESTORE_FAILED', message: error instanceof Error ? error.message : '恢复失败' }, 400)
    }
  })

  app.get('/api/state', c => {
    const state = store.loadState()
    return c.json({
      state,
      timeline: store.timeline(),
      canUndo: store.canUndo(),
      user: c.get('user'),
    })
  })

  app.get('/api/timeline', c => c.json({ timeline: store.timeline(200) }))

  app.post('/api/ops', async c => {
    const body = await c.req.json().catch(() => ({})) as {
      label?: string
      ops?: unknown
      actor?: string
      undoable?: boolean
    }
    if (!Array.isArray(body.ops)) {
      return c.json({ error: 'INVALID_OPS', message: 'ops 必须是数组' }, 400)
    }
    const applied = store.apply(body.label?.trim() || '界面操作', body.ops, body.actor || 'ui', {
      undoable: body.undoable !== false,
    })
    return c.json({
      state: applied.state,
      result: applied.result,
      entry: applied.entry,
      canUndo: store.canUndo(),
    })
  })

  app.post('/api/media', async c => {
    const body = await c.req.parseBody().catch(() => ({})) as Record<string, unknown>
    const raw = body.file
    const file = raw instanceof File
      ? raw
      : Array.isArray(raw) ? raw.find(item => item instanceof File) as File | undefined : undefined
    if (!file) return c.json({ error: 'MEDIA_REQUIRED', message: '请选择图片或视频' }, 400)
    const media = MEDIA_TYPES[file.type]
    if (!media) return c.json({ error: 'MEDIA_TYPE', message: '只支持 JPG、PNG、WebP、GIF、MP4、MOV、WebM' }, 400)
    if (file.size > media.limit) {
      return c.json({ error: 'MEDIA_TOO_LARGE', message: `文件过大，限制 ${Math.round(media.limit / 1024 / 1024)}MB` }, 413)
    }
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 4000) : ''
    const dir = join(store.filesDir(), 'uploads')
    mkdirSync(dir, { recursive: true })
    const filename = `${Date.now().toString(36)}-${randomBytes(6).toString('hex')}${media.ext}`
    const path = join(dir, filename)
    writeFileSync(path, Buffer.from(await file.arrayBuffer()))
    const fallback = file.name.replace(/\.[^.]+$/, '').trim()
    const title = note.split('\n')[0]?.trim().slice(0, 120)
      || fallback.slice(0, 120)
      || (media.kind === 'image' ? '图片灵感' : '视频灵感')
    const applied = store.apply('收集素材', [{
      op: 'add_item',
      kind: media.kind,
      title,
      body: note,
      url: `/files/uploads/${filename}`,
    }], 'ui')
    const itemId = applied.result.receipts.find(receipt => receipt.op === 'add_item')?.target
    return c.json({
      ok: applied.result.errors.length === 0,
      itemId,
      state: applied.state,
      timeline: store.timeline(),
      canUndo: store.canUndo(),
      result: applied.result,
    })
  })

  app.post('/api/undo', c => {
    const result = store.undo()
    return c.json({ ...result, canUndo: store.canUndo(), timeline: store.timeline() })
  })

  app.get('/api/settings', c => c.json({ settings: store.settings() }))

  app.put('/api/settings', async c => {
    const body = await c.req.json().catch(() => ({})) as Settings
    return c.json({ settings: store.updateSettings(body) })
  })

  app.get('/api/providers', c => c.json({ provider: secrets.provider() }))

  app.get('/api/local-runtimes', async c => c.json({ runtimes: await detectLocalRuntimes(true) }))

  app.put('/api/providers', async c => {
    const body = await c.req.json().catch(() => ({})) as Partial<ProviderInput>
    try {
      return c.json({
        provider: secrets.save({
          mode: body.mode === 'local' ? 'local' : 'api',
          baseUrl: body.baseUrl ?? '',
          model: body.model ?? '',
          apiKey: body.apiKey,
          runtime: body.runtime,
          command: body.command,
          args: body.args,
          profileId: body.profileId,
        }),
      })
    } catch (error) {
      return c.json({ error: 'INVALID_PROVIDER', message: error instanceof Error ? error.message : '保存模型配置失败' }, 400)
    }
  })

  app.get('/api/profiles', c => c.json({ profiles: secrets.profiles() }))

  app.post('/api/profiles', async c => {
    const body = await c.req.json().catch(() => ({})) as Partial<ByokProfileInput>
    try {
      return c.json({
        profile: secrets.saveProfile({
          id: body.id,
          name: typeof body.name === 'string' ? body.name : '',
          baseUrl: typeof body.baseUrl === 'string' ? body.baseUrl : '',
          model: typeof body.model === 'string' ? body.model : '',
          apiKey: body.apiKey,
        }),
        provider: secrets.provider(),
        profiles: secrets.profiles(),
      })
    } catch (error) {
      return c.json({ error: 'INVALID_PROFILE', message: error instanceof Error ? error.message : '保存 API 配置失败' }, 400)
    }
  })

  app.post('/api/profiles/:id/activate', c => {
    try {
      return c.json({ provider: secrets.activateProfile(c.req.param('id')), profiles: secrets.profiles() })
    } catch (error) {
      return c.json({ error: 'PROFILE_NOT_FOUND', message: error instanceof Error ? error.message : '找不到这个 API 配置' }, 404)
    }
  })

  app.delete('/api/profiles/:id', c => {
    const result = secrets.deleteProfile(c.req.param('id'))
    return c.json({ ok: result.ok, profiles: result.profiles, provider: secrets.provider() })
  })

  app.post('/api/profiles/:id/test', async c => {
    const profile = secrets.profiles().find(row => row.id === c.req.param('id'))
    const config = secrets.llmConfig()
    if (!profile || !config || config.transport !== 'api') {
      return c.json({ ok: false, latencyMs: 0, detail: '请先保存这个 API 配置的 Key' }, 404)
    }
    const probeConfig: ApiLlmConfig = {
      baseUrl: normalizeOpenAiBaseUrl(profile.baseUrl),
      model: profile.model,
      apiKey: config.apiKey,
    }
    try {
      return c.json(await createAdapter(probeConfig).healthcheck(AbortSignal.timeout(20_000)))
    } catch (error) {
      return c.json({ ok: false, latencyMs: 0, detail: error instanceof Error ? error.message : '测试失败' }, 400)
    }
  })

  app.post('/api/providers/test', async c => {
    const body = await c.req.json().catch(() => ({})) as Partial<ProviderInput>
    const savedProvider = secrets.provider()
    if (body.mode === 'local' || savedProvider.mode === 'local' && !body.baseUrl) {
      const runtime = body.runtime ?? savedProvider.runtime
      if (!runtime) return c.json({ ok: false, latencyMs: 0, detail: '请选择本机模型运行时' }, 400)
      const local = await testLocalRuntime({
        runtime,
        baseUrl: body.baseUrl?.trim() || savedProvider.baseUrl,
        command: body.command?.trim() || savedProvider.command,
        apiKey: body.apiKey?.trim(),
      })
      return c.json(local)
    }
    const saved = secrets.llmConfig()
    const savedApi = saved?.transport === 'api' ? saved : null
    const config: ApiLlmConfig = {
      baseUrl: normalizeOpenAiBaseUrl(body.baseUrl?.trim() || savedApi?.baseUrl || ''),
      model: body.model?.trim() || saved?.model || '',
      apiKey: body.apiKey?.trim() || savedApi?.apiKey || '',
    }
    if (!config.baseUrl || !config.model || !config.apiKey) {
      return c.json({ ok: false, latencyMs: 0, detail: '请先填写 Base URL、模型名和 API Key' }, 400)
    }
    const result = await createAdapter(config).healthcheck(AbortSignal.timeout(20_000))
    return c.json(result)
  })

  app.get('/api/image-provider', c => c.json({ provider: secrets.imageProvider() }))

  app.put('/api/image-provider', async c => {
    const body = await c.req.json().catch(() => ({})) as ImageProviderInput
    try {
      return c.json({ provider: secrets.saveImageProvider(body) })
    } catch (error) {
      return c.json({ error: 'INVALID_IMAGE_PROVIDER', message: error instanceof Error ? error.message : '保存图片模型失败' }, 400)
    }
  })

  app.post('/api/image-provider/test', async c => {
    return c.json(await images.test())
  })

  app.get('/api/images/:itemId', c => c.json({ images: images.list(c.req.param('itemId')) }))

  app.post('/api/images/generate', async c => {
    const body = await c.req.json().catch(() => ({})) as ImageGenerationInput
    if (!body.itemId || !body.prompt?.trim()) {
      return c.json({ error: 'INVALID_IMAGE_REQUEST', message: '缺少内容 ID 或图片提示词' }, 400)
    }
    const item = store.loadState().items.find(row => row.id === body.itemId)
    if (!item) return c.json({ error: 'ITEM_NOT_FOUND', message: '找不到这条内容' }, 404)
    try {
      return c.json({ image: await images.generate(body) })
    } catch (error) {
      const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : 'IMAGE_GENERATION_FAILED'
      return c.json({ error: code, message: error instanceof Error ? error.message : '图片生成失败' }, code === 'IMAGE_MODEL_NOT_CONFIGURED' || code === 'IMAGE_PROMPT_EMPTY' ? 400 : 502)
    }
  })

  app.post('/api/produce', async c => {
    const body = await c.req.json().catch(() => ({})) as {
      itemId?: string
      format?: string
      styleId?: string | null
      imageCount?: number
      shotCount?: number
      withScript?: boolean
      withTitle?: boolean
      brief?: string
      angle?: string
      opening?: string
      durationSeconds?: number
      visualStyle?: string
      aspectRatio?: string
      skillIds?: unknown
    }
    const state = store.loadState()
    const item = state.items.find(row => row.id === body.itemId)
    if (!item) return c.json({ error: 'ITEM_NOT_FOUND', message: '找不到这条内容' }, 404)
    const format = typeof body.format === 'string' && DRAFT_FORMATS.includes(body.format as DraftFormat)
      ? body.format as DraftFormat
      : undefined
    try {
      return c.json(await production.start(c.get('user').id, item, {
        format,
        styleId: typeof body.styleId === 'string' ? body.styleId : undefined,
        imageCount: typeof body.imageCount === 'number' ? body.imageCount : undefined,
        shotCount: typeof body.shotCount === 'number' ? body.shotCount : undefined,
        withScript: typeof body.withScript === 'boolean' ? body.withScript : undefined,
        withTitle: typeof body.withTitle === 'boolean' ? body.withTitle : undefined,
        brief: typeof body.brief === 'string' ? body.brief : undefined,
        angle: typeof body.angle === 'string' ? body.angle : undefined,
        opening: typeof body.opening === 'string' ? body.opening : undefined,
        durationSeconds: typeof body.durationSeconds === 'number' ? body.durationSeconds : undefined,
        visualStyle: typeof body.visualStyle === 'string' ? body.visualStyle : undefined,
        aspectRatio: typeof body.aspectRatio === 'string' ? body.aspectRatio : undefined,
        skillIds: Array.isArray(body.skillIds)
          ? body.skillIds.filter((id): id is string => typeof id === 'string').slice(0, 20)
          : undefined,
      }))
    } catch (error) {
      const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : ''
      return c.json({ error: code || 'PRODUCE_FAILED', message: error instanceof Error ? error.message : '成稿失败' }, code === 'TRIAL_EXHAUSTED' ? 402 : 500)
    }
  })

  app.get('/api/produce/:id', c => {
    const job = production.get(c.req.param('id'))
    if (!job) return c.json({ error: 'JOB_NOT_FOUND', message: '找不到这个成稿任务' }, 404)
    return c.json({ job })
  })

  app.get('/api/items/:itemId/production', c => {
    return c.json({ job: production.latestForItem(c.req.param('itemId')) ?? null })
  })

  app.get('/api/collect/candidates', c => {
    return c.json({ candidates: store.listTopicCandidates() })
  })

  app.get('/api/collect/logs', c => {
    const run = store.latestCollectRun()
    return c.json({ run: run ?? null, logs: run ? store.collectLogs(run.id, 200) : [] })
  })

  app.post('/api/collect/run', async c => {
    const body = await c.req.json().catch(() => ({})) as {
      tracks?: unknown
      sources?: unknown
      limit?: unknown
      recentDays?: unknown
    }
    const tracks = Array.isArray(body.tracks) ? body.tracks.filter(isTopicTrack) : [...TOPIC_TRACKS]
    const sources = Array.isArray(body.sources) ? body.sources.filter(isTopicSource) : [...TOPIC_SOURCE_IDS]
    if (!sources.length) {
      return c.json({ error: 'NO_SOURCE', message: '至少选择一个公开采集源；手动导入请在候选池单独添加链接' }, 400)
    }
    const limit = typeof body.limit === 'number' && Number.isFinite(body.limit) ? body.limit : 24
    const recentDays = typeof body.recentDays === 'number' && Number.isFinite(body.recentDays) ? body.recentDays : 7
    const startedAt = new Date().toISOString()
    try {
      const outcome = await collectTopics({
        tracks: tracks.length ? tracks : [...TOPIC_TRACKS],
        sources,
        limit,
        recentDays,
      })
      const dedupe = store.addTopicCandidates(outcome.candidates)
      const failedSources = outcome.sources.filter(source => source.status === 'warn').length
      const status = collectStatus(failedSources, dedupe.added)
      const finishedAt = new Date().toISOString()
      const logs: Omit<CollectRunLog, 'id' | 'runId'>[] = [...outcome.logs]
      if (dedupe.duplicates > 0) {
        logs.push({
          at: finishedAt,
          level: 'skip',
          source: '本地预检',
          title: '标题指纹去重',
          detail: '按归一化标题跨来源、跨批次比对，重复项没有再次写库。',
          amount: `跳过 ${dedupe.duplicates}`,
        })
      }
      logs.push({
        at: finishedAt,
        level: status === 'done' ? 'ok' : 'warn',
        source: '本轮完成',
        title: `${outcome.sources.length} 个源`,
        detail: `抓取候选 ${outcome.candidates.length} 条，新增 ${dedupe.added} 条，去重 ${dedupe.duplicates} 条。只保存元数据，正文留在原文。`,
        amount: `新增 ${dedupe.added}`,
      })
      const run: CollectRunSummary = {
        id: newId('run'),
        startedAt,
        finishedAt,
        status,
        added: dedupe.added,
        duplicates: dedupe.duplicates,
        failed: failedSources,
        sources: outcome.sources,
      }
      const savedLogs = store.saveCollectRun(run, logs)
      return c.json({
        run,
        logs: savedLogs,
        candidates: store.listTopicCandidates(),
      })
    } catch (error) {
      return c.json({
        error: 'COLLECT_FAILED',
        message: error instanceof Error ? error.message : '采集失败',
      }, 500)
    }
  })

  app.post('/api/collect/import', async c => {
    const body = await c.req.json().catch(() => ({})) as { url?: unknown; track?: unknown }
    const rawUrl = typeof body.url === 'string' ? body.url.trim() : ''
    if (!rawUrl) return c.json({ error: 'URL_REQUIRED', message: '请粘贴一个公开网页链接' }, 400)
    const requestedTrack = isTopicTrack(body.track) ? body.track : undefined
    const startedAt = new Date().toISOString()
    try {
      const draft = await importTopicFromUrl(rawUrl, requestedTrack)
      const dedupe = store.addTopicCandidates([draft])
      const candidate = dedupe.candidates[0] ?? dedupe.existing[0]
      const finishedAt = new Date().toISOString()
      const run: CollectRunSummary = {
        id: newId('run'),
        startedAt,
        finishedAt,
        status: 'done',
        added: dedupe.added,
        duplicates: dedupe.duplicates,
        failed: 0,
        sources: [{
          sourceId: 'manual',
          label: draft.sourceLabel,
          status: dedupe.duplicates ? 'skip' : 'ok',
          count: dedupe.added,
          detail: dedupe.duplicates ? '标题已存在，未重复写库' : '页面元数据已导入',
        }],
      }
      const logs = store.saveCollectRun(run, [{
        at: finishedAt,
        level: dedupe.duplicates ? 'skip' : 'ok',
        source: '手动导入',
        title: draft.sourceLabel,
        detail: dedupe.duplicates
          ? '标题归一化后已存在，返回原候选；没有重复保存。'
          : '只保存标题、摘要、作者与公开封面 URL，没有保存正文。',
        amount: dedupe.duplicates ? '去重' : '+1',
      }])
      return c.json({
        candidate,
        duplicate: dedupe.duplicates > 0,
        run,
        logs,
        candidates: store.listTopicCandidates(),
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : '链接导入失败'
      return c.json({ error: 'IMPORT_FAILED', message }, 400)
    }
  })

  app.post('/api/collect/send', async c => {
    const body = await c.req.json().catch(() => ({})) as { ids?: unknown }
    const ids = Array.isArray(body.ids)
      ? [...new Set(body.ids.filter((id): id is string => typeof id === 'string'))].slice(0, 50)
      : []
    if (!ids.length) return c.json({ error: 'IDS_REQUIRED', message: '请先选择候选' }, 400)
    const candidates = store.topicCandidatesByIds(ids)
    if (!candidates.length) return c.json({ error: 'CANDIDATE_NOT_FOUND', message: '找不到这些候选' }, 404)
    const pending = candidates.filter(candidate => !candidate.importedItemId)
    const operations = pending.map(candidate => ({
      op: 'add_item' as const,
      kind: 'link' as const,
      title: candidate.title,
      body: [
        candidate.summary,
        `来源：${candidate.sourceLabel} · ${candidate.track}`,
        candidate.signalDetail ? `信号：${candidate.signalDetail}` : '',
        `原文：${candidate.url}`,
      ].filter(Boolean).join('\n\n'),
      tags: ['选题', candidate.track, candidate.sourceLabel].slice(0, 4),
      url: candidate.url,
    }))
    const created = pending.length
      ? store.apply(`从选题送创作 ${pending.length} 条`, operations, 'ui')
      : null
    const receiptIds = (created?.result.receipts ?? [])
      .filter(receipt => receipt.op === 'add_item' && receipt.target)
      .map(receipt => receipt.target as string)
    const pairs = pending.map((candidate, index) => ({
      candidateId: candidate.id,
      itemId: receiptIds[index],
    })).filter(pair => Boolean(pair.itemId))
    store.markTopicCandidatesImported(pairs)
    const linked = new Map<string, string>()
    for (const candidate of candidates) {
      if (candidate.importedItemId) linked.set(candidate.id, candidate.importedItemId)
    }
    for (const pair of pairs) linked.set(pair.candidateId, pair.itemId)
    return c.json({
      ok: !created?.result.errors.length,
      itemIds: candidates.map(candidate => linked.get(candidate.id)).filter((id): id is string => Boolean(id)),
      created,
      errors: created?.result.errors ?? [],
      candidates: store.listTopicCandidates(),
    })
  })

  app.delete('/api/collect/candidates', async c => {
    const body = await c.req.json().catch(() => ({})) as { ids?: unknown }
    const ids = Array.isArray(body.ids)
      ? [...new Set(body.ids.filter((id): id is string => typeof id === 'string'))].slice(0, 200)
      : []
    if (!ids.length) return c.json({ error: 'IDS_REQUIRED', message: '请先选择候选' }, 400)
    const removed = store.deleteTopicCandidates(ids)
    return c.json({ ok: true, removed, candidates: store.listTopicCandidates() })
  })

  app.post('/api/produce/:id/cancel', c => {
    production.cancel(c.req.param('id'))
    return c.json({ ok: true })
  })

  app.get('/api/produce/:id/stream', c => {
    const job = production.get(c.req.param('id'))
    if (!job) return c.json({ error: 'JOB_NOT_FOUND', message: '找不到这个成稿任务' }, 404)
    return streamSSE(c, async stream => {
      await new Promise<void>(resolve => {
        let closed = false
        let unsubscribe: () => void = () => undefined
        const finish = () => {
          if (closed) return
          closed = true
          unsubscribe()
          resolve()
        }
        unsubscribe = production.subscribe(job.id, async (event, data) => {
          if (closed) return
          await stream.writeSSE({ event, data: JSON.stringify(data) })
          if (event === 'done') finish()
        })
        if (closed) unsubscribe()
        stream.onAbort(finish)
      })
    })
  })

  app.post('/api/channels/generate', async c => {
    const body = await c.req.json().catch(() => ({})) as { itemId?: string }
    if (!body.itemId) return c.json({ error: 'INVALID_ITEM', message: '缺少内容 ID' }, 400)
    try {
      return c.json({ drafts: await channels.generate(body.itemId) })
    } catch (error) {
      return c.json({ error: 'CHANNEL_GENERATE_FAILED', message: error instanceof Error ? error.message : '渠道版生成失败' }, 500)
    }
  })

  app.get('/api/channels/:itemId', c => c.json({ drafts: channels.list(c.req.param('itemId')) }))

  app.patch('/api/channels/draft/:id', async c => {
    const body = await c.req.json().catch(() => ({})) as { title?: string; body?: string; cta?: string; tags?: string[] }
    try {
      return c.json({ draft: channels.update(c.req.param('id'), body) })
    } catch (error) {
      return c.json({ error: 'CHANNEL_UPDATE_FAILED', message: error instanceof Error ? error.message : '保存失败' }, 404)
    }
  })

  app.get('/api/performance/:itemId', c => {
    const itemId = c.req.param('itemId')
    return c.json({
      snapshots: store.performanceSnapshots(itemId),
      report: store.performanceReport(itemId),
    })
  })

  app.post('/api/performance', async c => {
    const body = await c.req.json().catch(() => ({})) as PerformanceSnapshotInput
    if (!body.itemId || !body.channel) {
      return c.json({ error: 'INVALID_PERFORMANCE', message: '缺少内容 ID 或渠道' }, 400)
    }
    const item = store.loadState().items.find(row => row.id === body.itemId)
    if (!item) return c.json({ error: 'ITEM_NOT_FOUND', message: '找不到这条内容' }, 404)
    const profile = CHANNEL_PROFILES[body.channel as keyof typeof CHANNEL_PROFILES]
    const now = new Date().toISOString()
    const production = store.latestProduction(body.itemId)
    const snapshot: PerformanceSnapshot = {
      id: `perf_${Date.now().toString(36)}${randomBytes(4).toString('hex')}`,
      itemId: body.itemId,
      ...(body.productionId || production?.id ? { productionId: body.productionId || production?.id } : {}),
      channel: body.channel,
      label: body.label?.trim().slice(0, 40) || profile?.label || body.channel,
      ...(body.url?.trim() ? { url: body.url.trim().slice(0, 500) } : {}),
      views: metricValue(body.views),
      likes: metricValue(body.likes),
      saves: metricValue(body.saves),
      comments: metricValue(body.comments),
      shares: metricValue(body.shares),
      follows: metricValue(body.follows),
      capturedAt: performanceTime(body.capturedAt),
      createdAt: now,
    }
    store.savePerformanceSnapshot(snapshot)
    return c.json({ snapshot, report: store.performanceReport(body.itemId) })
  })

  app.delete('/api/performance/:id', c => {
    return c.json({ ok: store.deletePerformanceSnapshot(c.req.param('id')) })
  })

  app.post('/api/export', async c => {
    const body = await c.req.json().catch(() => ({})) as { itemId?: string }
    if (!body.itemId) return c.json({ error: 'INVALID_ITEM', message: '缺少内容 ID' }, 400)
    try {
      return c.json(channels.exportPackage(body.itemId))
    } catch (error) {
      const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : 'EXPORT_FAILED'
      return c.json({ error: code, message: error instanceof Error ? error.message : '出包失败' }, code === 'VALIDATION_BLOCKED' ? 409 : 500)
    }
  })

  app.get('/api/publish', c => c.json({ jobs: store.publishJobs() }))

  app.post('/api/publish/create', async c => {
    const body = await c.req.json().catch(() => ({})) as { itemId?: string }
    if (!body.itemId) return c.json({ error: 'INVALID_ITEM', message: '缺少内容 ID' }, 400)
    return c.json({ jobs: store.createPublishJobs(body.itemId) })
  })

  app.get('/api/publish/:id', c => {
    const job = store.publishJob(c.req.param('id'))
    if (!job) return c.json({ error: 'JOB_NOT_FOUND', message: '找不到发布任务' }, 404)
    return c.json({ job })
  })

  app.post('/api/publish/:id/review', async c => {
    const body = await c.req.json().catch(() => ({})) as { pass?: boolean; note?: string }
    const job = store.publishJob(c.req.param('id'))
    if (!job) return c.json({ error: 'JOB_NOT_FOUND', message: '找不到发布任务' }, 404)
    const next = store.updatePublishJob(job.id, body.pass
      ? { status: 'approved', approvedAt: new Date().toISOString(), error: undefined }
      : { status: 'manual', error: body.note?.trim() || '审核退回' })
    return c.json({ job: next })
  })

  app.post('/api/publish/:id/schedule', async c => {
    const body = await c.req.json().catch(() => ({})) as { scheduledAt?: string }
    if (!body.scheduledAt || Number.isNaN(Date.parse(body.scheduledAt))) {
      return c.json({ error: 'INVALID_TIME', message: '请提供有效的排期时间' }, 400)
    }
    const next = store.updatePublishJob(c.req.param('id'), { scheduledAt: new Date(body.scheduledAt).toISOString() })
    return next ? c.json({ job: next }) : c.json({ error: 'JOB_NOT_FOUND', message: '找不到发布任务' }, 404)
  })

  app.post('/api/publish/:id/export', c => {
    const job = store.publishJob(c.req.param('id'))
    if (!job) return c.json({ error: 'JOB_NOT_FOUND', message: '找不到发布任务' }, 404)
    try {
      const result = channels.exportPackage(job.itemId)
      const next = store.updatePublishJob(job.id, { exportPath: result.path })
      return c.json({ job: next, export: result })
    } catch (error) {
      const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : 'EXPORT_FAILED'
      return c.json({ error: code, message: error instanceof Error ? error.message : '出包失败' }, code === 'VALIDATION_BLOCKED' ? 409 : 500)
    }
  })

  app.post('/api/publish/:id/mark', async c => {
    const body = await c.req.json().catch(() => ({})) as { link?: string }
    const next = store.updatePublishJob(c.req.param('id'), {
      status: 'published',
      publishedAt: new Date().toISOString(),
      link: body.link?.trim() || undefined,
    })
    return next ? c.json({ job: next }) : c.json({ error: 'JOB_NOT_FOUND', message: '找不到发布任务' }, 404)
  })

  app.post('/api/publish/:id/manual', c => {
    const next = store.updatePublishJob(c.req.param('id'), { status: 'manual', error: '已转人工出包' })
    return next ? c.json({ job: next }) : c.json({ error: 'JOB_NOT_FOUND', message: '找不到发布任务' }, 404)
  })

  app.use('/files/*', serveStatic({
    root: store.filesDir(),
    rewriteRequestPath: path => path.replace(/^\/files/, ''),
  }))

  if (staticDir) {
    const root = resolve(staticDir)
    app.use('/*', serveStatic({ root }))
    app.get('*', serveStatic({ path: 'index.html', root }))
  }

  return app
}
