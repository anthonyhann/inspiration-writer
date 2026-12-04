import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { startServer } from '../src/index.ts'
import { registerAccount } from './auth-helper.ts'

test('本地服务：登录 → 记灵感 → 时间线 → 回退 → 结构草稿', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'iw-server-'))
  const exportDir = mkdtempSync(join(tmpdir(), 'iw-export-'))
  const server = await startServer({ dataDir, port: 0 })
  const base = `http://127.0.0.1:${server.port}`

  try {
    const health = await fetch(`${base}/api/health`).then(response => response.json())
    assert.equal(health.ok, true)

    const badLogin = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'not-an-email', password: '12345678' }),
    })
    assert.equal(badLogin.status, 400)

    const register = await registerAccount(base, {
      email: 'writer@example.com',
      password: 'correct-horse',
      remember: true,
      deviceId: 'device-test-1',
      deviceName: 'Test Mac',
    })
    assert.equal(register.status, 200)
    const registerBody = await register.json()
    assert.equal(registerBody.user.email, 'writer@example.com')

    const duplicate = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'writer@example.com', password: 'another-pass' }),
    })
    assert.equal(duplicate.status, 409)

    const wrongLogin = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'writer@example.com', password: 'wrong-password' }),
    })
    assert.equal(wrongLogin.status, 401)

    const login = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'writer@example.com', password: 'correct-horse', remember: true, deviceId: 'device-test-1', deviceName: 'Test Mac' }),
    })
    assert.equal(login.status, 200)
    const loginBody = await login.json()
    assert.equal(loginBody.user.email, 'writer@example.com')
    const cookie = login.headers.get('set-cookie')?.split(';')[0]
    assert.ok(cookie?.startsWith('iw_session='))

    const before = await fetch(`${base}/api/state`, { headers: { cookie: cookie! } }).then(response => response.json())
    assert.ok(Array.isArray(before.state.items))
    assert.ok(before.state.items.length >= 3, '首次启动应有示例数据')

    const applied = await fetch(`${base}/api/ops`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: cookie! },
      body: JSON.stringify({
        label: '记下一条测试灵感',
        ops: [{ op: 'add_item', kind: 'note', title: '测试灵感', body: '一条来自测试的想法' }],
      }),
    }).then(response => response.json())
    assert.equal(applied.result.errors.length, 0)
    assert.equal(applied.state.items.length, before.state.items.length + 1)
    assert.equal(applied.entry.actor, 'ui')
    assert.ok(applied.entry.seq > 0)

    const undo = await fetch(`${base}/api/undo`, {
      method: 'POST',
      headers: { cookie: cookie! },
    }).then(response => response.json())
    assert.equal(undo.ok, true)
    assert.equal(undo.state.items.length, before.state.items.length)

    const itemId = undo.state.items[0].id
    const started = await fetch(`${base}/api/produce`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: cookie! },
      body: JSON.stringify({ itemId }),
    }).then(response => response.json())
    assert.equal(started.mock, true)
    assert.ok(started.jobId)

    let job: {
      status: string
      degraded: boolean
      article: string
      plan?: {
        coverText: string
        shots: { visual: string; voice: string }[]
        facts: { claim: string }[]
        blueprint?: { claims: { text: string }[]; sections: { heading: string; claimIds: string[] }[] }
      }
    } | null = null
    for (let index = 0; index < 80; index++) {
      const result = await fetch(`${base}/api/produce/${started.jobId}`, { headers: { cookie: cookie! } }).then(response => response.json())
      job = result.job
      if (!job || job.status !== 'running') break
      await new Promise(resolve => setTimeout(resolve, 40))
    }
    assert.ok(job)
    assert.equal(job.status, 'done')
    assert.equal(job.degraded, true)
    assert.match(job.article, /## 01 /)
    assert.equal(job.plan?.shots.length, 6)
    assert.ok(job.plan?.coverText)
    assert.match(job.plan?.shots[0]?.voice ?? '', /内容工作流参考/)
    assert.ok(job.plan?.blueprint, '本地 Mock 链路也应生成内容蓝图')
    assert.ok((job.plan?.blueprint?.sections.length ?? 0) >= 3)
    assert.ok(job.plan?.blueprint?.sections.every(section => section.claimIds.length > 0))
    const latest = await fetch(`${base}/api/items/${itemId}/production`, { headers: { cookie: cookie! } }).then(response => response.json())
    assert.equal(latest.job.id, started.jobId)
    assert.equal(latest.job.article, job.article)

    const provider = await fetch(`${base}/api/providers`, { headers: { cookie: cookie! } }).then(response => response.json())
    assert.equal(provider.provider.configured, false)
    const saved = await fetch(`${base}/api/providers`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', cookie: cookie! },
      body: JSON.stringify({ baseUrl: 'mock://local', model: 'local-structure', apiKey: 'test-key' }),
    }).then(response => response.json())
    assert.equal(saved.provider.configured, true)
    const tested = await fetch(`${base}/api/providers/test`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: cookie! },
      body: JSON.stringify({ baseUrl: 'mock://local', model: 'local-structure', apiKey: 'test-key' }),
    }).then(response => response.json())
    assert.equal(tested.ok, true)

    const sse = await fetch(`${base}/api/produce/${started.jobId}/stream`, { headers: { cookie: cookie! } })
    assert.match(sse.headers.get('content-type') ?? '', /text\/event-stream/)
    const sseText = await sse.text()
    assert.match(sseText, /event: snapshot/)
    assert.match(sseText, /event: done/)

    const channelResult = await fetch(`${base}/api/channels/generate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: cookie! },
      body: JSON.stringify({ itemId }),
    }).then(response => response.json())
    assert.equal(channelResult.drafts.length, 6)
    assert.equal(channelResult.drafts.filter((draft: { status: string }) => draft.status === 'blocked').length, 0)

    const firstPerformance = await fetch(`${base}/api/performance`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: cookie! },
      body: JSON.stringify({
        itemId,
        channel: 'xiaohongshu',
        views: 1000,
        likes: 80,
        saves: 40,
        comments: 10,
        shares: 5,
        follows: 8,
      }),
    }).then(response => response.json())
    assert.equal(firstPerformance.report.channels.length, 1)
    assert.equal(firstPerformance.report.totals.views, 1000)
    assert.equal(firstPerformance.report.totals.engagementRate, 0.135)

    const secondPerformance = await fetch(`${base}/api/performance`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: cookie! },
      body: JSON.stringify({
        itemId,
        channel: 'xiaohongshu',
        views: 2000,
        likes: 200,
        saves: 80,
        comments: 20,
        shares: 20,
        follows: 20,
      }),
    }).then(response => response.json())
    assert.equal(secondPerformance.report.totals.views, 2000)
    assert.equal(secondPerformance.report.totals.engagementRate, 0.16)
    assert.equal(secondPerformance.report.totals.followRate, 0.01)

    const performanceList = await fetch(`${base}/api/performance/${itemId}`, {
      headers: { cookie: cookie! },
    }).then(response => response.json())
    assert.equal(performanceList.report.snapshotCount, 2)
    assert.equal(performanceList.snapshots.length, 2)
    const deletedPerformance = await fetch(`${base}/api/performance/${firstPerformance.snapshot.id}`, {
      method: 'DELETE',
      headers: { cookie: cookie! },
    }).then(response => response.json())
    assert.equal(deletedPerformance.ok, true)

    await fetch(`${base}/api/settings`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', cookie: cookie! },
      body: JSON.stringify({ exportDir }),
    })
    const exported = await fetch(`${base}/api/export`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: cookie! },
      body: JSON.stringify({ itemId }),
    }).then(response => response.json())
    assert.ok(existsSync(exported.path))
    assert.ok(existsSync(join(exported.path, 'SHA256SUMS.txt')))
    assert.match(readFileSync(join(exported.path, 'publish-checklist.md'), 'utf8'), /手发步骤/)

    const createdJobs = await fetch(`${base}/api/publish/create`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: cookie! },
      body: JSON.stringify({ itemId }),
    }).then(response => response.json())
    assert.equal(createdJobs.jobs.length, 6)
    const firstJob = createdJobs.jobs[0]
    const reviewed = await fetch(`${base}/api/publish/${firstJob.id}/review`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: cookie! },
      body: JSON.stringify({ pass: true }),
    }).then(response => response.json())
    assert.equal(reviewed.job.status, 'approved')
    const rescheduled = await fetch(`${base}/api/publish/${firstJob.id}/schedule`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: cookie! },
      body: JSON.stringify({ scheduledAt: '2026-11-24T20:00:00.000Z' }),
    }).then(response => response.json())
    assert.equal(rescheduled.job.scheduledAt, '2026-11-24T20:00:00.000Z')
    const exportedJob = await fetch(`${base}/api/publish/${firstJob.id}/export`, {
      method: 'POST',
      headers: { cookie: cookie! },
    }).then(response => response.json())
    assert.ok(exportedJob.export.path)
    const marked = await fetch(`${base}/api/publish/${firstJob.id}/mark`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: cookie! },
      body: JSON.stringify({ link: 'https://example.com/post' }),
    }).then(response => response.json())
    assert.equal(marked.job.status, 'published')

    const backup = await fetch(`${base}/api/backup`, {
      method: 'POST',
      headers: { cookie: cookie! },
    }).then(response => response.json())
    assert.ok(existsSync(join(backup.backup.path, 'manifest.json')))
    assert.ok(existsSync(join(backup.backup.path, 'app.sqlite')))

    const beforeRestore = await fetch(`${base}/api/state`, { headers: { cookie: cookie! } }).then(response => response.json())
    await fetch(`${base}/api/ops`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: cookie! },
      body: JSON.stringify({ label: '备份后新增', ops: [{ op: 'add_item', kind: 'note', title: '备份后新增' }] }),
    })
    const restored = await fetch(`${base}/api/backups/${backup.backup.name}/restore`, {
      method: 'POST',
      headers: { cookie: cookie! },
    })
    assert.equal(restored.status, 200)
    const afterRestore = await fetch(`${base}/api/state`, { headers: { cookie: cookie! } }).then(response => response.json())
    assert.equal(afterRestore.state.items.length, beforeRestore.state.items.length)

    const planOnly = await fetch(`${base}/api/produce`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: cookie! },
      body: JSON.stringify({ itemId, withScript: false, imageCount: 2, shotCount: 3 }),
    }).then(response => response.json())
    let planJob: { status: string; article: string; plan?: { images: unknown[]; shots: unknown[] } } | null = null
    for (let index = 0; index < 80; index++) {
      const result = await fetch(`${base}/api/produce/${planOnly.jobId}`, { headers: { cookie: cookie! } }).then(response => response.json())
      planJob = result.job
      if (!planJob || planJob.status !== 'running') break
      await new Promise(resolve => setTimeout(resolve, 40))
    }
    assert.ok(planJob)
    assert.equal(planJob.status, 'done')
    assert.equal(planJob.article, '')
    assert.equal(planJob.plan?.images.length, 2)
    assert.equal(planJob.plan?.shots.length, 3)
  } finally {
    server.close()
    rmSync(dataDir, { recursive: true, force: true })
    rmSync(exportDir, { recursive: true, force: true })
  }
})
