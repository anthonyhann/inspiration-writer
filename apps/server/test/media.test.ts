import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { startServer } from '../src/index.ts'

test('收集箱：图片上传后生成灵感卡，并能从本机文件地址读取', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'iw-media-'))
  const server = await startServer({ dataDir, port: 0 })
  const base = `http://127.0.0.1:${server.port}`
  try {
    const login = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'media@example.com', password: 'media-password', deviceId: 'media-test', deviceName: 'Media Test' }),
    })
    const cookie = login.headers.get('set-cookie')?.split(';')[0]
    assert.ok(cookie)

    const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    const form = new FormData()
    form.append('file', new Blob([bytes], { type: 'image/png' }), '灵感截图.png')
    form.append('note', '这张图适合做封面的灵感。')
    const upload = await fetch(`${base}/api/media`, {
      method: 'POST',
      headers: { cookie: cookie! },
      body: form,
    })
    assert.equal(upload.status, 200)
    const result = await upload.json() as {
      itemId: string
      state: { items: { id: string; kind: string; title: string; body: string; url?: string }[] }
    }
    const item = result.state.items.find(row => row.id === result.itemId)
    assert.ok(item)
    assert.equal(item.kind, 'image')
    assert.equal(item.title, '这张图适合做封面的灵感。')
    assert.equal(item.body, '这张图适合做封面的灵感。')
    assert.match(item.url ?? '', /^\/files\/uploads\//)

    const media = await fetch(`${base}${item.url}`)
    assert.equal(media.status, 200)
    assert.deepEqual(new Uint8Array(await media.arrayBuffer()), bytes)
  } finally {
    await new Promise<void>(resolve => {
      server.close()
      resolve()
    })
    rmSync(dataDir, { recursive: true, force: true })
  }
})
