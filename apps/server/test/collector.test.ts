import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { normalizeTopicTitle } from '@iw/shared'
import type { TopicCandidateDraft } from '@iw/shared'
import { assertSafePublicUrl, classifyTopic, parseProductHuntFeed } from '../src/collector.ts'
import { startServer } from '../src/index.ts'

test('选题标题指纹归一化空格与标点', () => {
  assert.equal(
    normalizeTopicTitle('AI 编程：一周实验！'),
    normalizeTopicTitle('AI编程 一周实验'),
  )
  assert.notEqual(
    normalizeTopicTitle('AI 编程：一周实验'),
    normalizeTopicTitle('AI 编程：两周实验'),
  )
})

test('Product Hunt Atom 解析与赛道归类', () => {
  const now = new Date().toISOString()
  const xml = `<feed>
    <entry>
      <title>An AI coding agent for careful developers</title>
      <link rel="alternate" type="text/html" href="https://www.producthunt.com/products/agent" />
      <published>${now}</published>
      <content type="html"><![CDATA[<p>Review every patch before it lands.</p><img src="https://cdn.example.com/cover.png" />]]></content>
      <author><name>Builder</name></author>
    </entry>
    <entry>
      <title>A travel journal that is not related</title>
      <link rel="alternate" href="https://www.producthunt.com/products/travel" />
      <published>${now}</published>
      <content type="html">Trip notes and photos.</content>
    </entry>
  </feed>`
  const rows = parseProductHuntFeed(xml, ['AI 编程', 'AI 应用'], 10, 7)
  assert.equal(rows.length, 1)
  assert.equal(rows[0].track, 'AI 编程')
  assert.equal(rows[0].sourceId, 'product-hunt')
  assert.equal(rows[0].coverUrl, 'https://cdn.example.com/cover.png')
  assert.equal(classifyTopic('review an AI coding agent', ['AI 编程']), 'AI 编程')
})

test('手动导入拒绝本机、私网与非法协议', async () => {
  for (const url of [
    'http://127.0.0.1/article',
    'http://[::1]/article',
    'http://localhost/article',
    'http://10.24.0.2/article',
    'http://192.168.1.2/article',
    'file:///etc/passwd',
  ]) {
    await assert.rejects(() => assertSafePublicUrl(url))
  }
})

test('候选去重、送入灵感与删除接口', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'iw-collector-'))
  const server = await startServer({ dataDir, port: 0 })
  const base = `http://127.0.0.1:${server.port}`
  try {
    const login = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'collector@example.com', password: 'collector-password' }),
    })
    const cookie = login.headers.get('set-cookie')?.split(';')[0]
    assert.ok(cookie)

    const draft: TopicCandidateDraft = {
      title: 'AI 编程：一周实验！',
      summary: '只保存公开摘要。',
      url: 'https://example.com/week-one',
      sourceId: 'hacker-news',
      sourceLabel: 'Hacker News',
      track: 'AI 编程',
      kind: 'longform',
      author: 'tester',
      publishedAt: new Date().toISOString(),
      signal: 2,
      signalDetail: 'HN 42 points · 8 comments',
    }
    const first = server.store.addTopicCandidates([draft])
    assert.equal(first.added, 1)
    const duplicate = server.store.addTopicCandidates([{ ...draft, title: 'AI编程 一周实验' }])
    assert.equal(duplicate.added, 0)
    assert.equal(duplicate.duplicates, 1)

    const candidateId = first.candidates[0].id
    const sent = await fetch(`${base}/api/collect/send`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: cookie! },
      body: JSON.stringify({ ids: [candidateId] }),
    }).then(response => response.json())
    assert.equal(sent.itemIds.length, 1)
    assert.equal(sent.errors.length, 0)
    const state = await fetch(`${base}/api/state`, { headers: { cookie: cookie! } }).then(response => response.json())
    const item = state.state.items.find((row: { id: string }) => row.id === sent.itemIds[0])
    assert.ok(item)
    assert.equal(item.kind, 'link')
    assert.equal(item.url, draft.url)
    assert.ok(item.tags.includes('选题'))

    const imported = server.store.listTopicCandidates().find(row => row.id === candidateId)
    assert.equal(imported?.importedItemId, sent.itemIds[0])

    const blocked = await fetch(`${base}/api/collect/import`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: cookie! },
      body: JSON.stringify({ url: 'http://127.0.0.1/private', track: 'AI 编程' }),
    })
    assert.equal(blocked.status, 400)

    const removed = await fetch(`${base}/api/collect/candidates`, {
      method: 'DELETE',
      headers: { 'content-type': 'application/json', cookie: cookie! },
      body: JSON.stringify({ ids: [candidateId] }),
    }).then(response => response.json())
    assert.equal(removed.removed, 1)
    assert.equal(removed.candidates.length, 0)
  } finally {
    server.close()
    rmSync(dataDir, { recursive: true, force: true })
  }
})
