import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import test from 'node:test'
import { ImageService } from '../src/images.ts'
import { SecretStore } from '../src/secrets.ts'
import { Store } from '../src/store.ts'

const TINY_PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZlS8AAAAASUVORK5CYII='

test('图片模型：BYOK 生成后保存本机文件，并且保存文本模型不会清掉图片配置', async () => {
  let received: Record<string, unknown> = {}
  const api = createServer(async (request, response) => {
    let body = ''
    for await (const chunk of request) body += String(chunk)
    received = JSON.parse(body) as Record<string, unknown>
    response.writeHead(200, { 'content-type': 'application/json' })
    response.end(JSON.stringify({ data: [{ b64_json: TINY_PNG }] }))
  })
  await new Promise<void>(resolve => api.listen(0, '127.0.0.1', resolve))
  const address = api.address()
  const port = typeof address === 'object' && address ? address.port : 0
  const dataDir = mkdtempSync(join(tmpdir(), 'iw-images-'))
  const store = new Store(dataDir)
  const secrets = new SecretStore(dataDir)
  const images = new ImageService(store, secrets)
  try {
    const item = store.loadState().items[0]
    secrets.saveImageProvider({
      baseUrl: `http://127.0.0.1:${port}/v1`,
      model: 'image-test',
      apiKey: 'image-key',
    })
    assert.equal(secrets.imageProvider().configured, true)

    const generated = await images.generate({
      itemId: item.id,
      productionId: 'prd_test',
      kind: 'cover',
      prompt: '一支放在桌面的黑色钢笔，编辑摄影，无文字',
      aspectRatio: '16:9',
    })
    assert.equal(received.model, 'image-test')
    assert.equal(received.size, '1536x1024')
    assert.match(generated.url, /^\/files\/generated\//)
    assert.ok(existsSync(join(store.filesDir(), 'generated', basename(generated.url))))
    assert.equal(images.list(item.id).length, 1)
    assert.deepEqual(store.generatedImages(item.id)[0].kind, 'cover')

    secrets.save({
      mode: 'api',
      baseUrl: 'mock://local',
      model: 'local-structure',
      apiKey: 'text-key',
    })
    assert.equal(secrets.imageConfig()?.model, 'image-test')
    assert.equal(secrets.imageProvider().configured, true)
  } finally {
    store.close()
    rmSync(dataDir, { recursive: true, force: true })
    await new Promise<void>(resolve => api.close(() => resolve()))
  }
})
