import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import type { ReviewPanelReport } from '@iw/shared'
import { panelReviewWithRetry, ProductionManager } from '../src/production.ts'
import { SecretStore } from '../src/secrets.ts'
import { Store } from '../src/store.ts'

test('审稿面板：缺少审稿官时自动重试', async () => {
  let calls = 0
  const result = await panelReviewWithRetry('article', async () => {
    calls += 1
    if (calls === 1) {
      return {
        passed: false,
        score: 50,
        blocking: [],
        judges: [{ id: 'retention', label: '钩子', score: 5, verdict: 'fail', issues: ['太虚'], rewriteBrief: ['换钩子'] }],
      } as ReviewPanelReport
    }
    return {
      passed: true,
      score: 86,
      blocking: [],
      judges: [
        { id: 'retention', label: '钩子', score: 8, verdict: 'pass', issues: [], rewriteBrief: [] },
        { id: 'evidence', label: '证据', score: 8, verdict: 'pass', issues: [], rewriteBrief: [] },
        { id: 'freshness', label: '新鲜度', score: 8, verdict: 'pass', issues: [], rewriteBrief: [] },
        { id: 'structure', label: '结构', score: 8, verdict: 'pass', issues: [], rewriteBrief: [] },
      ],
    } as ReviewPanelReport
  }, () => false)
  assert.equal(calls, 2)
  assert.equal(result.attempts, 2)
  assert.equal(result.report?.judges.length, 4)
})

test('审稿面板：连续失败后降级并保留错误', async () => {
  let calls = 0
  const result = await panelReviewWithRetry('script', async () => {
    calls += 1
    throw new Error('panel bad json')
  }, () => false)
  assert.equal(calls, 2)
  assert.equal(result.attempts, 2)
  assert.equal(result.report, undefined)
  assert.match(result.error ?? '', /bad json/)
})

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
    assert.ok(job.plan?.blueprint, '本地结构兜底也应带内容蓝图')
    assert.equal(job.plan?.blueprint?.sections.length, 2)
    assert.ok(job.plan?.blueprint?.evidenceGaps.some(gap => /本地补全/.test(gap)))
    assert.equal(store.trial(accountId).remaining, 0)
  } finally {
    store.close()
    rmSync(dataDir, { recursive: true, force: true })
  }
})

test('BYOK API 成稿：使用用户自己的 Key，不要求也不扣减试用额度', async () => {
  let repairCalls = 0
  let stylePrompt = ''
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
      if (repairCalls > 1) {
        response.end(JSON.stringify({
          choices: [{ message: { content: JSON.stringify({ patches: [] }) } }],
        }))
        return
      }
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
      stylePrompt = JSON.stringify(input.messages ?? [])
      response.writeHead(200, { 'content-type': 'text/event-stream' })
      response.write(`data: ${JSON.stringify({
        choices: [{
          delta: {
            content: [
              '# BYOK 成稿',
              '',
              '这是用户自己的 API 返回的正文。',
              '',
              '## 01 现有流程',
              '',
              '打开对话框，复制素材，等待结果，再粘贴回文档。',
              '',
              '## 02 下一步',
              '',
              '把输入和验收标准写下来，再跑一次同类任务。',
            ].join('\n'),
          },
        }],
      })}\n\n`)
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
            blueprint: {
              claims: [{
                id: 'c1',
                text: '用户自己配置 API',
                type: 'given',
                verified: true,
                confidence: 'high',
              }],
              sections: [{
                id: 's1',
                role: 'proof',
                heading: '01 用自己的模型',
                claimIds: ['c1'],
                newInformation: '用自己的 Key 跑通流程，不消耗试用额度',
              }],
              titles: [{ text: '蓝图标题', mechanism: '判断式' }],
              hooks: [{ text: '用自己的模型写稿', mechanism: '具体场景' }],
              ctas: [{ text: '把输入写下来', mechanism: '行动' }],
              evidenceGaps: [],
            },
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
    assert.equal(repairCalls, 2, `低于质量闸门时应最多尝试两轮修复，实际 ${repairCalls}`)
    assert.ok(job.plan?.quality, '成稿应带本地质量报告')
    assert.ok((job.plan?.quality?.score ?? 0) > 0)
    assert.ok(job.plan?.originalArticle, '成稿应保留初稿用于对比')
    assert.ok(job.plan?.originalQuality, '成稿应保留初稿质量报告')
    assert.ok(job.plan?.metrics, '成稿应记录生成 manifest')
    assert.ok((job.plan?.metrics?.panelAttempts ?? 0) >= 1, '应记录审稿尝试次数')
    assert.equal(job.plan?.metrics?.panelFailed, false)
    assert.equal(job.plan?.metrics?.repairApplied, 1)
    assert.equal(job.plan?.metrics?.repairRounds, 1)
    assert.equal(job.plan?.repair?.rounds, 1)
    assert.ok(job.plan?.metrics?.stages?.recheckMs !== undefined, '修复后应记录复审耗时')
    assert.ok((job.plan?.metrics?.totalMs ?? 0) > 0)
    assert.ok(job.plan?.blueprint, '成稿应保存内容蓝图')
    assert.equal(job.plan?.blueprint?.claims[0].text, '用户自己配置 API')
    assert.deepEqual(job.plan?.blueprint?.sections[0].claimIds, ['c1'])
    assert.ok(job.plan?.titleOptions?.includes('蓝图标题'), '蓝图标题应进入标题候选')
    assert.match(stylePrompt, /内容蓝图/)
    assert.match(stylePrompt, /用户自己配置 API/)
    assert.equal(store.trial(accountId).remaining, 0)
  } finally {
    store.close()
    rmSync(dataDir, { recursive: true, force: true })
    await new Promise<void>(resolve => api.close(() => resolve()))
  }
})
