import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { extractText, normalizeOpenAiBaseUrl } from '../packages/adapters/src/index.ts'
import { assessContentQuality, sanitizePublishableContent, skillsForFormat } from '../packages/shared/src/index.ts'
import { ProductionManager } from '../apps/server/src/production.ts'
import { SecretStore } from '../apps/server/src/secrets.ts'
import { Store } from '../apps/server/src/store.ts'

const TOPIC = '为什么你装了 20 个 AI 工具，工作还是没变快'
const BODY = '我观察到一个反差：很多人收藏了大量 AI 工具、提示词和教程，真正到了工作里，还是复制粘贴、来回改格式、结果不可控。问题通常不在工具数量，而在没有把任务拆成可验收的流程：输入是什么、由谁做、输出标准是什么、错了怎么回退。我的判断是，普通人需要的不是第 21 个工具，而是一条能重复跑通的最小工作流：固定输入、明确交付物、两次验收、最后复盘。先拿一件每周都重复的工作试验，记录节省的时间；如果三周没有稳定收益，就换流程，不要继续加工具。'
const ANGLE = '写给工具收藏型创作者，核心观点是问题不在工具数量，而在流程未定义；重点讲最小工作流、验收标准和回退机制。'
const LOCAL_RUNTIME = process.env.AB_LOCAL_RUNTIME || 'claude'
const DEFAULT_LOCAL_COMMANDS = {
  claude: 'claude',
  codex: 'codex',
  qwen: 'qwen',
  cursor: 'cursor-agent',
}
const LOCAL_COMMAND = process.env.AB_LOCAL_COMMAND || DEFAULT_LOCAL_COMMANDS[LOCAL_RUNTIME] || 'claude'
const OUTPUT_ROOT = join(process.cwd(), 'benchmark-output')

const formats = [
  {
    format: 'article',
    platform: '公众号',
    durationSeconds: undefined,
    extra: '写成 800-1600 字、可直接发布的 Markdown 文章，3-5 个二级小标题，结尾给具体动作或判断标准。',
  },
  {
    format: 'script',
    platform: '抖音',
    durationSeconds: 60,
    extra: '写成 60 秒中文口播脚本，严格使用“## 镜头 01（约 N 秒）”标题，下一行“口播：”，约 450 字，6 镜左右。',
  },
]

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

function stamp() {
  const date = new Date()
  const pad = value => String(value).padStart(2, '0')
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
}

function run(command, args, input, timeoutMs = 600_000, runtime = 'claude') {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      env: { ...process.env, PATH: `${join(homedir(), '.local/bin')}:${process.env.PATH ?? ''}` },
      stdio: ['pipe', 'pipe', 'pipe'],
    })
    let stdout = ''
    let stderr = ''
    const timer = setTimeout(() => {
      child.kill('SIGTERM')
      reject(new Error(`本地 Agent 超时：${timeoutMs}ms`))
    }, timeoutMs)
    child.stdout.on('data', chunk => { stdout += String(chunk) })
    child.stderr.on('data', chunk => { stderr += String(chunk) })
    child.on('error', error => {
      clearTimeout(timer)
      reject(error)
    })
    child.on('close', code => {
      clearTimeout(timer)
      if (code !== 0) {
        reject(new Error(stderr.trim() || `本地 Agent 退出码 ${code}`))
        return
      }
      const text = extractText(runtime, stdout)
      if (!text.trim()) {
        reject(new Error('本地 Agent 没有返回正文'))
        return
      }
      resolve(text.trim())
    })
    child.stdin.end(input)
  })
}

function parseJudge(text, flip) {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end <= start) throw new Error('评审没有返回 JSON')
  const parsed = JSON.parse(text.slice(start, end + 1))
  const average = scores => Object.values(scores ?? {}).reduce((sum, value) => sum + (Number(value) || 0), 0) / 10
  const c1 = average(parsed.candidate1)
  const c2 = average(parsed.candidate2)
  const winner = parsed.winner === 'tie'
    ? 'tie'
    : parsed.winner === 'candidate1'
      ? (flip ? 'agent' : 'workbench')
      : (flip ? 'workbench' : 'agent')
  return {
    candidate1: flip ? 'agent' : 'workbench',
    candidate2: flip ? 'workbench' : 'agent',
    workbenchAverage: flip ? c2 : c1,
    agentAverage: flip ? c1 : c2,
    winner,
    reason: String(parsed.reason ?? '').slice(0, 240),
    raw: parsed,
  }
}

function agentPrompt(test) {
  return [
    '你是资深中文内容主编。根据下面的任务和素材，直接交付最终成稿。',
    '不要提问、不要解释、不要列提纲、不要输出字数统计、不要写配图规划、备选标题或发布建议。',
    `体裁：${test.format === 'script' ? '口播脚本' : '图文文章'}`,
    `平台：${test.platform}`,
    test.durationSeconds ? `目标时长：${test.durationSeconds} 秒` : '',
    test.extra,
    '硬性要求：',
    '- 全文只推一个核心判断，前 20% 兑现标题承诺。',
    '- 每一节/每一镜必须增加新事实、新解释、新反例或新动作，不重复同一判断。',
    '- 不编造素材中没有的数字、人名、来源、第一人称亲历、对白和具体时间地点。',
    '- 不用“值得注意的是”“综上所述”“不是……而是……”等模板句，不写口号式结尾。',
    `切入角度：${ANGLE}`,
    '<material>',
    `标题：${TOPIC}`,
    `正文：${BODY}`,
    '</material>',
  ].filter(Boolean).join('\n')
}

function metrics(article, test, label) {
  const durationSeconds = test.durationSeconds
  const quality = assessContentQuality(article, {
    format: test.format,
    platform: test.platform,
    durationSeconds,
    title: TOPIC,
    source: BODY,
  })
  return {
    label,
    article,
    quality,
    chars: quality.charCount,
    cleanChars: sanitizePublishableContent(article).length,
    hasPlanning: /配图规划|备选标题|发布建议|标题方案/.test(article),
    headings: article.split('\n').filter(line => /^##\s+/.test(line)).length,
    shots: article.split('\n').filter(line => /^##\s*(?:镜头|镜|分镜|shot)\s*0?\d+/i.test(line)).length,
  }
}

async function runWorkbench(test, root, runtimes) {
  const dataDir = join(root, `workbench-${test.format}-${runtimes}`)
  mkdirSync(dataDir, { recursive: true })
  const store = new Store(dataDir)
  const secrets = new SecretStore(dataDir)
  try {
    secrets.save({
      mode: 'local',
      runtime: LOCAL_RUNTIME,
      command: LOCAL_COMMAND,
      args: [],
      baseUrl: '',
      model: '',
    })
    const created = store.apply('AB 选题', [{ op: 'add_item', kind: 'note', title: TOPIC, body: BODY }], 'system')
    const item = created.state.items.find(row => row.title === TOPIC) ?? created.state.items[0]
    const manager = new ProductionManager(store, secrets)
    const startedAt = Date.now()
    const started = await manager.start('ab-benchmark', item, {
      format: test.format,
      styleId: 'ai-tech',
      brief: '做一次高质量实测：观点要锐利，证据具体，不要空话。',
      angle: ANGLE,
      durationSeconds: test.durationSeconds,
      imageCount: 0,
      shotCount: test.format === 'script' ? 6 : 0,
      skillIds: skillsForFormat(test.format).map(skill => skill.id),
    })
    let job = manager.get(started.jobId)
    while (job?.status === 'running' && Date.now() - startedAt < 15 * 60_000) {
      await sleep(500)
      job = manager.get(started.jobId)
    }
    if (!job) throw new Error('工作台没有返回 production')
    if (job.status !== 'done') throw new Error(job.error || '工作台生成失败')
    const result = metrics(job.article ?? '', test, '工作台')
    return {
      ...result,
      elapsedMs: Date.now() - startedAt,
      engine: job.engine,
      degraded: job.degraded,
      panel: job.plan?.reviewPanel,
      panelQuality: job.plan?.quality,
      repair: job.plan?.repair,
      metrics: job.plan?.metrics,
    }
  } finally {
    store.close()
    rmSync(dataDir, { recursive: true, force: true })
  }
}

function agentArgs(runtime) {
  if (runtime === 'codex') {
    return ['exec', '--json', '--skip-git-repo-check', '--sandbox', 'read-only', '--ephemeral', '-']
  }
  if (runtime === 'qwen') {
    return ['-p', '--output-format', 'json', '--no-session-persistence']
  }
  if (runtime === 'cursor') {
    return ['-p', '--output-format', 'json']
  }
  return ['-p', '--output-format', 'json', '--no-session-persistence', '--tools', '']
}

async function runAgent(test) {
  const startedAt = Date.now()
  const article = await run(LOCAL_COMMAND, agentArgs(LOCAL_RUNTIME), agentPrompt(test), 600_000, LOCAL_RUNTIME)
  return {
    ...metrics(article, test, '本地 Agent'),
    elapsedMs: Date.now() - startedAt,
  }
}

async function judgePair(test, workbench, agent, judgeConfig) {
  if (!judgeConfig || judgeConfig.transport !== 'api') return null
  const flip = Math.random() < 0.5
  const candidate1 = flip ? agent.article : workbench.article
  const candidate2 = flip ? workbench.article : agent.article
  const prompt = [
    '你是独立内容评审。下面有两份同题、同平台、同规格的候选稿。',
    '候选顺序已随机化，你不知道它们来自哪个系统。请按 1-10 分评分，并给出胜者。',
    '评分维度：钩子、清晰度、具体性、情绪共鸣、结构、可信度、自然度、平台适配、实用价值、可直接发布性。',
    '只输出 JSON，不要代码围栏。JSON: {"candidate1":{"hook":0,"clarity":0,"specificity":0,"emotion":0,"structure":0,"credibility":0,"naturalness":0,"platformFit":0,"usefulness":0,"publishability":0},"candidate2":{...},"winner":"candidate1|tie|candidate2","reason":"不超过120字"}',
    `体裁：${test.format === 'script' ? '口播脚本' : '图文文章'}；平台：${test.platform}`,
    test.durationSeconds ? `目标时长：${test.durationSeconds} 秒` : '',
    '<candidate1>',
    candidate1,
    '</candidate1>',
    '<candidate2>',
    candidate2,
    '</candidate2>',
  ].filter(Boolean).join('\n')
  let lastError
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const response = await fetch(`${normalizeOpenAiBaseUrl(judgeConfig.baseUrl)}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${judgeConfig.apiKey}` },
      body: JSON.stringify({
        model: judgeConfig.model,
        temperature: 0.1,
        response_format: { type: 'json_object' },
        messages: [{ role: 'user', content: prompt }],
      }),
    })
    if (response.ok) {
      const data = await response.json()
      return parseJudge(data.choices?.[0]?.message?.content ?? '', flip)
    }
    lastError = new Error(`HTTP ${response.status}`)
    if (response.status !== 429 || attempt === 3) break
    await sleep(attempt * 8_000)
  }
  throw lastError ?? new Error('独立评审失败')
}

async function judgeWithLocalAgent(test, workbench, agent) {
  const flip = Math.random() < 0.5
  const candidate1 = flip ? agent.article : workbench.article
  const candidate2 = flip ? workbench.article : agent.article
  const prompt = [
    '你是独立内容评审。下面有两份同题、同平台、同规格的候选稿。',
    '候选顺序已随机化，你不知道它们来自哪个系统。请按 1-10 分评分，并给出胜者。',
    '评分维度：钩子、清晰度、具体性、情绪共鸣、结构、可信度、自然度、平台适配、实用价值、可直接发布性。',
    '只输出 JSON，不要代码围栏，不要解释。JSON: {"candidate1":{"hook":0,"clarity":0,"specificity":0,"emotion":0,"structure":0,"credibility":0,"naturalness":0,"platformFit":0,"usefulness":0,"publishability":0},"candidate2":{...},"winner":"candidate1|tie|candidate2","reason":"不超过120字"}',
    `体裁：${test.format === 'script' ? '口播脚本' : '图文文章'}；平台：${test.platform}`,
    test.durationSeconds ? `目标时长：${test.durationSeconds} 秒` : '',
    '<candidate1>',
    candidate1,
    '</candidate1>',
    '<candidate2>',
    candidate2,
    '</candidate2>',
  ].filter(Boolean).join('\n')
  const text = await run('qwen', ['-p', '--output-format', 'json'], prompt, 600_000, 'qwen')
  return parseJudge(text, flip)
}

function summaryMarkdown(result) {
  const rows = formats.map(test => {
    const pair = result.cases[test.format]
    const judge = pair.judge
    const winner = judge?.winner ?? (
      pair.workbench.quality.score > pair.agent.quality.score ? 'workbench'
        : pair.agent.quality.score > pair.workbench.quality.score ? 'agent'
          : 'tie'
    )
    return `| ${test.format === 'article' ? '图文' : '60秒脚本'} | ${pair.workbench.quality.score} | ${pair.agent.quality.score} | ${judge ? judge.workbenchAverage.toFixed(1) + ' / ' + judge.agentAverage.toFixed(1) : '未评审'} | ${winner} |`
  })
  return [
    '# 内容创作 A/B 汇总',
    '',
    `- 选题：${TOPIC}`,
    `- 本地 Agent：${LOCAL_RUNTIME}（${LOCAL_COMMAND}）`,
    `- 时间：${result.createdAt}`,
    '',
    '| 格式 | 工作台质量分 | Agent 质量分 | 盲评均分（工作台/Agent） | 胜者 |',
    '| --- | ---: | ---: | ---: | --- |',
    ...rows,
    '',
    '## 说明',
    '',
    '- 工作台走完整策略策划、成稿、审稿面板、信息密度和有界终审。',
    '- Agent 只收到一次同题、同素材、同规格的任务提示，直接输出终稿。',
    '- 质量分只使用同一套本地规则，不读取未提供给 Agent 的策略字段。',
    '- 盲评由独立模型完成，候选顺序随机化。',
  ].join('\n')
}

async function main() {
  const summaryOnlyIndex = process.argv.indexOf('--summary-only')
  if (summaryOnlyIndex >= 0) {
    const dir = process.argv[summaryOnlyIndex + 1]
    if (!dir) throw new Error('用法：--summary-only <结果目录>')
    const result = JSON.parse(readFileSync(join(dir, 'results.json'), 'utf8'))
    const summary = summaryMarkdown(result)
    writeFileSync(join(dir, 'summary.md'), summary)
    console.log(summary)
    return result
  }
  const judgeExistingIndex = process.argv.indexOf('--judge-existing')
  if (judgeExistingIndex >= 0) {
    const dir = process.argv[judgeExistingIndex + 1]
    if (!dir) throw new Error('用法：--judge-existing <结果目录>')
    return judgeExisting(dir)
  }
  const root = mkdtempSync(join(tmpdir(), 'iw-ab-'))
  const judgeSecrets = new SecretStore(join(homedir(), 'Library/Application Support/灵感写手/data'))
  const judgeConfig = judgeSecrets.llmConfig()
  try {
    const cases = {}
    for (const test of formats) {
      console.log(`[AB] ${test.format} · workbench`)
      const workbench = await runWorkbench(test, root, LOCAL_RUNTIME)
      console.log(`[AB] ${test.format} · agent`)
      const agent = await runAgent(test)
      let judge = null
      try {
        judge = await judgePair(test, workbench, agent, judgeConfig)
      } catch (error) {
        console.warn(`[AB] API judge unavailable: ${error instanceof Error ? error.message : error}`)
        try {
          judge = await judgeWithLocalAgent(test, workbench, agent)
        } catch (fallbackError) {
          console.warn(`[AB] local judge skipped: ${fallbackError instanceof Error ? fallbackError.message : fallbackError}`)
        }
      }
      cases[test.format] = { workbench, agent, judge }
      console.log(`[AB] ${test.format} · workbench=${workbench.quality.score} agent=${agent.quality.score}`)
    }
    const result = {
      createdAt: new Date().toISOString(),
      topic: TOPIC,
      localAgent: LOCAL_COMMAND,
      localRuntime: LOCAL_RUNTIME,
      cases,
    }
    mkdirSync(OUTPUT_ROOT, { recursive: true })
    const outDir = join(OUTPUT_ROOT, stamp())
    mkdirSync(outDir, { recursive: true })
    writeFileSync(join(outDir, 'results.json'), JSON.stringify(result, null, 2))
    writeFileSync(join(outDir, 'summary.md'), summaryMarkdown(result))
    for (const test of formats) {
      const pair = cases[test.format]
      writeFileSync(join(outDir, `${test.format}-workbench.md`), pair.workbench.article)
      writeFileSync(join(outDir, `${test.format}-agent.md`), pair.agent.article)
    }
    console.log(`[AB] output: ${outDir}`)
    console.log(summaryMarkdown(result))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

async function judgeExisting(dir) {
  const resultsPath = join(dir, 'results.json')
  const result = JSON.parse(readFileSync(resultsPath, 'utf8'))
  const judgeSecrets = new SecretStore(join(homedir(), 'Library/Application Support/灵感写手/data'))
  const judgeConfig = judgeSecrets.llmConfig()
  for (const test of formats) {
    const pair = result.cases?.[test.format]
    if (!pair) continue
    let judge = null
    try {
      judge = await judgePair(test, pair.workbench, pair.agent, judgeConfig)
    } catch (error) {
      console.warn(`[AB] API judge unavailable: ${error instanceof Error ? error.message : error}`)
      try {
        judge = await judgeWithLocalAgent(test, pair.workbench, pair.agent)
      } catch (fallbackError) {
        console.warn(`[AB] local judge skipped: ${fallbackError instanceof Error ? fallbackError.message : fallbackError}`)
      }
    }
    pair.judge = judge
    console.log(`[AB] ${test.format} judge=${judge?.winner ?? 'skipped'}`)
  }
  writeFileSync(resultsPath, JSON.stringify(result, null, 2))
  writeFileSync(join(dir, 'summary.md'), summaryMarkdown(result))
  console.log(summaryMarkdown(result))
  return result
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
})
