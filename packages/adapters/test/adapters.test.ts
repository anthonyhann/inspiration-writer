import assert from 'node:assert/strict'
import test from 'node:test'
import {
  CliAdapter,
  extractText,
  factUserPrompt,
  MockAdapter,
  normalizeOpenAiBaseUrl,
  OpenAiCompatibleAdapter,
  parseJsonObject,
  styleUserPrompt,
} from '../src/index.ts'

test('OpenAI 兼容地址：自动补齐火山方舟 Plan / Coding 与常见 v1', () => {
  assert.equal(
    normalizeOpenAiBaseUrl('https://ark.cn-beijing.volces.com/api/plan'),
    'https://ark.cn-beijing.volces.com/api/plan/v3',
  )
  assert.equal(
    normalizeOpenAiBaseUrl('https://ark.cn-beijing.volces.com/api/coding/'),
    'https://ark.cn-beijing.volces.com/api/coding/v3',
  )
  assert.equal(
    normalizeOpenAiBaseUrl('https://ark.cn-beijing.volces.com/api/plan/v3/chat/completions'),
    'https://ark.cn-beijing.volces.com/api/plan/v3',
  )
  assert.equal(normalizeOpenAiBaseUrl('https://api.deepseek.com'), 'https://api.deepseek.com/v1')
  assert.equal(normalizeOpenAiBaseUrl('https://example.com/custom'), 'https://example.com/custom')
})

test('Claude CLI：从 JSON 数组事件中取最后一个 result', () => {
  const output = JSON.stringify([
    { type: 'system', subtype: 'init' },
    { type: 'result', subtype: 'success', is_error: false, result: '{"title":"可用结果"}' },
  ])
  assert.equal(extractText('claude', output), '{"title":"可用结果"}')
})

test('创作参数：角度、开头和时长真正进入提示词', () => {
  const fact = factUserPrompt({
    title: '测试选题',
    body: '一段素材',
    imageCount: 3,
    shotCount: 12,
    angle: '写给怕选错工具的新手',
    visualStyle: '信息图',
    aspectRatio: '3:4',
    durationSeconds: 120,
  })
  assert.match(fact, /切入角度与重点/)
  assert.match(fact, /信息图/)
  assert.match(fact, /3:4/)

  const style = styleUserPrompt({
    title: '测试选题',
    body: '一段素材',
    factPass: { title: '测试选题', facts: [], outline: [], coverText: '封面' },
    format: 'script',
    style: { name: '观点博主', tone: '短句', instructions: '直接。' },
    angle: '写给怕选错工具的新手',
    opening: '我以前也以为榜单能替我做决定。',
    durationSeconds: 120,
  })
  assert.match(style, /第一镜第一句必须原样使用/)
  assert.match(style, /约 900 字/)
  assert.match(style, /总时长约 120 秒/)
})

test('parseJsonObject：容忍代码围栏与前后说明', () => {
  const parsed = parseJsonObject('说明\n```json\n{"title":"t","facts":[{"claim":"c"}],"outline":["01 x"]}\n```')
  assert.equal(parsed.title, 't')
})

test('OpenAI 兼容适配器：事实遍解析 JSON', async () => {
  const fakeFetch = (async () => new Response(JSON.stringify({
    choices: [{ message: { content: '{"title":"测试","facts":[{"claim":"事实一"}],"outline":["01 开头"],"coverText":"封面"}' } }],
  }), { status: 200, headers: { 'content-type': 'application/json' } })) as typeof fetch
  const adapter = new OpenAiCompatibleAdapter({ baseUrl: 'https://example.com/v1', apiKey: 'sk-test', model: 'model' }, fakeFetch)
  const result = await adapter.factPass({ title: '原标题', body: '素材' })
  assert.equal(result.title, '测试')
  assert.equal(result.facts[0].claim, '事实一')
  assert.equal(result.outline[0], '01 开头')
})

test('OpenAI 兼容适配器：文风遍解析 SSE token', async () => {
  const sse = [
    'data: {"choices":[{"delta":{"content":"第一段"}}]}\n\n',
    'data: {"choices":[{"delta":{"content":"第二段"}}]}\n\n',
    'data: [DONE]\n\n',
  ].join('')
  const fakeFetch = (async () => new Response(sse, {
    status: 200,
    headers: { 'content-type': 'text/event-stream' },
  })) as typeof fetch
  const adapter = new OpenAiCompatibleAdapter({ baseUrl: 'https://example.com/v1', apiKey: 'sk-test', model: 'model' }, fakeFetch)
  const tokens: string[] = []
  const article = await adapter.stylePass({
    title: '标题',
    body: '素材',
    factPass: { title: '标题', facts: [], outline: [], coverText: '' },
    format: 'article',
    style: { name: 'AI 科技博主', tone: '克制、解释型', instructions: '先给判断，再解释。' },
  }, token => tokens.push(token))
  assert.equal(article, '第一段第二段')
  assert.deepEqual(tokens, ['第一段', '第二段'])
})

test('MockAdapter：本地兜底可流式输出', async () => {
  const adapter = new MockAdapter()
  const tokens: string[] = []
  const article = await adapter.stylePass({
    title: '标题',
    body: '素材',
    factPass: { title: '标题', facts: [], outline: [], coverText: '' },
    format: 'article',
    style: { name: '干货教程博主', tone: '指令式、可执行', instructions: '按步骤写。' },
  }, token => tokens.push(token))
  assert.ok(article.includes('## 01'))
  assert.ok(tokens.length > 3)
})

test('MockAdapter：脚本体裁输出可拍摄分镜', async () => {
  const adapter = new MockAdapter()
  const article = await adapter.stylePass({
    title: '把灵感变成脚本',
    body: '先写清结论，再补一个具体场景。',
    factPass: { title: '把灵感变成脚本', facts: [], outline: [], coverText: '脚本' },
    format: 'script',
    style: { name: '观点博主', tone: '短句、判断明确', instructions: '每镜一句话。' },
  }, () => undefined)
  assert.match(article, /## 镜头 01/)
  assert.match(article, /口播：/)
})

test('MockAdapter：策划案按请求生成配图与分镜数量', async () => {
  const adapter = new MockAdapter()
  const plan = await adapter.factPass({
    title: '把一条灵感拆成可执行内容',
    body: '先说结论。再给一个具体场景。最后留一个下一步。',
    imageCount: 2,
    shotCount: 4,
  })
  assert.equal(plan.images?.length, 2)
  assert.equal(plan.shots?.length, 4)
  assert.equal(plan.shots?.[0].no, 1)
})

test('CliAdapter：自定义本机命令通过 stdin 接收并返回结构', async () => {
  const adapter = new CliAdapter({
    transport: 'cli',
    runtime: 'custom',
    command: process.execPath,
    args: ['-e', "let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>process.stdout.write(JSON.stringify({title:'命令标题',facts:[{claim:'命令事实'}],outline:['01 命令大纲'],coverText:'命令封面'})))"],
  })
  const plan = await adapter.factPass({ title: '原标题', body: '素材' })
  assert.equal(plan.title, '命令标题')
  assert.equal(plan.facts[0].claim, '命令事实')
  assert.equal(plan.coverText, '命令封面')
})

test('MockAdapter：渠道版遵守标题上限', async () => {
  const adapter = new MockAdapter()
  const draft = await adapter.channelDraft({
    masterTitle: '这是一个明显超过二十个字的标题用来测试渠道版截断',
    masterBody: '正文',
    channel: '小红书',
    rules: { titleMax: 20, allowLinks: false, tagsMax: 5, tone: '真实', language: '中文', hooks: ['先给结果'], ctaRules: ['评论区扣 1'], formatRules: ['短段落'] },
  })
  assert.ok(draft.title.length <= 20)
  assert.equal(draft.cta, '评论区扣 1')
})
