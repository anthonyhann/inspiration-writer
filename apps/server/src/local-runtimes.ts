import { spawn } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { LocalModelOption, LocalRuntimeId, LocalRuntimeInfo } from '@iw/shared'

const HOME = homedir()
const MAGPIE_BINARY_CANDIDATES = [
  '/Applications/magpie.app/Contents/MacOS/magpie',
  join(HOME, 'Applications/magpie.app/Contents/MacOS/magpie'),
]
const COMMON_BIN_DIRS = [
  '/opt/homebrew/bin',
  '/usr/local/bin',
  '/usr/bin',
  '/bin',
  join(HOME, '.local/bin'),
  join(HOME, '.opencode/bin'),
  join(HOME, '.bun/bin'),
  join(HOME, '.volta/bin'),
  join(HOME, '.cargo/bin'),
  join(HOME, '.npm-global/bin'),
]
const RUNTIME_CACHE_MS = 15_000

/** 本地推理服务的常见 OpenAI 兼容端点。 */
const LOCAL_INFERENCE_ENDPOINTS: { id: LocalRuntimeId; ports: number[] }[] = [
  { id: 'ollama', ports: [11434] },
  { id: 'lmstudio', ports: [1234, 1235, 1236] },
  { id: 'llamacpp', ports: [8080, 8081, 8082, 8083, 8090, 9000] },
]

let runtimeCache: { at: number; runtimes: LocalRuntimeInfo[] } | null = null

interface Capture {
  code: number | null
  stdout: string
  stderr: string
}

interface GatewayModels {
  ok: boolean
  latencyMs: number
  detail: string
  models: LocalModelOption[]
  needsKey: boolean
}

function pathDirs(): string[] {
  const dirs = [...(process.env.PATH ?? '').split(':'), ...COMMON_BIN_DIRS]
  const nvmRoot = join(HOME, '.nvm/versions/node')
  if (existsSync(nvmRoot)) {
    for (const version of readdirSync(nvmRoot)) dirs.push(join(nvmRoot, version, 'bin'))
  }
  return [...new Set(dirs.filter(Boolean))]
}

function executableIn(dir: string, name: string): string | null {
  const path = join(dir, name)
  return existsSync(path) ? path : null
}

export function resolveExecutable(name: string): string | null {
  if (name.includes('/') && existsSync(name)) return name
  for (const dir of pathDirs()) {
    const found = executableIn(dir, name)
    if (found) return found
  }
  return null
}

function capture(command: string, args: string[], timeoutMs = 5_000): Promise<Capture> {
  return new Promise(resolve => {
    let stdout = ''
    let stderr = ''
    let settled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const finish = (result: Capture) => {
      if (settled) return
      settled = true
      if (timer) clearTimeout(timer)
      resolve(result)
    }
    let child
    try {
      child = spawn(command, args, {
        env: { ...process.env, PATH: pathDirs().join(':') },
        stdio: ['ignore', 'pipe', 'pipe'],
      })
    } catch (error) {
      resolve({ code: null, stdout: '', stderr: error instanceof Error ? error.message : String(error) })
      return
    }
    timer = setTimeout(() => {
      child.kill('SIGKILL')
      finish({ code: null, stdout, stderr: `${stderr}\n命令超时` })
    }, timeoutMs)
    child.stdout.on('data', data => { stdout = (stdout + String(data)).slice(-12_000) })
    child.stderr.on('data', data => { stderr = (stderr + String(data)).slice(-12_000) })
    child.on('error', error => finish({ code: null, stdout, stderr: error.message }))
    child.on('close', code => finish({ code, stdout, stderr }))
  })
}

async function probeVersion(command: string, args: string[] = ['--version']): Promise<{ ok: boolean; detail: string }> {
  const result = await capture(command, args, 5_000)
  const detail = (result.stdout || result.stderr).trim().split('\n')[0]?.slice(0, 160) || ''
  return { ok: result.code === 0 || Boolean(detail), detail }
}

function magpieGateway(): { addr: string; baseUrl: string; version?: string } {
  const file = join(HOME, '.config/magpie/gateway.json')
  if (existsSync(file)) {
    try {
      const value = JSON.parse(readFileSync(file, 'utf8')) as { addr?: string; version?: string }
      if (value.addr) {
        return {
          addr: value.addr,
          baseUrl: `${value.addr.startsWith('http') ? value.addr : `http://${value.addr}`}/v1`,
          version: value.version,
        }
      }
    } catch {
      // Fall through to the default address.
    }
  }
  return { addr: '127.0.0.1:3425', baseUrl: 'http://127.0.0.1:3425/v1' }
}

async function readGatewayModels(baseUrl: string, apiKey?: string): Promise<GatewayModels> {
  const started = Date.now()
  try {
    const response = await fetch(`${baseUrl.replace(/\/+$/, '')}/models`, {
      headers: apiKey ? { authorization: `Bearer ${apiKey}` } : {},
      signal: AbortSignal.timeout(3_000),
    })
    const text = await response.text()
    if (response.status === 401 || response.status === 403) {
      return { ok: false, latencyMs: Date.now() - started, detail: '网关要求 Key', models: [], needsKey: true }
    }
    if (!response.ok) {
      return { ok: false, latencyMs: Date.now() - started, detail: `网关 HTTP ${response.status}`, models: [], needsKey: false }
    }
    const parsed = JSON.parse(text) as { data?: Array<{ id?: string; display_name?: string; type?: string }> }
    const models = (Array.isArray(parsed.data) ? parsed.data : [])
      .filter(row => typeof row.id === 'string' && row.id)
      .filter(row => row.type !== 'image' && row.type !== 'video')
      .map(row => ({ id: row.id!, label: row.display_name || row.id! }))
      .filter((row, index, list) => list.findIndex(item => item.id === row.id) === index)
      .slice(0, 300)
    return {
      ok: true,
      latencyMs: Date.now() - started,
      detail: `网关已连通 · ${models.length} 个模型`,
      models,
      needsKey: false,
    }
  } catch (error) {
    return {
      ok: false,
      latencyMs: Date.now() - started,
      detail: error instanceof Error ? error.message : '网关不可达',
      models: [],
      needsKey: false,
    }
  }
}

function defaultMagpieModel(models: LocalModelOption[]): string | undefined {
  const ids = models.map(model => model.id)
  return ['group/cheap-first', 'auto/deepseek-v4-flash', 'auto/deepseek-v4-pro']
    .find(id => ids.includes(id)) ?? models[0]?.id
}

async function detectMagpie(): Promise<LocalRuntimeInfo> {
  const binary = MAGPIE_BINARY_CANDIDATES.find(path => existsSync(path)) ?? resolveExecutable('magpie')
  const gateway = magpieGateway()
  const probe = await readGatewayModels(gateway.baseUrl)
  const version = gateway.version || (binary ? (await probeVersion(binary)).detail : undefined)
  return {
    id: 'magpie',
    label: 'Magpie 本机网关',
    kind: 'gateway',
    installed: Boolean(binary),
    available: probe.ok,
    direct: true,
    ...(binary ? { command: binary } : {}),
    baseUrl: gateway.baseUrl,
    ...(version ? { version } : {}),
    detail: probe.ok
      ? probe.detail
      : binary
        ? `已安装，网关未启动（${gateway.addr}）`
        : '未检测到 Magpie；先打开 Magpie 或安装后重试',
    models: probe.models,
    ...(defaultMagpieModel(probe.models) ? { defaultModel: defaultMagpieModel(probe.models) } : {}),
    ...(probe.needsKey ? { needsKey: true } : {}),
  }
}

const CLI_RUNTIMES: { id: LocalRuntimeId; label: string; binary: string; kind: LocalRuntimeInfo['kind']; detail: string }[] = [
  { id: 'codex', label: 'Codex CLI', binary: 'codex', kind: 'cli', detail: '使用 Codex 当前登录；只读沙箱调用' },
  { id: 'claude', label: 'Claude Code CLI', binary: 'claude', kind: 'cli', detail: '使用 Claude Code 当前登录；关闭全部内置工具' },
  { id: 'qwen', label: 'Qwen Code CLI', binary: 'qwen', kind: 'cli', detail: '使用 Qwen Code 当前登录；以 JSON 结果返回' },
  { id: 'cursor', label: 'Cursor Agent CLI', binary: 'cursor-agent', kind: 'cli', detail: '使用 Cursor 登录；需先执行 cursor-agent login' },
]

async function detectCli(
  spec: (typeof CLI_RUNTIMES)[number],
): Promise<LocalRuntimeInfo> {
  const command = resolveExecutable(spec.binary)
  const probe = command ? await probeVersion(command) : { ok: false, detail: '' }
  return {
    id: spec.id,
    label: spec.label,
    kind: spec.kind,
    installed: Boolean(command),
    available: Boolean(command),
    direct: true,
    ...(command ? { command } : {}),
    ...(probe.detail ? { version: probe.detail } : {}),
    detail: command ? spec.detail : `未找到 ${spec.binary} 命令`,
    models: [],
  }
}

/** 探测 Ollama / LM Studio / llama.cpp 这类本地 OpenAI 兼容服务。 */
async function detectLocalInference(spec: { id: LocalRuntimeId; ports: number[] }): Promise<LocalRuntimeInfo> {
  const labels: Record<string, string> = {
    ollama: 'Ollama',
    lmstudio: 'LM Studio',
    llamacpp: 'llama.cpp Server',
  }
  for (const port of spec.ports) {
    const baseUrl = `http://127.0.0.1:${port}/v1`
    const probe = await readGatewayModels(baseUrl)
    if (!probe.ok) continue
    return {
      id: spec.id,
      label: labels[spec.id] ?? spec.id,
      kind: 'gateway',
      installed: true,
      available: true,
      direct: true,
      baseUrl,
      detail: `${labels[spec.id] ?? spec.id} · ${probe.detail}`,
      models: probe.models,
      ...(probe.models[0] ? { defaultModel: probe.models[0].id } : {}),
      ...(probe.needsKey ? { needsKey: true } : {}),
    }
  }
  return {
    id: spec.id,
    label: labels[spec.id] ?? spec.id,
    kind: 'gateway',
    installed: existsSync(join(HOME, `.${spec.id}`)) || existsSync('/Applications/LM Studio.app'),
    available: false,
    direct: true,
    detail: `未在 ${spec.ports.join(' / ')} 端口检测到服务；启动后重新检测`,
    models: [],
  }
}

async function detectMultica(): Promise<LocalRuntimeInfo> {
  const command = resolveExecutable('multica')
  return {
    id: 'multica',
    label: 'Multica',
    kind: 'agent',
    installed: Boolean(command),
    available: Boolean(command),
    direct: false,
    ...(command ? { command } : {}),
    detail: command
      ? 'Agent 调度器 · 不是模型直连；成稿请用 Magpie / Codex / Claude / Qwen'
      : '未找到 multica 命令',
    models: [],
  }
}

export async function detectLocalRuntimes(force = false): Promise<LocalRuntimeInfo[]> {
  if (!force && runtimeCache && Date.now() - runtimeCache.at < RUNTIME_CACHE_MS) {
    return runtimeCache.runtimes
  }
  const [magpie, ...rest] = await Promise.all([
    detectMagpie(),
    ...CLI_RUNTIMES.map(spec => detectCli(spec)),
    ...LOCAL_INFERENCE_ENDPOINTS.map(spec => detectLocalInference(spec)),
    detectMultica(),
  ])
  const cliRuntimes = rest.slice(0, CLI_RUNTIMES.length)
  const inferenceRuntimes = rest.slice(CLI_RUNTIMES.length, CLI_RUNTIMES.length + LOCAL_INFERENCE_ENDPOINTS.length)
  const multica = rest.at(-1)!
  const runtimes: LocalRuntimeInfo[] = [
    magpie,
    ...cliRuntimes,
    ...inferenceRuntimes,
    multica,
    {
      id: 'custom',
      label: '自定义本机 CLI',
      kind: 'custom',
      installed: true,
      available: true,
      direct: true,
      detail: 'stdin → stdout；命令以临时目录为工作目录运行',
      models: [],
    },
  ]
  runtimeCache = { at: Date.now(), runtimes }
  return runtimes
}

export async function testLocalRuntime(input: {
  runtime: LocalRuntimeId
  baseUrl?: string
  command?: string
  apiKey?: string
}): Promise<{ ok: boolean; latencyMs: number; detail: string }> {
  if (input.runtime === 'magpie') {
    const gateway = input.baseUrl?.trim() || magpieGateway().baseUrl
    const result = await readGatewayModels(gateway, input.apiKey)
    return { ok: result.ok, latencyMs: result.latencyMs, detail: result.detail }
  }
  if (input.runtime === 'ollama' || input.runtime === 'lmstudio' || input.runtime === 'llamacpp') {
    const gateway = input.baseUrl?.trim()
    if (!gateway) return { ok: false, latencyMs: 0, detail: '请填写本地服务地址' }
    const result = await readGatewayModels(gateway, input.apiKey)
    return { ok: result.ok, latencyMs: result.latencyMs, detail: result.detail }
  }
  if (input.runtime === 'multica') {
    return { ok: false, latencyMs: 0, detail: 'Multica 是 agent 调度器，不提供模型直连；请选择 Magpie、Codex、Claude、Qwen 或自定义 CLI' }
  }
  const command = input.command?.trim() || (input.runtime === 'custom' ? '' : resolveExecutable(input.runtime === 'cursor' ? 'cursor-agent' : input.runtime))
  if (!command) return { ok: false, latencyMs: 0, detail: '没有找到命令路径' }
  if (input.runtime === 'custom' && !existsSync(command) && !resolveExecutable(command)) {
    return { ok: false, latencyMs: 0, detail: '自定义命令不存在或不可执行' }
  }
  const started = Date.now()
  const probe = await probeVersion(command, ['--version'])
  return {
    ok: probe.ok,
    latencyMs: Date.now() - started,
    detail: probe.detail || '命令可执行；真实生成时再验证模型登录',
  }
}
