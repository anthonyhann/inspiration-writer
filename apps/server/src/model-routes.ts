import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { LlmConfig } from '@iw/adapters'
import {
  parseModelRoute,
  type LocalRuntimeInfo,
  type ModelPurpose,
  type ModelRouteId,
  type ProviderConfig,
  type Settings,
} from '@iw/shared'
import { detectLocalRuntimes } from './local-runtimes.ts'
import type { SecretStore } from './secrets.ts'

const DEFAULT_ROUTE: ModelRouteId = 'current'

interface RouteCandidate {
  config: LlmConfig | null
  used: ModelRouteId
  label: string
  reason?: string
}

export interface ResolvedModelRoute {
  purpose: ModelPurpose
  requested: ModelRouteId
  used: ModelRouteId
  config: LlmConfig | null
  label: string
  degraded: boolean
  notice?: string
}

export function routeForPurpose(settings: Settings, purpose: ModelPurpose): ModelRouteId {
  const value = settings.modelRoutes?.[purpose]
  return value && parseModelRoute(value) ? value : DEFAULT_ROUTE
}

export function isMockConfig(config: LlmConfig | null | undefined): boolean {
  return Boolean(config?.transport === 'api' && config.baseUrl.startsWith('mock://'))
}

export function isBillableConfig(config: LlmConfig | null | undefined): boolean {
  return Boolean(config && !isMockConfig(config) && config.transport === 'api')
}

export function engineLabel(route: ResolvedModelRoute): string {
  const config = route.config
  if (!config || isMockConfig(config)) return 'local-structure'
  if (config.transport === 'cli') {
    return `${config.runtime}${config.model ? ` · ${config.model}` : ''}`
  }
  return config.model
}

const LEGACY_LABELS: Record<string, string> = {
  current: '当前连接',
  magpie: 'Magpie 本机网关',
  codex: 'Codex CLI',
  claude: 'Claude Code CLI',
  qwen: 'Qwen Code CLI',
  cursor: 'Cursor Agent CLI',
  ollama: 'Ollama 本地模型',
  lmstudio: 'LM Studio 本地模型',
  llamacpp: 'llama.cpp 本地模型',
  custom: '自定义本机 CLI',
}

function configLabel(config: LlmConfig | null): string {
  if (!config) return '未配置'
  if (isMockConfig(config)) return '本地结构草稿'
  if (config.transport === 'cli') {
    return `${LEGACY_LABELS[config.runtime] ?? config.runtime}${config.model ? ` · ${config.model}` : ''}`
  }
  return config.model
}

function runtimeRouteLabel(runtime: LocalRuntimeInfo | undefined, fallback: string): string {
  return runtime?.label ?? LEGACY_LABELS[fallback] ?? fallback
}

function claudeUsesMagpieGateway(): boolean {
  try {
    const value = JSON.parse(readFileSync(join(homedir(), '.claude/settings.json'), 'utf8')) as {
      env?: Record<string, unknown>
    }
    const baseUrl = typeof value.env?.ANTHROPIC_BASE_URL === 'string' ? value.env.ANTHROPIC_BASE_URL : ''
    if (!baseUrl) return false
    const url = new URL(baseUrl)
    return ['127.0.0.1', 'localhost', '::1'].includes(url.hostname) && (url.port === '3425' || baseUrl.includes('magpie'))
  } catch {
    return false
  }
}

function claudeModelDefault(
  provider: ProviderConfig,
  current: LlmConfig | null,
  detected?: LocalRuntimeInfo[],
): string | undefined {
  if (!claudeUsesMagpieGateway()) return undefined
  if (provider.mode === 'local' && provider.runtime === 'magpie' && current?.transport === 'api' && current.model) {
    return current.model
  }
  const magpie = detected?.find(runtime => runtime.id === 'magpie')
  return magpie?.defaultModel ?? 'group/cheap-first'
}

/** 解析任意路由目标：当前连接、任意本机运行时、任意 API 配档。 */
async function routeCandidate(
  route: ModelRouteId,
  current: LlmConfig | null,
  provider: ProviderConfig,
  runtimes: () => Promise<LocalRuntimeInfo[]>,
  profiles: () => ReturnType<SecretStore['profiles']>,
  profileConfig: (id: string) => LlmConfig | null,
): Promise<RouteCandidate> {
  const parsed = parseModelRoute(route)
  if (!parsed) {
    return { config: null, used: route, label: route, reason: `未知路由：${route}` }
  }

  if (parsed.kind === 'current') {
    return { config: current, used: 'current', label: configLabel(current) }
  }

  if (parsed.kind === 'profile') {
    const profile = profiles().find(row => row.id === parsed.id)
    if (!profile) {
      return { config: null, used: route, label: '已删除的 API 配置', reason: '这个 API 配置已被删除' }
    }
    const config = profileConfig(parsed.id)
    if (!config) {
      return { config: null, used: route, label: profile.name, reason: `${profile.name} 缺少 API Key` }
    }
    return { config, used: route, label: `${profile.name} · ${profile.model}` }
  }

  const runtimeId = parsed.id as LocalRuntimeInfo['id']
  const detected = await runtimes()
  const runtime = detected.find(row => row.id === runtimeId)

  // 本机网关类：Magpie / Ollama / LM Studio / llama.cpp
  if (runtime && (runtime.kind === 'gateway' || runtimeId === 'magpie')) {
    if (provider.mode === 'local' && provider.runtime === runtimeId && current?.transport === 'api' && !isMockConfig(current)) {
      return { config: current, used: route, label: configLabel(current) }
    }
    if (!runtime.available || !runtime.baseUrl || !runtime.defaultModel) {
      return {
        config: null,
        used: route,
        label: runtimeRouteLabel(runtime, runtimeId),
        reason: runtime.needsKey
          ? `${runtimeRouteLabel(runtime, runtimeId)} 要求 Key，请先启用`
          : runtime.installed
            ? `${runtimeRouteLabel(runtime, runtimeId)} 未启动`
            : `${runtimeRouteLabel(runtime, runtimeId)} 未安装`,
      }
    }
    if (runtime.needsKey) {
      return { config: null, used: route, label: runtimeRouteLabel(runtime, runtimeId), reason: `${runtimeRouteLabel(runtime, runtimeId)} 要求 Key，请先启用` }
    }
    return {
      config: { transport: 'api', baseUrl: runtime.baseUrl, model: runtime.defaultModel, apiKey: '' },
      used: route,
      label: `${runtime.label} · ${runtime.defaultModel}`,
    }
  }

  // 自定义 CLI：复用当前已保存的命令
  if (runtimeId === 'custom') {
    if (provider.mode === 'local' && provider.runtime === 'custom' && current?.transport === 'cli') {
      return { config: current, used: route, label: configLabel(current) }
    }
    return { config: null, used: route, label: LEGACY_LABELS.custom!, reason: '先在模型连接中保存自定义 CLI' }
  }

  // 内置 CLI：Codex / Claude / Qwen / Cursor
  if (provider.mode === 'local' && provider.runtime === runtimeId && current?.transport === 'cli') {
    const config = runtimeId === 'claude' && !current.model
      ? { ...current, model: claudeModelDefault(provider, current, detected) }
      : current
    return { config, used: route, label: configLabel(config) }
  }
  if (!runtime?.available || !runtime.command) {
    return {
      config: null,
      used: route,
      label: runtimeRouteLabel(runtime, runtimeId),
      reason: `${runtimeRouteLabel(runtime, runtimeId)} 未安装或命令不可用`,
    }
  }
  return {
    config: {
      transport: 'cli',
      runtime: runtimeId as 'codex' | 'claude' | 'qwen' | 'cursor' | 'custom',
      command: runtime.command,
      args: [],
      ...(runtimeId === 'claude' ? { model: claudeModelDefault(provider, current, detected) } : {}),
    },
    used: route,
    label: runtime.label,
  }
}

async function resolveOne(
  purpose: ModelPurpose,
  settings: Settings,
  current: LlmConfig | null,
  provider: ProviderConfig,
  runtimes: () => Promise<LocalRuntimeInfo[]>,
  secrets: SecretStore,
): Promise<ResolvedModelRoute> {
  const requested = routeForPurpose(settings, purpose)
  let candidate: RouteCandidate
  try {
    candidate = await routeCandidate(requested, current, provider, runtimes, () => secrets.profiles(), id => secrets.profileConfig(id))
  } catch (error) {
    candidate = {
      config: null,
      used: requested,
      label: requested,
      reason: `${requested} 检测失败：${error instanceof Error ? error.message : String(error)}`,
    }
  }

  if (candidate.config && (!isMockConfig(candidate.config) || requested === 'current')) {
    return {
      purpose,
      requested,
      used: candidate.used,
      config: candidate.config,
      label: candidate.label,
      degraded: isMockConfig(candidate.config),
    }
  }

  if (requested !== 'current') {
    const reason = candidate.reason ?? `${candidate.label || requested} 不可用`
    if (current) {
      return {
        purpose,
        requested,
        used: 'current',
        config: current,
        label: configLabel(current),
        degraded: true,
        notice: `${reason}，已回退当前连接`,
      }
    }
    return {
      purpose,
      requested,
      used: requested,
      config: null,
      label: '结构草稿',
      degraded: true,
      notice: `${reason}，已降级为结构草稿`,
    }
  }

  return {
    purpose,
    requested,
    used: 'current',
    config: null,
    label: '结构草稿',
    degraded: true,
    notice: '当前连接未配置，已降级为结构草稿',
  }
}

export async function resolveModelRoutes(input: {
  secrets: SecretStore
  settings: Settings
  purposes: readonly ModelPurpose[]
  runtimes?: LocalRuntimeInfo[]
}): Promise<Partial<Record<ModelPurpose, ResolvedModelRoute>>> {
  const current = input.secrets.llmConfig()
  const provider = input.secrets.provider()
  let loadedRuntimes = input.runtimes
  const runtimes = async () => {
    loadedRuntimes ??= await detectLocalRuntimes()
    return loadedRuntimes
  }

  const entries = await Promise.all(input.purposes.map(async purpose => {
    const resolved = await resolveOne(purpose, input.settings, current, provider, runtimes, input.secrets)
    return [purpose, resolved] as const
  }))
  return Object.fromEntries(entries) as Partial<Record<ModelPurpose, ResolvedModelRoute>>
}
