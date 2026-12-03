import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { ProductionManager } from '../src/production.ts'
import { SecretStore } from '../src/secrets.ts'
import { Store } from '../src/store.ts'

test('本机 CLI 成稿：不依赖试用额度，正文走 CLI 输出', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'iw-local-production-'))
  const store = new Store(dataDir)
  const secrets = new SecretStore(dataDir)
  try {
    const accountId = 'local@example.com'
    assert.equal(store.consumeTrial(accountId), true)
    assert.equal(store.consumeTrial(accountId), true)
    assert.equal(store.consumeTrial(accountId), true)
    assert.equal(store.trial(accountId).remaining, 0)

    const script = [
      "let d=''",
      "process.stdin.on('data',c=>d+=c)",
      "process.stdin.on('end',()=>{",
      "if(d.includes('只输出 JSON')){",
      "process.stdout.write(JSON.stringify({title:'CLI 成稿',coverText:'CLI 封面',facts:[{claim:'一条事实'}],outline:['01 开头','02 结尾'],images:[],shots:[]}))",
      "}else{",
      "process.stdout.write('这是可直接发布的正文。')",
      "}",
      '})',
    ].join('\n')
    secrets.save({
      mode: 'local',
      runtime: 'custom',
      baseUrl: '',
      model: '',
      command: process.execPath,
      args: ['-e', script],
    })

    const item = store.loadState().items[0]
    const manager = new ProductionManager(store, secrets)
    const started = await manager.start(accountId, item, { imageCount: 0, shotCount: 0 })
    let job = manager.get(started.jobId)
    for (let index = 0; index < 100 && job?.status === 'running'; index++) {
      await new Promise(resolve => setTimeout(resolve, 50))
      job = manager.get(started.jobId)
    }
    assert.ok(job)
    assert.equal(job.status, 'done')
    assert.match(job.article ?? '', /可直接发布的正文/, job.error ?? '')
    assert.equal(store.trial(accountId).remaining, 0)
  } finally {
    store.close()
    rmSync(dataDir, { recursive: true, force: true })
  }
})

test('BYOK API 成稿：使用用户自己的 Key，不要求也不扣减试用额度', async () => {
  let repairCalls = 0
  const api = createServer(async (request, response) => {
    let body = ''
    for await (const chunk of request) body += String(chunk)
    const input = JSON.parse(body) as {
      stream?: boolean
      messages?: { role?: string; content?: string }[]
    }
    const reviewing = input.messages?.some(message => message.content?.includes('终审编辑'))
    const panelReviewing = input.messages?.some(message => message.content?.includes('内容审稿面板'))
    const repairing = input.messages?.some(message => message.content?.includes('内容修复编辑器'))
    if (panelReviewing) {
      response.writeHead(200, { 'content-type': 'application/json' })
      response.end(JSON.stringify({
        choices: [{
          message: {
            content: JSON.stringify({
              score: 74,
              passed: false,
              blocking: ['正文层次过少'],
              judges: [
                { id: 'retention', score: 6, verdict: 'warn', issues: ['开头需要更具体'], rewriteBrief: ['补具体场景'] },
                { id: 'evidence', score: 5, verdict: 'fail', issues: ['证据不足'], rewriteBrief: ['补可核验依据'] },
                { id: 'freshness', score: 7, verdict: 'warn', issues: [], rewriteBrief: [] },
                { id: 'structure', score: 5, verdict: 'fail', issues: ['中段不足'], rewriteBrief: ['补一节行动'] },
              ],
            }),
          },
        }],
      }))
      return
    }
    if (repairing) {
      repairCalls += 1
      response.writeHead(200, { 'content-type': 'application/json' })
      response.end(JSON.stringify({
        choices: [{
          message: {
            content: JSON.stringify({
              patches: [{
                target: '这是用户自己的 API 返回的正文。',
                replacement: '这是用户自己的 API 返回的正文。\n\n## 01 自己的 Key\n\n用自己的模型跑通流程。\n\n## 02 下一步\n\n把输入和验收标准写下来，再跑一次。',
                reason: '补齐正文层次',
              }],
            }),
          },
        }],
      }))
      return
    }
    if (reviewing) {
      response.writeHead(200, { 'content-type': 'application/json' })
      response.end(JSON.stringify({
        choices: [{
          message: {
            content: '# BYOK 成稿\n\n这是用户自己的 API 返回的正文。\n\n## 01 用自己的模型\n\n用自己的 Key 跑通流程，不消耗试用额度。\n\n## 02 下一步\n\n把固定的输入和验收标准写下来，再跑一次同类任务。',
          },
        }],
      }))
      return
    }
    if (input.stream) {
      response.writeHead(200, { 'content-type': 'text/event-stream' })
      response.write(`data: ${JSON.stringify({ choices: [{ delta: { content: '# BYOK 成稿\n\n这是用户自己的 API 返回的正文。' } }] })}\n\n`)
      response.write('data: [DONE]\n\n')
      response.end()
      return
    }
    response.writeHead(200, { 'content-type': 'application/json' })
    response.end(JSON.stringify({
      choices: [{
        message: {
          content: JSON.stringify({
            title: 'BYOK 成稿',
            titleOptions: ['BYOK 成稿', '自己的 Key 也能写'],
            coverText: '自己的 Key',
            facts: [{ claim: '用户自己配置 API' }],
            outline: ['01 用自己的模型'],
            images: [],
            shots: [],
          }),
        },
      }],
    }))
  })
  await new Promise<void>(resolve => api.listen(0, '127.0.0.1', resolve))
  const address = api.address()
  const port = typeof address === 'object' && address ? address.port : 0
  const dataDir = mkdtempSync(join(tmpdir(), 'iw-byok-production-'))
  const store = new Store(dataDir)
  const secrets = new SecretStore(dataDir)
  try {
    const accountId = 'byok@example.com'
    assert.equal(store.consumeTrial(accountId), true)
    assert.equal(store.consumeTrial(accountId), true)
    assert.equal(store.consumeTrial(accountId), true)
    assert.equal(store.trial(accountId).remaining, 0)
    secrets.save({
      mode: 'api',
      baseUrl: `http://127.0.0.1:${port}/v1`,
      model: 'user-model',
      apiKey: 'user-key',
    })

    const item = store.loadState().items[0]
    const manager = new ProductionManager(store, secrets)
    const started = await manager.start(accountId, item, { imageCount: 0, shotCount: 0 })
    let job = manager.get(started.jobId)
    for (let index = 0; index < 100 && job?.status === 'running'; index++) {
      await new Promise(resolve => setTimeout(resolve, 20))
      job = manager.get(started.jobId)
    }
    assert.ok(job)
    assert.equal(job.status, 'done', job.error ?? '')
    assert.match(job.article ?? '', /用户自己的 API 返回的正文/)
    assert.equal(repairCalls, 1, `低于质量闸门时应触发一次段落级修复，实际 ${repairCalls}`)
    assert.ok(job.plan?.quality, '成稿应带本地质量报告')
    assert.ok((job.plan?.quality?.score ?? 0) > 0)
    assert.equal(store.trial(accountId).remaining, 0)
  } finally {
    store.close()
    rmSync(dataDir, { recursive: true, force: true })
    await new Promise<void>(resolve => api.close(() => resolve()))
  }
})
