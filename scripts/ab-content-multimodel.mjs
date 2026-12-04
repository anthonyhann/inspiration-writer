import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const OUTPUT_ROOT = join(process.cwd(), 'benchmark-output')
const DEFAULT_COMMANDS = {
  claude: 'claude',
  codex: 'codex',
  qwen: 'qwen',
  cursor: 'cursor-agent',
}

function argValue(name) {
  const index = process.argv.indexOf(name)
  return index >= 0 ? process.argv[index + 1] : undefined
}

function stamp() {
  const date = new Date()
  const pad = value => String(value).padStart(2, '0')
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
}

const models = (argValue('--models') || process.env.AB_MODELS || 'claude,codex')
  .split(',')
  .map(model => model.trim())
  .filter(Boolean)

if (!models.length) {
  console.error('用法：node scripts/ab-content-multimodel.mjs --models claude,codex')
  process.exit(1)
}

mkdirSync(OUTPUT_ROOT, { recursive: true })
const startedAt = new Date().toISOString()
const runs = []

for (const runtime of models) {
  const before = new Set(readdirSync(OUTPUT_ROOT))
  console.log(`\n[AB:multi] ${runtime}`)
  const result = spawnSync(process.execPath, ['scripts/ab-content-benchmark.mjs'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      AB_LOCAL_RUNTIME: runtime,
      AB_LOCAL_COMMAND: process.env.AB_LOCAL_COMMAND || DEFAULT_COMMANDS[runtime] || runtime,
    },
    stdio: 'inherit',
    timeout: 45 * 60_000,
  })
  const after = readdirSync(OUTPUT_ROOT)
    .filter(name => !before.has(name) && existsSync(join(OUTPUT_ROOT, name, 'results.json')))
    .sort()
  const dir = after.at(-1)
  if (result.status !== 0 || !dir) {
    runs.push({ runtime, ok: false, detail: result.error?.message || `退出码 ${result.status}` })
    continue
  }
  const data = JSON.parse(readFileSync(join(OUTPUT_ROOT, dir, 'results.json'), 'utf8'))
  runs.push({ runtime, ok: true, dir, data })
}

const rows = []
for (const run of runs) {
  if (!run.ok) {
    rows.push(`| ${run.runtime} | 失败 | ${run.detail} | - | - | - |`)
    continue
  }
  for (const format of ['article', 'script']) {
    const pair = run.data.cases?.[format]
    if (!pair) continue
    const production = pair.workbench.panelQuality?.score ?? pair.workbench.quality.score
    const fair = pair.workbench.quality.score
    const agent = pair.agent.quality.score
    const winner = fair > agent ? '工作台' : fair < agent ? 'Agent' : '平手'
    rows.push(`| ${run.runtime} | ${format === 'article' ? '图文' : '60秒脚本'} | ${production} | ${fair} | ${agent} | ${winner} |`)
  }
}

const summary = [
  '# 多模型内容创作 A/B',
  '',
  `- 时间：${startedAt}`,
  `- 模型：${models.join(' / ')}`,
  '',
  '| 模型 | 格式 | 工作台生产质量 | 工作台公平分 | Agent 公平分 | 胜者 |',
  '| --- | --- | ---: | ---: | ---: | --- |',
  ...rows,
  '',
  '公平分只使用正文、选题、平台与时长；生产质量分使用策略、事实与蓝图约束。',
].join('\n')

const outDir = join(OUTPUT_ROOT, `${stamp()}-multi`)
mkdirSync(outDir, { recursive: true })
writeFileSync(join(outDir, 'results.json'), JSON.stringify({ createdAt: startedAt, models, runs }, null, 2))
writeFileSync(join(outDir, 'summary.md'), summary)
console.log(`\n[AB:multi] ${summary}`)
console.log(`[AB:multi] output: ${outDir}`)
