import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { normalizeOpenAiBaseUrl, type CliRuntime, type LlmConfig } from '@iw/adapters'
import type {
  ByokProfile,
  ByokProfileInput,
  ImageProviderConfig,
  ImageProviderInput,
  LocalRuntimeId,
  ProviderConfig,
  ProviderInput,
  ProviderMode,
  ProviderTransport,
} from '@iw/shared'

interface StoredApiProfile {
  id: string
  name: string
  baseUrl: string
  model: string
  apiKey: string
}

interface StoredImageProvider {
  baseUrl: string
  model: string
  apiKey: string
  size?: string
}

interface StoredProvider {
  mode?: ProviderMode
  transport?: ProviderTransport
  baseUrl?: string
  model?: string
  apiKey?: string
  runtime?: LocalRuntimeId
  command?: string
  args?: string[]
  /** 当前使用的 API 档；缺省时回落到 baseUrl/model/apiKey 旧结构。 */
  activeProfileId?: string
  profiles?: StoredApiProfile[]
  image?: StoredImageProvider
}

const LOCAL_RUNTIMES = new Set<LocalRuntimeId>([
  'magpie',
  'codex',
  'claude',
  'qwen',
  'cursor',
  'ollama',
  'lmstudio',
  'llamacpp',
  'multica',
  'custom',
])
const CLI_RUNTIMES = new Set<CliRuntime>(['codex', 'claude', 'qwen', 'cursor', 'custom'])

function maskKey(key: string): string {
  if (!key) return ''
  return key.length > 8 ? `${key.slice(0, 3)}…${key.slice(-4)}` : '已保存'
}

function cleanArgs(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value
    .map(arg => (typeof arg === 'string' ? arg.trim().slice(0, 300) : ''))
    .filter(Boolean)
    .slice(0, 20)
}

function newProfileId(): string {
  return `ap_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
}

function normalizeProfiles(value: StoredProvider | null): StoredApiProfile[] {
  const profiles = Array.isArray(value?.profiles)
    ? value!.profiles!
        .map(profile => ({
          id: typeof profile.id === 'string' && profile.id ? profile.id : newProfileId(),
          name: typeof profile.name === 'string' && profile.name.trim() ? profile.name.trim().slice(0, 40) : '未命名连接',
          baseUrl: normalizeOpenAiBaseUrl(typeof profile.baseUrl === 'string' ? profile.baseUrl : ''),
          model: typeof profile.model === 'string' ? profile.model.trim().slice(0, 120) : '',
          apiKey: typeof profile.apiKey === 'string' ? profile.apiKey : '',
        }))
        .filter(profile => profile.baseUrl && profile.model)
    : []
  return profiles
}

function normalizeImageProvider(value: unknown): StoredImageProvider | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const row = value as Record<string, unknown>
  const baseUrl = normalizeOpenAiBaseUrl(typeof row.baseUrl === 'string' ? row.baseUrl : '')
  const model = typeof row.model === 'string' ? row.model.trim().slice(0, 120) : ''
  if (!baseUrl || !model) return undefined
  const size = typeof row.size === 'string' ? row.size.trim().slice(0, 40) : ''
  return {
    baseUrl,
    model,
    apiKey: typeof row.apiKey === 'string' ? row.apiKey : '',
    ...(size ? { size } : {}),
  }
}

export class SecretStore {
  private readonly path: string

  constructor(dataDir: string) {
    mkdirSync(dataDir, { recursive: true })
    this.path = join(dataDir, 'secrets.json')
  }

  private read(): StoredProvider | null {
    if (!existsSync(this.path)) return null
    try {
      const value = JSON.parse(readFileSync(this.path, 'utf8')) as StoredProvider
      if (!value || typeof value !== 'object') return null
      const mode = value.mode === 'local' ? 'local' : 'api'
      const runtime = LOCAL_RUNTIMES.has(value.runtime as LocalRuntimeId) ? value.runtime : undefined
      return {
        mode,
        transport: value.transport === 'cli' ? 'cli' : 'api',
        baseUrl: typeof value.baseUrl === 'string' ? normalizeOpenAiBaseUrl(value.baseUrl) : '',
        model: typeof value.model === 'string' ? value.model : '',
        apiKey: typeof value.apiKey === 'string' ? value.apiKey : '',
        runtime,
        command: typeof value.command === 'string' ? value.command : '',
        args: cleanArgs(value.args),
        ...(normalizeImageProvider(value.image) ? { image: normalizeImageProvider(value.image) } : {}),
        ...(typeof value.activeProfileId === 'string' ? { activeProfileId: value.activeProfileId } : {}),
        profiles: normalizeProfiles(value),
      }
    } catch {
      return null
    }
  }

  private write(value: StoredProvider): void {
    const existing = this.read()
    const next: StoredProvider = {
      ...(existing ?? {}),
      ...value,
      ...(value.image === undefined && existing?.image ? { image: existing.image } : {}),
    }
    writeFileSync(this.path, JSON.stringify(next, null, 2), { mode: 0o600 })
    chmodSync(this.path, 0o600)
  }

  private toPublicProfile(profile: StoredApiProfile, active: boolean): ByokProfile {
    return {
      id: profile.id,
      name: profile.name,
      baseUrl: profile.baseUrl,
      model: profile.model,
      apiKeyMasked: maskKey(profile.apiKey),
      configured: Boolean(profile.apiKey),
      isDefault: active,
    }
  }

  /** 所有已保存的远程 API 配档（不含明文 Key）。 */
  profiles(): ByokProfile[] {
    const value = this.read()
    if (!value) return []
    // 旧结构（只有顶层 baseUrl/model/apiKey）迁移一次，之后不再合成，避免出现重复的“默认连接”。
    const existing = normalizeProfiles(value)
    if (!existing.length && value.mode === 'api' && value.baseUrl && value.model) {
      const migrated: StoredApiProfile = {
        id: newProfileId(),
        name: '默认连接',
        baseUrl: value.baseUrl,
        model: value.model,
        apiKey: value.apiKey ?? '',
      }
      this.write({ ...value, activeProfileId: migrated.id, profiles: [migrated] })
      return [this.toPublicProfile(migrated, true)]
    }
    const active = this.activeProfile(value)
    return existing.map(profile => this.toPublicProfile(profile, active?.id === profile.id))
  }

  private activeProfile(value: StoredProvider | null): StoredApiProfile | undefined {
    if (!value) return undefined
    const profiles = normalizeProfiles(value)
    if (value.activeProfileId) {
      const matched = profiles.find(profile => profile.id === value.activeProfileId)
      if (matched) return matched
    }
    if (value.mode === 'api' && value.baseUrl && value.model) {
      return {
        id: 'legacy',
        name: '默认连接',
        baseUrl: value.baseUrl,
        model: value.model,
        apiKey: value.apiKey ?? '',
      }
    }
    return profiles[0]
  }

  provider(): ProviderConfig {
    const value = this.read()
    const mode: ProviderMode = value?.mode === 'local' ? 'local' : 'api'
    const runtime = value?.runtime
    const localGateway = runtime === 'magpie' || runtime === 'ollama' || runtime === 'lmstudio' || runtime === 'llamacpp'
    const transport: ProviderTransport = mode === 'local' && !localGateway ? 'cli' : 'api'
    const provider = mode === 'api'
      ? (value?.baseUrl?.startsWith('mock://') ? 'mock' : 'openai-compatible')
      : runtime === 'magpie'
        ? 'magpie'
        : ['ollama', 'lmstudio', 'llamacpp'].includes(runtime ?? '')
          ? 'openai-compatible'
          : 'cli'
    const active = mode === 'api' ? this.activeProfile(value) : undefined
    const baseUrl = mode === 'api'
      ? active?.baseUrl ?? value?.baseUrl ?? ''
      : localGateway
        ? value?.baseUrl ?? ''
        : ''
    const configured = mode === 'api'
      ? Boolean(active?.baseUrl && active?.model && active?.apiKey)
      : localGateway
        ? Boolean(value?.baseUrl && value?.model)
        : Boolean(value?.command)
    return {
      mode,
      transport,
      provider,
      baseUrl,
      model: (mode === 'api' ? active?.model : value?.model) ?? '',
      apiKeyMasked: maskKey(mode === 'api' ? active?.apiKey ?? '' : value?.apiKey ?? ''),
      configured,
      ...(runtime ? { runtime } : {}),
      ...(value?.command ? { command: value.command } : {}),
      ...(value?.args?.length ? { args: value.args } : {}),
      ...(active ? { profileId: active.id } : {}),
      detail: mode === 'api'
        ? active ? `API 直连 · ${active.name}` : 'OpenAI 兼容 API 直连'
        : runtime === 'magpie'
          ? 'Magpie 本机网关'
          : runtime === 'ollama'
            ? 'Ollama 本地模型'
            : runtime === 'lmstudio'
              ? 'LM Studio 本地模型'
              : runtime === 'llamacpp'
                ? 'llama.cpp 本地模型'
                : runtime === 'custom'
                  ? '自定义本机 CLI'
                  : '本机 CLI 订阅',
    }
  }

  imageProvider(): ImageProviderConfig {
    const image = this.read()?.image
    return {
      baseUrl: image?.baseUrl ?? '',
      model: image?.model ?? '',
      apiKeyMasked: maskKey(image?.apiKey ?? ''),
      configured: Boolean(image?.baseUrl && image.model && image.apiKey),
      ...(image?.size ? { size: image.size } : {}),
      detail: image ? `图片模型 · ${image.model}` : 'OpenAI 兼容图片接口',
    }
  }

  imageConfig(): { baseUrl: string; model: string; apiKey: string; size?: string } | null {
    const image = this.read()?.image
    if (!image?.baseUrl || !image.model || !image.apiKey) return null
    return {
      baseUrl: image.baseUrl,
      model: image.model,
      apiKey: image.apiKey,
      ...(image.size ? { size: image.size } : {}),
    }
  }

  saveImageProvider(input: ImageProviderInput): ImageProviderConfig {
    const current = this.read()
    const baseUrl = normalizeOpenAiBaseUrl(input.baseUrl ?? '')
    const model = input.model?.trim().slice(0, 120) ?? ''
    if (!baseUrl || !model) throw new Error('图片模型 Base URL 和模型名不能为空')
    const apiKey = input.apiKey?.trim() || current?.image?.apiKey || ''
    if (!apiKey) throw new Error('首次配置图片模型请填写 API Key')
    const size = input.size?.trim().slice(0, 40)
    this.write({
      ...(current ?? { mode: 'api' as const, transport: 'api' as const }),
      image: { baseUrl, model, apiKey, ...(size ? { size } : {}) },
    })
    return this.imageProvider()
  }

  llmConfig(): LlmConfig | null {
    const value = this.read()
    if (!value) return null
    if (value.mode === 'local') {
      if (value.runtime === 'magpie' || value.runtime === 'ollama' || value.runtime === 'lmstudio' || value.runtime === 'llamacpp') {
        if (!value.baseUrl?.trim() || !value.model?.trim()) return null
        return {
          transport: 'api',
          baseUrl: value.baseUrl.trim(),
          model: value.model.trim(),
          apiKey: value.apiKey?.trim() ?? '',
        }
      }
      if (!value.runtime || !CLI_RUNTIMES.has(value.runtime as CliRuntime) || !value.command?.trim()) return null
      return {
        transport: 'cli',
        runtime: value.runtime as CliRuntime,
        command: value.command.trim(),
        args: value.args ?? [],
        ...(value.model?.trim() ? { model: value.model.trim() } : {}),
      }
    }
    const active = this.activeProfile(value)
    if (!active?.apiKey?.trim()) return null
    return {
      transport: 'api',
      baseUrl: active.baseUrl,
      model: active.model,
      apiKey: active.apiKey.trim(),
    }
  }

  save(input: ProviderInput): ProviderConfig {
    const current = this.read()
    const mode: ProviderMode = input.mode === 'local' ? 'local' : 'api'
    if (mode === 'api') {
      const baseUrl = normalizeOpenAiBaseUrl(input.baseUrl)
      const model = input.model.trim()
      if (!baseUrl || !model) throw new Error('Base URL 和模型名不能为空')
      const apiKey = input.apiKey?.trim() || current?.apiKey || ''
      if (!apiKey) throw new Error('首次配置请填写 API Key')
      const profiles = normalizeProfiles(current)
      const matched = input.profileId ? profiles.find(profile => profile.id === input.profileId) : undefined
      const nextProfile: StoredApiProfile = {
        id: matched?.id ?? newProfileId(),
        name: matched?.name ?? '默认连接',
        baseUrl,
        model,
        apiKey,
      }
      const nextProfiles = matched
        ? profiles.map(profile => (profile.id === matched.id ? nextProfile : profile))
        : [...profiles, nextProfile]
      this.write({
        mode: 'api',
        transport: 'api',
        activeProfileId: nextProfile.id,
        profiles: nextProfiles,
        baseUrl,
        model,
        apiKey,
      })
      return this.provider()
    }

    const runtime = input.runtime
    if (!runtime || !LOCAL_RUNTIMES.has(runtime) || runtime === 'multica') {
      throw new Error('Multica 是 agent 调度器，不提供模型直连；请选择 Magpie、Codex、Claude、Qwen 或自定义 CLI')
    }
    const model = input.model?.trim() ?? ''
    const apiKey = input.apiKey?.trim() || current?.apiKey || ''
    if (runtime === 'magpie' || runtime === 'ollama' || runtime === 'lmstudio' || runtime === 'llamacpp') {
      const baseUrl = input.baseUrl?.trim() ?? ''
      if (!baseUrl || !model) throw new Error('请填写本地服务地址和模型')
      this.write({
        mode: 'local',
        transport: 'api',
        runtime,
        baseUrl,
        model,
        apiKey,
        profiles: normalizeProfiles(current),
        ...(current?.activeProfileId ? { activeProfileId: current.activeProfileId } : {}),
      })
      return this.provider()
    }
    const command = input.command?.trim() ?? ''
    if (!command) throw new Error('请填写本机 CLI 命令路径')
    this.write({
      mode: 'local',
      transport: 'cli',
      runtime,
      command,
      model,
      args: cleanArgs(input.args),
      apiKey,
      profiles: normalizeProfiles(current),
      ...(current?.activeProfileId ? { activeProfileId: current.activeProfileId } : {}),
    })
    return this.provider()
  }

  saveProfile(input: ByokProfileInput): ByokProfile {
    const current = this.read()
    const profiles = normalizeProfiles(current)
    const matched = input.id ? profiles.find(profile => profile.id === input.id) : undefined
    const baseUrl = normalizeOpenAiBaseUrl(input.baseUrl)
    const model = input.model.trim()
    const name = input.name.trim().slice(0, 40) || '未命名连接'
    const apiKey = input.apiKey?.trim() || matched?.apiKey || ''
    if (!baseUrl || !model) throw new Error('Base URL 和模型名不能为空')
    if (!apiKey) throw new Error('请填写 API Key')
    const next: StoredApiProfile = { id: matched?.id ?? newProfileId(), name, baseUrl, model, apiKey }
    const nextProfiles = matched
      ? profiles.map(profile => (profile.id === matched.id ? next : profile))
      : [...profiles, next]
    this.write({
      mode: 'api',
      transport: 'api',
      activeProfileId: next.id,
      profiles: nextProfiles,
      baseUrl: next.baseUrl,
      model: next.model,
      apiKey: next.apiKey,
    })
    return this.toPublicProfile(next, true)
  }

  deleteProfile(id: string): { ok: boolean; profiles: ByokProfile[] } {
    const current = this.read()
    const profiles = normalizeProfiles(current)
    const next = profiles.filter(profile => profile.id !== id)
    if (next.length === profiles.length) return { ok: false, profiles: this.profiles() }
    const active = current?.activeProfileId === id ? next[0] : this.activeProfile(current)
    this.write({
      ...(current ?? { mode: 'api' as const, transport: 'api' as const }),
      activeProfileId: active?.id,
      profiles: next,
      baseUrl: active?.baseUrl ?? '',
      model: active?.model ?? '',
      apiKey: active?.apiKey ?? '',
    })
    return { ok: true, profiles: this.profiles() }
  }

  activateProfile(id: string): ProviderConfig {
    const current = this.read()
    const profile = normalizeProfiles(current).find(row => row.id === id)
    if (!profile) throw new Error('找不到这个 API 配置')
    this.write({
      mode: 'api',
      transport: 'api',
      activeProfileId: profile.id,
      profiles: normalizeProfiles(current),
      baseUrl: profile.baseUrl,
      model: profile.model,
      apiKey: profile.apiKey,
    })
    return this.provider()
  }

  /** 按配档 id 取出可用于调用的连接配置（含明文 Key，仅在服务端内存中使用）。 */
  profileConfig(id: string): LlmConfig | null {
    const profile = normalizeProfiles(this.read()).find(row => row.id === id)
    if (!profile?.apiKey?.trim()) return null
    return {
      transport: 'api',
      baseUrl: profile.baseUrl,
      model: profile.model,
      apiKey: profile.apiKey.trim(),
    }
  }
}
