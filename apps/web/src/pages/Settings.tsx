import { useEffect, useState } from 'react'
import type {
  AppSnapshot,
  BackupInfo,
  ByokProfile,
  DeviceInfo,
  ImageProviderConfig,
  LocalRuntimeId,
  LocalRuntimeInfo,
  ModelPurpose,
  ModelRouteId,
  ProviderConfig,
  ProviderMode,
  Settings,
} from '@iw/shared'
import { BUILTIN_WRITING_SKILLS, profileRouteId, runtimeRouteId, WRITING_SKILL_CATEGORY_LABEL } from '@iw/shared'
import { CHANNEL_PROFILES } from '@iw/channels'
import { api, ApiError } from '../api.ts'
import { Icon } from '../components/Icon.tsx'
import { applyPreferences } from '../preferences.ts'

type Section = 'providers' | 'skills' | 'account' | 'look' | 'data'

const API_EXAMPLES = [
  { name: 'DeepSeek', detail: '官方 API', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
  { name: '火山方舟 Plan', detail: '自动补 /v3', baseUrl: 'https://ark.cn-beijing.volces.com/api/plan/v3', model: 'deepseek-v4.1-flash' },
  { name: 'OpenAI', detail: '官方 API', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4.1-mini' },
]

const MODEL_PURPOSES: { id: ModelPurpose; label: string }[] = [
  { id: 'write', label: '写稿' },
  { id: 'outline', label: '构思 / 大纲' },
  { id: 'proofread', label: '校对' },
  { id: 'summary', label: '摘要 / 选题' },
]

const MODEL_ROUTE_LABELS: Record<ModelRouteId, string> = {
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

function parseArgs(value: string): string[] {
  return value.trim() ? value.trim().split(/\s+/).slice(0, 20) : []
}

export function SettingsPage() {
  const [section, setSection] = useState<Section>('providers')
  const [settings, setSettings] = useState<Settings>({})
  const [snapshot, setSnapshot] = useState<AppSnapshot | null>(null)
  const [devices, setDevices] = useState<DeviceInfo[]>([])
  const [provider, setProvider] = useState<ProviderConfig | null>(null)
  const [providerMode, setProviderMode] = useState<ProviderMode>('api')
  const [providerForm, setProviderForm] = useState({
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
    apiKey: '',
    name: '默认连接',
  })
  const [profiles, setProfiles] = useState<ByokProfile[]>([])
  const [imageProvider, setImageProvider] = useState<ImageProviderConfig | null>(null)
  const [imageForm, setImageForm] = useState({
    baseUrl: '',
    model: '',
    apiKey: '',
    size: '',
  })
  const [imageResult, setImageResult] = useState('')
  const [imageBusy, setImageBusy] = useState(false)
  const [emailStatus, setEmailStatus] = useState<{
    provider: string
    delivery: 'email' | 'console'
    configured: boolean
    error?: string
  } | null>(null)
  const [editingProfileId, setEditingProfileId] = useState<string | null>(null)
  const [profileBusy, setProfileBusy] = useState<string | null>(null)
  const [localRuntimes, setLocalRuntimes] = useState<LocalRuntimeInfo[]>([])
  const [localRuntimeId, setLocalRuntimeId] = useState<LocalRuntimeId>('magpie')
  const [localBaseUrl, setLocalBaseUrl] = useState('http://127.0.0.1:3425/v1')
  const [localModel, setLocalModel] = useState('')
  const [localCommand, setLocalCommand] = useState('')
  const [localArgs, setLocalArgs] = useState('')
  const [localApiKey, setLocalApiKey] = useState('')
  const [providerResult, setProviderResult] = useState('')
  const [localResult, setLocalResult] = useState('')
  const [testingProvider, setTestingProvider] = useState(false)
  const [testingLocal, setTestingLocal] = useState(false)
  const [detectingLocal, setDetectingLocal] = useState(false)
  const [backups, setBackups] = useState<BackupInfo[]>([])
  const [backupBusy, setBackupBusy] = useState(false)
  const [updateStatus, setUpdateStatus] = useState('')
  const [checkingUpdate, setCheckingUpdate] = useState(false)
  const [updateAvailable, setUpdateAvailable] = useState(false)
  const [passwordOpen, setPasswordOpen] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmNewPassword, setConfirmNewPassword] = useState('')
  const [passwordBusy, setPasswordBusy] = useState(false)
  const [toast, setToast] = useState('')
  const [saving, setSaving] = useState(false)
  const [routeSaving, setRouteSaving] = useState<ModelPurpose | null>(null)
  const [theme, setThemeState] = useState<'light' | 'dark'>(
    document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
  )

  async function load() {
    try {
      const [settingsResult, snapshotResult, devicesResult, providerResponse, backupsResult, profilesResult, emailResult, imageResponse] = await Promise.all([
        api.settings(),
        api.snapshot(),
        api.devices(),
        api.provider(),
        api.backups(),
        api.profiles().catch(() => ({ profiles: [] as ByokProfile[] })),
        api.emailStatus().catch(() => ({ email: null })),
        api.imageProvider().catch(() => ({ provider: null as ImageProviderConfig | null })),
      ])
      setSettings(settingsResult.settings)
      applyPreferences(settingsResult.settings)
      setSnapshot(snapshotResult)
      setDevices(devicesResult.devices)
      setProvider(providerResponse.provider)
      setBackups(backupsResult.backups)
      setProfiles(profilesResult.profiles)
      setImageProvider(imageResponse.provider)
      if (imageResponse.provider?.configured) {
        setImageForm({
          baseUrl: imageResponse.provider.baseUrl,
          model: imageResponse.provider.model,
          apiKey: '',
          size: imageResponse.provider.size ?? '',
        })
      }
      setEmailStatus(emailResult.email)
      setProviderMode(providerResponse.provider.mode)
      if (providerResponse.provider.mode === 'api' && providerResponse.provider.baseUrl) {
        setProviderForm({
          baseUrl: providerResponse.provider.baseUrl,
          model: providerResponse.provider.model,
          apiKey: '',
          name: providerResponse.provider.profileId
            ? profilesResult.profiles.find(row => row.id === providerResponse.provider.profileId)?.name ?? '默认连接'
            : '默认连接',
        })
      }
      if (providerResponse.provider.mode === 'local') {
        setLocalRuntimeId(providerResponse.provider.runtime ?? 'magpie')
        setLocalBaseUrl(providerResponse.provider.baseUrl || 'http://127.0.0.1:3425/v1')
        setLocalModel(providerResponse.provider.model)
        setLocalCommand(providerResponse.provider.command ?? '')
        setLocalArgs((providerResponse.provider.args ?? []).join(' '))
      } else {
        setLocalRuntimeId('magpie')
        setLocalBaseUrl('http://127.0.0.1:3425/v1')
      }
      void api.localRuntimes().then(localResponse => {
        setLocalRuntimes(localResponse.runtimes)
        if (providerResponse.provider.mode !== 'local') {
          const magpie = localResponse.runtimes.find(runtime => runtime.id === 'magpie')
          if (magpie?.available) {
            setLocalRuntimeId('magpie')
            setLocalBaseUrl(magpie.baseUrl ?? 'http://127.0.0.1:3425/v1')
            setLocalModel(magpie.defaultModel ?? '')
          }
        }
      }).catch(() => undefined)
    } catch (cause) {
      setToast(cause instanceof ApiError ? cause.message : '加载失败')
    }
  }

  useEffect(() => {
    void load()
  }, [])

  function flash(text: string) {
    setToast(text)
    window.setTimeout(() => setToast(''), 2600)
  }

  async function save(patch: Settings) {
    setSaving(true)
    try {
      const result = await api.updateSettings(patch)
      setSettings(result.settings)
      flash('设置已保存')
    } catch (cause) {
      flash(cause instanceof ApiError ? cause.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  async function savePurposeRoute(purpose: ModelPurpose, routeId: ModelRouteId) {
    const previous = settings.modelRoutes
    const nextRoutes = { ...previous, [purpose]: routeId }
    setSettings(current => ({ ...current, modelRoutes: nextRoutes }))
    setRouteSaving(purpose)
    try {
      const result = await api.updateSettings({ modelRoutes: nextRoutes })
      setSettings(result.settings)
      const purposeLabel = MODEL_PURPOSES.find(row => row.id === purpose)?.label ?? purpose
      flash(`${purposeLabel}已绑定：${MODEL_ROUTE_LABELS[routeId]}`)
    } catch (cause) {
      setSettings(current => ({ ...current, modelRoutes: previous }))
      flash(cause instanceof ApiError ? cause.message : '用途绑定保存失败')
    } finally {
      setRouteSaving(null)
    }
  }

  function setTheme(next: 'light' | 'dark') {
    setThemeState(next)
    document.documentElement.dataset.theme = next
    localStorage.setItem('iw.theme', next)
    void save({ theme: next })
  }

  function setPreference(key: 'compactDensity' | 'reduceMotion' | 'publishConfirm', value: boolean) {
    const patch = { [key]: value }
    setSettings(current => ({ ...current, ...patch }))
    if (key === 'compactDensity' || key === 'reduceMotion') applyPreferences(patch)
    void save(patch)
  }

  async function logout() {
    await api.logout().catch(() => undefined)
    window.location.reload()
  }

  async function changePassword(event: React.FormEvent) {
    event.preventDefault()
    if (newPassword.length < 8) {
      flash('新密码至少 8 位')
      return
    }
    if (newPassword !== confirmNewPassword) {
      flash('两次输入的新密码不一致')
      return
    }
    setPasswordBusy(true)
    try {
      await api.changePassword(currentPassword, newPassword)
      setPasswordOpen(false)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmNewPassword('')
      flash('密码已更新；其他设备上的登录已退出')
    } catch (cause) {
      flash(cause instanceof ApiError ? cause.message : '修改密码失败')
    } finally {
      setPasswordBusy(false)
    }
  }

  async function toggleGlobalSkill(skillId: string, enabled: boolean) {
    const currentIds = settings.writingSkills ?? BUILTIN_WRITING_SKILLS.filter(skill => skill.enabledByDefault).map(skill => skill.id)
    const next = enabled ? [...new Set([...currentIds, skillId])] : currentIds.filter(id => id !== skillId)
    const previous = settings.writingSkills
    setSettings(current => ({ ...current, writingSkills: next }))
    try {
      const result = await api.updateSettings({ writingSkills: next })
      setSettings(result.settings)
      const skill = BUILTIN_WRITING_SKILLS.find(row => row.id === skillId)
      flash(`${skill?.name ?? 'Skill'} 已${enabled ? '启用' : '关闭'}`)
    } catch (cause) {
      setSettings(current => ({ ...current, writingSkills: previous }))
      flash(cause instanceof ApiError ? cause.message : '保存失败')
    }
  }

  async function saveProvider() {
    try {
      const result = await api.saveProfile({
        id: editingProfileId ?? undefined,
        name: providerForm.name,
        baseUrl: providerForm.baseUrl,
        model: providerForm.model,
        apiKey: providerForm.apiKey || undefined,
      })
      setProvider(result.provider)
      setProfiles(result.profiles)
      setEditingProfileId(result.profile.id)
      setProviderForm({ name: result.profile.name, baseUrl: result.profile.baseUrl, model: result.profile.model, apiKey: '' })
      setProviderResult('已保存并启用；API Key 只写本机 600 权限文件，不回显。')
      flash(`模型连接已保存：${result.profile.name}`)
    } catch (cause) {
      setProviderResult(cause instanceof ApiError ? cause.message : '保存失败')
    }
  }

  async function activateProfile(id: string) {
    setProfileBusy(id)
    try {
      const result = await api.activateProfile(id)
      setProvider(result.provider)
      setProfiles(result.profiles)
      const profile = result.profiles.find(row => row.id === id)
      if (profile) {
        setProviderMode('api')
        setEditingProfileId(profile.id)
        setProviderForm({ baseUrl: profile.baseUrl, model: profile.model, apiKey: '', name: profile.name })
      }
      flash(`已切换到：${profile?.name ?? '这个配置'}`)
    } catch (cause) {
      flash(cause instanceof ApiError ? cause.message : '切换失败')
    } finally {
      setProfileBusy(null)
    }
  }

  async function removeProfile(id: string) {
    const profile = profiles.find(row => row.id === id)
    if (!profile) return
    if (profiles.length <= 1) {
      flash('至少保留一个 API 配置')
      return
    }
    if (!window.confirm(`删除「${profile.name}」？本地稿件不受影响。`)) return
    setProfileBusy(id)
    try {
      const result = await api.deleteProfile(id)
      setProfiles(result.profiles)
      setProvider(result.provider)
      if (editingProfileId === id) {
        setEditingProfileId(null)
        setProviderForm({ name: '', baseUrl: '', model: '', apiKey: '' })
      }
      flash('已删除这个 API 配置')
    } catch (cause) {
      flash(cause instanceof ApiError ? cause.message : '删除失败')
    } finally {
      setProfileBusy(null)
    }
  }

  async function testProfileConnection(id: string) {
    setProfileBusy(id)
    try {
      const result = await api.testProfile(id)
      flash(`${result.ok ? '已连通' : '连接失败'} · ${result.latencyMs}ms · ${result.detail}`)
    } catch (cause) {
      flash(cause instanceof ApiError ? cause.message : '测试失败')
    } finally {
      setProfileBusy(null)
    }
  }

  async function testProvider() {
    setTestingProvider(true)
    setProviderResult('正在测试…')
    try {
      const result = await api.testProvider({ ...providerForm, mode: 'api' })
      setProviderResult(`${result.ok ? '已连通' : '连接失败'} · ${result.latencyMs}ms · ${result.detail}`)
    } catch (cause) {
      setProviderResult(cause instanceof ApiError ? cause.message : '测试失败')
    } finally {
      setTestingProvider(false)
    }
  }

  async function saveImageProvider() {
    setImageBusy(true)
    setImageResult('')
    try {
      const result = await api.saveImageProvider({
        baseUrl: imageForm.baseUrl,
        model: imageForm.model,
        apiKey: imageForm.apiKey || undefined,
        size: imageForm.size.trim() || undefined,
      })
      setImageProvider(result.provider)
      setImageForm(current => ({ ...current, apiKey: '' }))
      setImageResult('图片模型已保存；Key 只写本机 600 文件，不回显。')
      flash('图片模型已保存')
    } catch (cause) {
      setImageResult(cause instanceof ApiError ? cause.message : '图片模型保存失败')
    } finally {
      setImageBusy(false)
    }
  }

  async function testImageProvider() {
    setImageBusy(true)
    setImageResult('正在测试图片端点…')
    try {
      const result = await api.testImageProvider()
      setImageResult(`${result.ok ? '已连通' : '连接失败'} · ${result.latencyMs}ms · ${result.detail}`)
    } catch (cause) {
      setImageResult(cause instanceof ApiError ? cause.message : '测试失败')
    } finally {
      setImageBusy(false)
    }
  }

  function fillApiExample(baseUrl: string, model: string) {
    setProviderForm(current => ({ ...current, baseUrl, model }))
    setProviderMode('api')
    document.getElementById('provider-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    window.setTimeout(() => document.getElementById('provider-base')?.focus(), 350)
  }

  function selectLocalRuntime(id: LocalRuntimeId) {
    const runtime = localRuntimes.find(row => row.id === id)
    setLocalRuntimeId(id)
    setLocalResult('')
    if (!runtime) return
    void enableLocalRuntime(id)
  }

  async function enableLocalRuntime(id: LocalRuntimeId) {
    const runtime = localRuntimes.find(row => row.id === id)
    if (!runtime) return
    setProfileBusy(id)
    try {
      const result = await api.saveProvider({
        mode: 'local',
        runtime: id,
        baseUrl: runtime.kind === 'gateway' ? (runtime.baseUrl ?? localBaseUrl) : '',
        model: runtime.kind === 'gateway' ? (runtime.defaultModel ?? runtime.models[0]?.id ?? '') : localModel,
        ...(runtime.kind === 'gateway' && localApiKey.trim() ? { apiKey: localApiKey.trim() } : {}),
        ...(runtime.kind === 'gateway' ? {} : { command: runtime.command ?? localCommand }),
      })
      setProvider(result.provider)
      setProviderMode('local')
      flash(`已启用：${runtime.label}`)
    } catch (cause) {
      flash(cause instanceof ApiError ? cause.message : '启用失败')
    } finally {
      setProfileBusy(null)
    }
  }

  function fillLocalRuntimeForm(id: LocalRuntimeId) {
    const runtime = localRuntimes.find(row => row.id === id)
    if (!runtime) return
    if (runtime.kind === 'gateway') {
      setLocalBaseUrl(runtime.baseUrl ?? 'http://127.0.0.1:3425/v1')
      setLocalModel(runtime.defaultModel ?? runtime.models[0]?.id ?? '')
      setLocalCommand('')
      setLocalArgs('')
      return
    }
    setLocalModel('')
    setLocalArgs('')
    setLocalCommand(runtime.id === 'custom' ? '' : runtime.command ?? '')
  }

  async function refreshLocalRuntimes() {
    setDetectingLocal(true)
    try {
      const result = await api.localRuntimes()
      setLocalRuntimes(result.runtimes)
      const current = result.runtimes.find(runtime => runtime.id === localRuntimeId)
      if (current?.kind === 'gateway' && !localBaseUrl) {
        setLocalBaseUrl(current.baseUrl ?? 'http://127.0.0.1:3425/v1')
      }
      flash(`已检测 ${result.runtimes.filter(runtime => runtime.direct).length} 个可直连运行时`)
    } catch (cause) {
      flash(cause instanceof ApiError ? cause.message : '检测失败')
    } finally {
      setDetectingLocal(false)
    }
  }

  async function saveLocalProvider() {
    const runtime = localRuntimes.find(row => row.id === localRuntimeId)
    if (!runtime?.direct) {
      setLocalResult('这个运行时不能直连成稿，请选择 Magpie、Codex、Claude 或自定义 CLI')
      return
    }
    try {
      const result = await api.saveProvider({
        mode: 'local',
        runtime: localRuntimeId,
        baseUrl: runtime.kind === 'gateway' ? localBaseUrl : '',
        model: localModel,
        ...(localApiKey.trim() ? { apiKey: localApiKey.trim() } : {}),
        ...(runtime.kind === 'gateway' ? {} : { command: localCommand, args: parseArgs(localArgs) }),
      })
      setProvider(result.provider)
      setProviderMode('local')
      setLocalResult(`已启用：${result.provider.detail ?? runtime.label}`)
      flash('本机模型已启用')
    } catch (cause) {
      setLocalResult(cause instanceof ApiError ? cause.message : '保存失败')
    }
  }

  async function testLocalProvider() {
    const runtime = localRuntimes.find(row => row.id === localRuntimeId)
    if (!runtime) return
    setTestingLocal(true)
    setLocalResult('正在检查本机能力…')
    try {
      const result = await api.testProvider({
        mode: 'local',
        runtime: localRuntimeId,
        baseUrl: runtime.kind === 'gateway' ? localBaseUrl : '',
        model: localModel,
        ...(localApiKey.trim() ? { apiKey: localApiKey.trim() } : {}),
        ...(runtime.kind === 'gateway' ? {} : { command: localCommand, args: parseArgs(localArgs) }),
      })
      setLocalResult(`${result.ok ? '可用' : '不可用'} · ${result.latencyMs}ms · ${result.detail}`)
    } catch (cause) {
      setLocalResult(cause instanceof ApiError ? cause.message : '检查失败')
    } finally {
      setTestingLocal(false)
    }
  }

  async function backupNow() {
    setBackupBusy(true)
    try {
      const result = await api.backup()
      setBackups(rows => [result.backup, ...rows])
      flash(`已备份到 ${result.backup.path}`)
    } catch (cause) {
      flash(cause instanceof ApiError ? cause.message : '备份失败')
    } finally {
      setBackupBusy(false)
    }
  }

  async function restoreBackup(name: string) {
    if (!window.confirm('恢复备份会覆盖当前本机数据，确定继续？')) return
    try {
      await api.restoreBackup(name)
      window.location.reload()
    } catch (cause) {
      flash(cause instanceof ApiError ? cause.message : '恢复失败')
    }
  }

  async function checkUpdates() {
    const bridge = (window as unknown as {
      iw?: {
        checkUpdates?: () => Promise<{ status: string; available: boolean; version: string; message: string }>
        installUpdate?: () => Promise<{ ok: boolean; message: string }>
      }
    }).iw
    if (!bridge?.checkUpdates) {
      setUpdateStatus('浏览器预览不检查更新；桌面安装包才支持。')
      return
    }
    setCheckingUpdate(true)
    try {
      const result = await bridge.checkUpdates()
      setUpdateStatus(result.message)
      setUpdateAvailable(result.available)
    } catch (cause) {
      setUpdateStatus(cause instanceof Error ? cause.message : '检查更新失败')
    } finally {
      setCheckingUpdate(false)
    }
  }

  async function installUpdate() {
    const bridge = (window as unknown as { iw?: { installUpdate?: () => Promise<{ ok: boolean; message: string }> } }).iw
    if (!bridge?.installUpdate) return
    const result = await bridge.installUpdate()
    setUpdateStatus(result.message)
  }

  function downloadData() {
    if (!snapshot) return
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `inspiration-writer-${new Date().toISOString().slice(0, 10)}.json`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  const selectedLocal = localRuntimes.find(runtime => runtime.id === localRuntimeId)
  const localActive = (id: LocalRuntimeId) => provider?.mode === 'local' && provider.runtime === id
  const localRoutes = localRuntimes.map(runtime => {
      const active = localActive(runtime.id)
      const status = !runtime.installed
        ? '未安装'
        : runtime.id === 'custom'
          ? active ? '已启用' : '可配置'
        : runtime.needsKey
          ? '需 Key'
        : runtime.id === 'multica'
          ? '不可直连'
          : runtime.available
            ? active ? '已启用' : '可用'
            : '未启动'
      return {
        id: `local:${runtime.id}`,
        name: runtime.label,
        detail: runtime.kind === 'gateway'
          ? runtime.baseUrl ?? '本机网关'
          : runtime.command ?? '自定义命令',
        kind: runtime.kind === 'gateway' ? '网关' : runtime.kind === 'agent' ? 'Agent' : 'CLI',
        path: runtime.kind === 'gateway'
          ? `${runtime.models.length} 个模型`
          : runtime.command ?? 'stdin → stdout',
        status,
        active,
        direct: runtime.direct,
        actionLabel: runtime.direct ? '填入上方' : '不可直连',
        action: runtime.direct ? () => {
          setProviderMode('local')
          selectLocalRuntime(runtime.id)
        } : undefined,
      }
    })
  const activeLocalRuntime = provider?.mode === 'local'
    ? localRuntimes.find(runtime => runtime.id === provider.runtime)
    : undefined
  const currentProviderLabel = !provider?.configured
    ? '未配置'
    : provider.mode === 'local'
      ? activeLocalRuntime?.label ?? provider.detail ?? '本机 CLI'
      : provider.model || 'BYOK API'
  const runtimeStatus = (runtime: LocalRuntimeInfo): string => {
    if (runtime.needsKey) return '需 Key'
    if (!runtime.installed) return '未安装'
    if (!runtime.available) return '未启动'
    return '可用'
  }
  const runtimeRouteAvailable = (runtime: LocalRuntimeInfo): boolean => {
    if (runtime.id === 'custom') {
      return Boolean(provider?.mode === 'local' && provider.runtime === 'custom' && provider.configured)
    }
    return Boolean(runtime.available || (provider?.mode === 'local' && provider.runtime === runtime.id && provider.configured))
  }
  const purposeRouteOptions: { id: ModelRouteId; name: string; status: string; available: boolean }[] = [
    { id: 'current', name: '当前默认连接', status: currentProviderLabel, available: true },
    ...localRuntimes
      .filter(runtime => runtime.id !== 'multica')
      .map(runtime => ({
        id: runtimeRouteId(runtime.id),
        name: MODEL_ROUTE_LABELS[runtime.id as ModelRouteId] ?? runtime.label,
        status: runtimeStatus(runtime),
        available: runtimeRouteAvailable(runtime),
      })),
    ...profiles.map(profile => ({
      id: profileRouteId(profile.id),
      name: `API · ${profile.name}`,
      status: `${profile.model}${profile.configured ? '' : ' · 缺 Key'}`,
      available: profile.configured,
    })),
  ]
  const purposeRoute = (purpose: ModelPurpose): ModelRouteId => {
    const saved = settings.modelRoutes?.[purpose]
    if (saved && purposeRouteOptions.some(option => option.id === saved)) return saved
    // 兼容旧数据：裸运行时 id 转成 runtime: 前缀
    if (saved && !saved.startsWith('runtime:') && !saved.startsWith('profile:')) {
      const migrated = runtimeRouteId(saved)
      if (purposeRouteOptions.some(option => option.id === migrated)) return migrated
    }
    return 'current'
  }
  const routeUsage = purposeRouteOptions.map(option => ({
    ...option,
    usedBy: MODEL_PURPOSES.filter(({ id }) => purposeRoute(id) === option.id).map(({ label }) => label),
  }))
  const writeRouteOption = purposeRouteOptions.find(option => option.id === purposeRoute('write')) ?? purposeRouteOptions[0]

  return (
    <div className="page-inner">
      <div className="page-head">
        <div>
          <div className="eyebrow">系统 · 设置</div>
          <h1>设置</h1>
          <p className="lead">模型连接、写作 Skill、账号与数据都在这一处。所有数据留在这台电脑，账号也只在本机生效。</p>
        </div>
        <div className="page-head-actions">
          <span className="badge badge--line badge--mono">本机存储 · 不上云</span>
        </div>
      </div>

      <div className="set">
        <nav className="set-nav" aria-label="设置分区">
          {([
            ['providers', '模型连接', '01'],
            ['skills', '写作 Skill', '02'],
            ['account', '账号与安全', '03'],
            ['look', '外观', '04'],
            ['data', '数据', '05'],
          ] as const).map(([key, label, no]) => (
            <button type="button" key={key} aria-current={section === key} onClick={() => setSection(key)}>
              {label}<span className="mono">{no}</span>
            </button>
          ))}
        </nav>

        <div>
          {section === 'skills' ? (
            <section className="set-sec is-on">
              <div className="card set-card">
                <div className="set-hd">
                  <h2>内置写作 Skill</h2>
                  <span className="badge badge--line badge--mono">{settings.writingSkills?.length ?? BUILTIN_WRITING_SKILLS.filter(skill => skill.enabledByDefault).length} 个启用</span>
                  <span className="right hint">指令直接进提示词，不是展示标签</span>
                </div>
                <div className="set-bd">
                  <p className="hint" style={{ lineHeight: 1.7, marginBottom: 9 }}>
                    每个 Skill 都是一组可执行的写作约束，会同时进入「策划」和「成稿」两遍提示词。写稿台里可以按体裁临时开关，这里改的是全局默认值。
                  </p>
                  <div className="skill-grid">
                    {Object.entries(WRITING_SKILL_CATEGORY_LABEL).map(([category, label]) => {
                      const group = BUILTIN_WRITING_SKILLS.filter(skill => skill.category === category)
                      return (
                        <div className="skill-group" key={category}>
                          <div className="skill-group-hd">
                            <b>{label}</b>
                            <span className="mono">{group.length}</span>
                          </div>
                          {group.map(skill => {
                            const active = (settings.writingSkills ?? BUILTIN_WRITING_SKILLS.filter(row => row.enabledByDefault).map(row => row.id)).includes(skill.id)
                            return (
                              <div className="skill-row" key={skill.id}>
                                <div className="skill-main">
                                  <b>{skill.name}</b>
                                  <p>{skill.description}</p>
                                  <span className="mono">{skill.appliesTo.map(value => value === 'script' ? '视频脚本' : '图文').join(' · ')}</span>
                                </div>
                                <label className="switch">
                                  <input
                                    type="checkbox"
                                    checked={active}
                                    onChange={event => void toggleGlobalSkill(skill.id, event.target.checked)}
                                    aria-label={`${active ? '关闭' : '启用'}${skill.name}`}
                                  />
                                  <span />
                                </label>
                              </div>
                            )
                          })}
                        </div>
                      )
                    })}
                  </div>
                </div>
              </div>
            </section>
          ) : null}

          {section === 'account' ? (
            <section className="set-sec is-on">
              <div className="card set-card">
                <div className="set-hd"><h2>本机账号</h2><span className="badge badge--ok"><i className="bd" />已登录</span><span className="right hint">数据留在这台电脑</span></div>
                <div className="set-bd">
                  <div className="row-between">
                    <div className="row" style={{ gap: 10, alignItems: 'center' }}>
                      <span style={{ width: 38, height: 38, borderRadius: '50%', background: 'var(--ink)', color: 'var(--panel)', display: 'grid', placeItems: 'center', fontSize: 13, fontWeight: 600 }}>{snapshot?.user?.email.slice(0, 1).toUpperCase() ?? '我'}</span>
                      <div><b style={{ fontSize: 12 }}>{snapshot?.user?.email ?? '本机账号'}</b><p className="hint" style={{ marginTop: 1 }}>邮箱仅作本机账号标识 · 不上传</p></div>
                    </div>
                    <button className="btn btn-ghost btn-sm right" type="button" onClick={() => setPasswordOpen(true)}>修改密码</button>
                  </div>
                  <div className="rule" style={{ margin: '11px 0 3px' }} />
                  <div className="logout-row">
                    <div className="logout-copy"><b>当前登录</b><p className="hint">退出后需要重新用邮箱密码登录，数据不删</p></div>
                    <div className="logout-actions"><button className="btn btn-secondary btn-sm" type="button" onClick={() => void logout()}>退出登录</button></div>
                  </div>
                </div>
              </div>
              <div className="card set-card">
                <div className="set-hd"><h2>本机设备</h2><span className="badge badge--line badge--mono">{devices.length} 台</span><span className="right hint">登录后自动登记</span></div>
                <div className="set-bd">
                  {devices.length ? (
                    <div className="device-list">
                      {devices.map(device => (
                        <div className="device-row" key={device.id}>
                          <div>
                            <b>{device.name}</b>
                            <span className="mono">{device.id}</span>
                          </div>
                          <span className="hint">{new Date(device.lastSeenAt).toLocaleString('zh-CN')}</span>
                        </div>
                      ))}
                    </div>
                  ) : <p className="hint">还没有登记设备。</p>}
                </div>
              </div>
              <div className="card set-card">
                <div className="set-hd"><h2>登录与安全</h2><span className="hint">邮箱只用于本机账号；内容不上传</span></div>
                <div className="set-bd">
                  <div className="row-between" style={{ padding: '3px 0' }}>
                    <div><b style={{ fontSize: 10.5 }}>登录方式</b><p className="hint" style={{ marginTop: 2 }}>邮箱 + 密码 · 注册邮箱验证码 · scrypt 哈希 · 本机会话</p></div>
                    <button className="btn btn-secondary btn-sm" type="button" onClick={() => setPasswordOpen(true)}>修改密码</button>
                  </div>
                  <div className="row-between" style={{ padding: '3px 0' }}>
                    <div>
                      <b style={{ fontSize: 10.5 }}>注册邮箱验证码</b>
                      <p className="hint" style={{ marginTop: 2 }}>
                        {emailStatus
                          ? `${emailStatus.provider} · ${emailStatus.delivery === 'console' ? '本地开发模式，不真正发信' : '发送到注册邮箱'}`
                          : '读取邮件服务状态…'}
                      </p>
                    </div>
                    <span className={`badge ${emailStatus?.configured ? (emailStatus.delivery === 'console' ? 'badge--warn' : 'badge--ok') : 'badge--risk'}`}>
                      {emailStatus ? (emailStatus.configured ? (emailStatus.delivery === 'console' ? '开发模式' : '已配置') : '未配置') : '读取中'}
                    </span>
                  </div>
                  <div className="rule" style={{ margin: '8px 0' }} />
                  <p className="hint" style={{ lineHeight: 1.65 }}>注册时会向邮箱发送 6 位验证码；登录不会重复发码。忘记密码可在登录页用邮箱验证码重置；重置后其他设备上的登录会退出。</p>
                </div>
              </div>
            </section>
          ) : null}

          {section === 'providers' ? (
            <section className="set-sec is-on">
              <div className="card set-card" id="provider-card">
                <div className="set-hd">
                  <h2>模型连接</h2>
                  <span className={`badge ${provider?.configured ? 'badge--ok' : 'badge--line'}`}><i className="bd" />{provider?.configured ? '已就绪' : '未配置'}</span>
                  <span className="right hint">本机 Agent 自动扫描 · 远程 API 可保存多套</span>
                </div>
                <div className="set-bd">
                  <div className="conn-section">
                    <div className="conn-hd">
                      <b>本机 Agent / CLI</b>
                      <span className="hint">自动扫描，使用你已登录的账号</span>
                      <button className="btn btn-ghost btn-sm right" type="button" onClick={() => void refreshLocalRuntimes()} disabled={detectingLocal}>
                        {detectingLocal ? '检测中…' : '重新扫描'}
                      </button>
                    </div>
                    <div className="conn-grid">
                      {localRuntimes.filter(runtime => runtime.id !== 'custom').map(runtime => {
                        const usage = routeUsage.find(row => row.id === runtimeRouteId(runtime.id))
                        const active = (usage?.usedBy.length ?? 0) > 0
                        const status = !runtime.installed
                          ? '未安装'
                          : runtime.needsKey
                            ? '需 Key'
                            : runtime.id === 'multica'
                              ? '不可直连'
                              : runtime.available
                                ? active ? usage!.usedBy.join(' / ') : '可用'
                                : '未启动'
                        return (
                          <button
                            type="button"
                            className={`conn-card${active ? ' is-active' : ''}${!runtime.direct ? ' is-muted' : ''}`}
                            key={runtime.id}
                            onClick={() => runtime.direct && selectLocalRuntime(runtime.id)}
                            disabled={!runtime.direct}
                          >
                            <div className="conn-card-top">
                              <span className={`conn-dot${runtime.available ? ' is-on' : ''}`} />
                              <b>{runtime.label}</b>
                              <span className={`badge ${active ? 'badge--ok' : runtime.available ? 'badge--line' : 'badge--line'} badge--mono`}>
                                {status}
                              </span>
                            </div>
                            <span className="mono conn-meta">
                              {runtime.kind === 'gateway' ? runtime.baseUrl : runtime.command}
                            </span>
                            {runtime.models.length ? <span className="mono conn-models">{runtime.models.length} 个模型</span> : null}
                            <span className="conn-detail">{runtime.detail}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div className="rule" style={{ margin: '14px 0' }} />

                  <div className="conn-section">
                    <div className="conn-hd">
                      <b>远程 API</b>
                      <span className="hint">OpenAI 兼容，可保存多套</span>
                      <span className="right mono" style={{ fontSize: 9, color: 'var(--ink-4)' }}>{profiles.length} 套</span>
                    </div>
                    {profiles.length ? (
                      <div className="conn-grid">
                        {profiles.map(profile => {
                          const usage = routeUsage.find(row => row.id === profileRouteId(profile.id))
                          const active = (usage?.usedBy.length ?? 0) > 0
                          return (
                            <div
                              className={`conn-card conn-card--row${active ? ' is-active' : ''}`}
                              key={profile.id}
                              role="button"
                              tabIndex={0}
                              onClick={() => void activateProfile(profile.id)}
                              onKeyDown={event => {
                                if (event.key === 'Enter' || event.key === ' ') {
                                  event.preventDefault()
                                  void activateProfile(profile.id)
                                }
                              }}
                            >
                              <span className={`conn-dot${active ? ' is-on' : ''}`} />
                              <div className="conn-card-main">
                                <b>{profile.name}</b>
                                <span className="mono conn-meta">{profile.model} · {profile.baseUrl}</span>
                              </div>
                              <span className={`badge ${active ? 'badge--ok' : 'badge--line'} badge--mono`}>
                                {active ? usage!.usedBy.join(' / ') : profile.configured ? '可用' : '缺 Key'}
                              </span>
                              <div className="conn-card-actions" onClick={event => event.stopPropagation()}>
                                <button
                                  type="button"
                                  className="btn-link"
                                  disabled={!profile.configured || profileBusy === profile.id}
                                  onClick={() => void testProfileConnection(profile.id)}
                                >
                                  {profileBusy === profile.id ? '测试中…' : '测试'}
                                </button>
                                <button
                                  type="button"
                                  className="btn-link conn-delete"
                                  disabled={profiles.length <= 1 || profileBusy !== null}
                                  onClick={() => void removeProfile(profile.id)}
                                >
                                  删除
                                </button>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    ) : (
                      <p className="hint" style={{ padding: '4px 0' }}>还没有远程 API。点下方「添加 API 连接」。</p>
                    )}
                  </div>

                  <div className="rule" style={{ margin: '14px 0' }} />

                  <div className="conn-form">
                    <div className="row-between" style={{ marginBottom: 8 }}>
                      <b style={{ fontSize: 11 }}>添加远程 API</b>
                      <span className="hint">Key 只写本机 600 文件，不回显</span>
                    </div>
                    <div className="conn-form-grid">
                      <div className="field">
                        <label htmlFor="provider-name">名称</label>
                        <input className="input input--sm" id="provider-name" value={providerForm.name} onChange={event => setProviderForm({ ...providerForm, name: event.target.value })} placeholder="例如：DeepSeek 主力" maxLength={40} />
                      </div>
                      <div className="field">
                        <label htmlFor="provider-base">Base URL</label>
                        <input className="input input--sm" id="provider-base" value={providerForm.baseUrl} onChange={event => setProviderForm({ ...providerForm, baseUrl: event.target.value })} placeholder="https://api.deepseek.com/v1" />
                      </div>
                      <div className="field">
                        <label htmlFor="provider-model">模型</label>
                        <input className="input input--sm" id="provider-model" value={providerForm.model} onChange={event => setProviderForm({ ...providerForm, model: event.target.value })} placeholder="deepseek-chat" />
                      </div>
                      <div className="field">
                        <label htmlFor="provider-key">API Key</label>
                        <input className="input input--sm" id="provider-key" type="password" value={providerForm.apiKey} onChange={event => setProviderForm({ ...providerForm, apiKey: event.target.value })} placeholder={provider?.apiKeyMasked || 'sk-...'} autoComplete="off" />
                      </div>
                    </div>
                    <div className="row mt-2" style={{ gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                      <span className="hint">快速填入</span>
                      {API_EXAMPLES.map(example => (
                        <button className="chip" type="button" key={example.name} title={example.baseUrl} onClick={() => fillApiExample(example.baseUrl, example.model)}>
                          {example.name}
                        </button>
                      ))}
                    </div>
                    <div className="row mt-2" style={{ gap: 6, flexWrap: 'wrap' }}>
                      <button className="btn btn-secondary btn-sm" type="button" onClick={() => void testProvider()} disabled={testingProvider}>{testingProvider ? '测试中…' : '测试连接'}</button>
                      <button className="btn btn-primary btn-sm" type="button" onClick={() => void saveProvider()}>保存并启用</button>
                      <button className="btn btn-ghost btn-sm" type="button" onClick={() => { setProviderForm({ name: '', baseUrl: '', model: '', apiKey: '' }); setProviderResult(''); setEditingProfileId(null) }}>清空</button>
                    </div>
                    {providerResult ? <p className="hint mt-2">{providerResult}</p> : null}
                  </div>

                  <div className="rule" style={{ margin: '14px 0' }} />

                  <div className="conn-section">
                    <div className="conn-hd">
                      <b>图片模型（BYOK）</b>
                      <span className="hint">OpenAI 兼容 /images/generations</span>
                      <span className="right mono" style={{ fontSize: 9, color: 'var(--ink-4)' }}>
                        {imageProvider?.configured ? '已就绪' : '未配置'}
                      </span>
                    </div>
                    <div className="conn-form-grid">
                      <div className="field">
                        <label htmlFor="image-base">Base URL</label>
                        <input className="input input--sm" id="image-base" value={imageForm.baseUrl} onChange={event => setImageForm({ ...imageForm, baseUrl: event.target.value })} placeholder="https://api.openai.com/v1" />
                      </div>
                      <div className="field">
                        <label htmlFor="image-model">图片模型</label>
                        <input className="input input--sm" id="image-model" value={imageForm.model} onChange={event => setImageForm({ ...imageForm, model: event.target.value })} placeholder="gpt-image-1 / 方舟图片模型" />
                      </div>
                      <div className="field">
                        <label htmlFor="image-key">API Key</label>
                        <input className="input input--sm" id="image-key" type="password" value={imageForm.apiKey} onChange={event => setImageForm({ ...imageForm, apiKey: event.target.value })} placeholder={imageProvider?.apiKeyMasked || 'sk-...'} autoComplete="off" />
                      </div>
                      <div className="field">
                        <label htmlFor="image-size">尺寸（选填）</label>
                        <input className="input input--sm" id="image-size" value={imageForm.size} onChange={event => setImageForm({ ...imageForm, size: event.target.value })} placeholder="1536x1024 / 1024x1536" />
                      </div>
                    </div>
                    <div className="row mt-2" style={{ gap: 6, flexWrap: 'wrap' }}>
                      <button className="btn btn-secondary btn-sm" type="button" onClick={() => void testImageProvider()} disabled={imageBusy}>{imageBusy ? '测试中…' : '测试已保存配置'}</button>
                      <button className="btn btn-primary btn-sm" type="button" onClick={() => void saveImageProvider()} disabled={imageBusy}>保存图片模型</button>
                      <span className="hint">未配置时仍可使用本地 SVG 封面；配置后写稿台可调用 AI 生图。</span>
                    </div>
                    {imageResult ? <p className="hint mt-2">{imageResult}</p> : null}
                  </div>
                </div>
              </div>

              <div className="card set-card">
                <div className="set-hd"><h2>节点绑定</h2><span className="hint">每个生成节点选一路连接</span><span className="right hint">{routeSaving ? '保存中…' : '改动即时保存'}</span></div>
                <div className="set-bd">
                  {MODEL_PURPOSES.map(({ id: purpose, label }) => (
                    <div className="purpose" key={purpose}>
                      <span>{label}</span>
                      <select
                        className="select select--sm"
                        value={purposeRoute(purpose)}
                        onChange={event => void savePurposeRoute(purpose, event.target.value as ModelRouteId)}
                        disabled={routeSaving !== null}
                        aria-label={`${label}使用哪一路模型`}
                        aria-busy={routeSaving === purpose}
                      >
                        {purposeRouteOptions.map(option => (
                          <option key={option.id} value={option.id} disabled={!option.available}>
                            {option.name} · {option.status}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                  <div className="rule" style={{ margin: '10px 0' }} />
                  <div className="row-between" style={{ marginBottom: 5 }}><span className="hint">写稿降级链</span><span className="mono" style={{ fontSize: 8, color: 'var(--ink-4)' }}>失败 2 次自动下跳</span></div>
                  <div className="chain">
                    <span className="cn">{writeRouteOption.name}</span>
                    {writeRouteOption.id !== 'current' ? <><span className="ar">→</span><span className="cn">当前连接</span></> : null}
                    <span className="ar">→</span><span className="cn end">结构草稿</span>
                  </div>
                  <p className="hint mt-2">「构思 / 大纲」用于第 1 遍事实与大纲；「写稿」用于第 2 遍正文。校对与摘要先保存，接入对应节点后生效。</p>
                  <p className="hint mt-2">最后一级「结构草稿」不调模型，只按模板出骨架，并在产出上标「已降级」。标灰的运行时需先在「模型连接」中启用。</p>
                </div>
              </div>
            </section>
          ) : null}

          {section === 'look' ? (
            <section className="set-sec is-on">
              <div className="card set-card">
                <div className="set-hd"><h2>外观</h2><span className="hint">立即生效，存在本机</span></div>
                <div className="set-bd">
                  <div className="theme-opt">
                    <button type="button" aria-pressed={theme === 'light'} onClick={() => setTheme('light')}><span className="sw"><i style={{ background: '#f5f5f7' }} /><i style={{ background: '#ffffff' }} /><i style={{ background: '#1d1d1f' }} /></span><b>浅色</b><small>纸白面板 + 灰画布</small></button>
                    <button type="button" aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')}><span className="sw"><i style={{ background: '#000000' }} /><i style={{ background: '#1d1d1f' }} /><i style={{ background: '#3a3a3c' }} /></span><b>深色</b><small>纯黑画布，逐卡成对</small></button>
                  </div>
                  <div className="rule" style={{ margin: '12px 0 9px' }} />
                  <div className="row-between" style={{ padding: '4px 0' }}>
                    <div><b style={{ fontSize: 10.5 }}>紧凑密度</b><p className="hint" style={{ marginTop: 2 }}>收窄行高与卡片间距。</p></div>
                    <label className="switch"><input type="checkbox" checked={Boolean(settings.compactDensity)} onChange={event => setPreference('compactDensity', event.target.checked)} /><span /></label>
                  </div>
                  <div className="row-between" style={{ padding: '4px 0' }}>
                    <div><b style={{ fontSize: 10.5 }}>减少动效</b><p className="hint" style={{ marginTop: 2 }}>关闭抽屉与 toast 的过渡。</p></div>
                    <label className="switch"><input type="checkbox" checked={Boolean(settings.reduceMotion)} onChange={event => setPreference('reduceMotion', event.target.checked)} /><span /></label>
                  </div>
                </div>
              </div>
            </section>
          ) : null}

          {section === 'data' ? (
            <section className="set-sec is-on">
              <div className="card set-card">
                <div className="set-hd"><h2>数据</h2><span className="badge badge--line badge--mono">SQLite · 本机</span></div>
                <div className="set-bd">
                  <div className="path-row"><label>数据库</label><input className="input input--sm mono" value="~/Library/Application Support/灵感写手/data/app.sqlite" readOnly /></div>
                  <div className="row-between" style={{ padding: '4px 0' }}><span className="hint">条目 / 时间线</span><span className="mono right" style={{ fontSize: 9 }}>{snapshot?.state.items.length ?? 0} · {snapshot?.timeline.length ?? 0}</span></div>
                  <div className="row-between" style={{ padding: '4px 0' }}><span className="hint">上次备份</span><span className="mono right" style={{ fontSize: 9 }}>{backups[0] ? new Date(backups[0].createdAt).toLocaleString('zh-CN') : '尚未备份'}</span></div>
                  <div className="rule" style={{ margin: '9px 0' }} />
                  <p className="hint" style={{ lineHeight: 1.65 }}>数据只写在这台电脑的数据库文件里。备份与导出都在本机完成，不会上传。</p>
                  <div className="row mt-3" style={{ gap: 6, flexWrap: 'wrap' }}><button className="btn btn-secondary btn-sm" type="button" onClick={() => void backupNow()} disabled={backupBusy}>{backupBusy ? '备份中…' : '立即备份'}</button><button className="btn btn-ghost btn-sm" type="button" onClick={downloadData} disabled={!snapshot}>导出全部数据</button></div>
                  {backups[0] ? <p className="hint mono" style={{ fontSize: 8.5, wordBreak: 'break-all' }}>{backups[0].path}</p> : null}
                  {backups.slice(0, 3).map(backup => (
                    <div className="row-between" style={{ padding: '5px 0', borderTop: '1px solid var(--line-soft)' }} key={backup.name}>
                      <span className="mono" style={{ fontSize: 8.5, color: 'var(--ink-4)' }}>{new Date(backup.createdAt).toLocaleString('zh-CN')}</span>
                      <button className="btn-link" type="button" onClick={() => void restoreBackup(backup.name)}>恢复</button>
                    </div>
                  ))}
                </div>
              </div>
              <div className="card set-card danger">
                <div className="set-hd"><h2>危险区</h2><span className="right hint">需要输入确认词</span></div>
                <div className="set-bd">
                  <div className="danger-row"><div className="grow"><b>清空示例数据</b><small>只删除带 sample 标记的条目，自己记的不受影响。</small></div><button className="btn btn-ghost btn-sm" type="button" disabled>清空示例</button></div>
                  <div className="danger-row"><div className="grow"><b>清空当前账号的全部数据</b><small>首发版先不在 UI 提供，避免误操作。</small></div><button className="btn btn-danger btn-sm" type="button" disabled>清空全部</button></div>
                </div>
              </div>
              <div className="card set-card mt-3">
                <div className="set-hd"><h2>关于</h2><span className="right mono" style={{ fontSize: 8.5, color: 'var(--ink-4)' }}>v0.4.0 · 桌面版</span></div>
                <div className="set-bd">
                  <p className="hint" style={{ lineHeight: 1.7 }}>灵感写手 0.4.0 · 桌面工作台，账号与数据都保存在本机。项目许可 FSL-1.1-MIT。竞品只做功能参照，界面与文案均为自研。</p>
                  <div className="row mt-2" style={{ gap: 6, flexWrap: 'wrap' }}><button className="btn btn-secondary btn-sm" type="button" onClick={() => void checkUpdates()} disabled={checkingUpdate}>{checkingUpdate ? '检查中…' : '检查更新'}</button>{updateAvailable ? <button className="btn btn-primary btn-sm" type="button" onClick={() => void installUpdate()}>安装更新</button> : null}{updateStatus ? <span className="hint">{updateStatus}</span> : null}</div>
                </div>
              </div>
            </section>
          ) : null}
        </div>
      </div>

      {passwordOpen ? (
        <>
          <div className="scrim" onClick={() => !passwordBusy && setPasswordOpen(false)} />
          <form className="modal" role="dialog" aria-modal="true" aria-labelledby="password-modal-title" onSubmit={event => void changePassword(event)}>
            <div className="modal-hd">
              <h2 id="password-modal-title">修改本机密码</h2>
              <button className="icon-btn" type="button" onClick={() => setPasswordOpen(false)} aria-label="关闭修改密码" disabled={passwordBusy}><Icon name="x" size={14} /></button>
            </div>
            <div className="modal-bd">
              <p className="hint">修改成功后，这台设备保持登录，其他设备上的会话会自动退出。本机没有邮件找回。</p>
              <div className="field">
                <label htmlFor="current-password">当前密码</label>
                <input className="input" id="current-password" type="password" autoComplete="current-password" value={currentPassword} onChange={event => setCurrentPassword(event.target.value)} required autoFocus />
              </div>
              <div className="field">
                <label htmlFor="new-password">新密码</label>
                <input className="input" id="new-password" type="password" autoComplete="new-password" minLength={8} maxLength={128} value={newPassword} onChange={event => setNewPassword(event.target.value)} placeholder="至少 8 位" required />
              </div>
              <div className="field">
                <label htmlFor="confirm-password">确认新密码</label>
                <input className="input" id="confirm-password" type="password" autoComplete="new-password" minLength={8} maxLength={128} value={confirmNewPassword} onChange={event => setConfirmNewPassword(event.target.value)} required />
              </div>
            </div>
            <div className="modal-ft">
              <button className="btn btn-ghost btn-sm" type="button" onClick={() => setPasswordOpen(false)} disabled={passwordBusy}>取消</button>
              <button className="btn btn-primary btn-sm" type="submit" disabled={passwordBusy || !currentPassword || newPassword.length < 8 || !confirmNewPassword}>
                {passwordBusy ? '更新中…' : '更新密码'}
              </button>
            </div>
          </form>
        </>
      ) : null}

      {toast ? (
        <div className="toast-wrap">
          <div className="toast" role="status"><Icon name="check" size={13} /><span>{toast}</span></div>
        </div>
      ) : null}
    </div>
  )
}
