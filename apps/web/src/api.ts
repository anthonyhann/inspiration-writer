import type { DraftFormat, Op } from '@iw/core'
import type {
  AppSnapshot,
  BackupInfo,
  ByokProfile,
  ByokProfileInput,
  ChannelDraftRecord,
  CollectRunLog,
  CollectRunResponse,
  CollectRunSummary,
  DeviceInfo,
  ExportResult,
  GeneratedImage,
  ImageGenerationInput,
  ImageProviderConfig,
  ImageProviderInput,
  LocalRuntimeInfo,
  PerformanceReport,
  PerformanceSnapshot,
  PerformanceSnapshotInput,
  ProductionState,
  ProviderConfig,
  ProviderInput,
  PublishJob,
  Settings,
  TopicCandidate,
  TopicSourceId,
  TopicTrack,
  User,
} from '@iw/shared'

export class ApiError extends Error {
  status: number
  code: string
  retryAfter?: number

  constructor(status: number, code: string, message: string, retryAfter?: number) {
    super(message)
    this.status = status
    this.code = code
    this.retryAfter = retryAfter
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers)
  if (options.body && !(options.body instanceof FormData) && !headers.has('content-type')) {
    headers.set('content-type', 'application/json')
  }
  const response = await fetch(path, { ...options, headers, credentials: 'include' })
  const text = await response.text()
  const data = text ? JSON.parse(text) : {}
  if (!response.ok) {
    throw new ApiError(response.status, data.error ?? 'REQUEST_FAILED', data.message ?? '请求失败', data.retryAfter)
  }
  return data as T
}

export const api = {
  me: () => request<{ user: User }>('/api/auth/me'),
  emailStatus: () =>
    request<{ email: { provider: string; delivery: 'email' | 'console'; configured: boolean; error?: string } }>(
      '/api/auth/email/status',
    ),
  sendEmailCode: (email: string, purpose: 'register' | 'reset_password', deviceId?: string) =>
    request<{
      challengeId: string
      expiresIn: number
      retryAfter: number
      provider: string
      delivery: 'email' | 'console'
      devCode?: string
    }>('/api/auth/email/send', {
      method: 'POST',
      body: JSON.stringify({ email, purpose, deviceId }),
    }),
  resetPassword: (
    email: string,
    newPassword: string,
    challengeId: string,
    code: string,
    remember: boolean,
    deviceId?: string,
    deviceName?: string,
  ) =>
    request<{ user: User; reset: boolean }>('/api/auth/password/reset', {
      method: 'POST',
      body: JSON.stringify({ email, newPassword, challengeId, code, remember, deviceId, deviceName }),
    }),
  register: (
    email: string,
    password: string,
    remember: boolean,
    deviceId: string | undefined,
    deviceName: string | undefined,
    challengeId: string,
    code: string,
  ) =>
    request<{ user: User }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, remember, deviceId, deviceName, challengeId, code }),
    }),
  login: (email: string, password: string, remember: boolean, deviceId?: string, deviceName?: string) =>
    request<{ user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, remember, deviceId, deviceName }),
    }),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ ok: boolean }>('/api/auth/password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),
  snapshot: () => request<AppSnapshot>('/api/state'),
  ops: (label: string, ops: Op[], actor = 'ui') =>
    request<{
      state: AppSnapshot['state']
      result: { receipts: { target?: string; text: string }[]; errors: string[] }
      entry: AppSnapshot['timeline'][number]
      canUndo: boolean
    }>('/api/ops', {
      method: 'POST',
      body: JSON.stringify({ label, ops, actor }),
    }),
  uploadMedia: (file: File, note: string) => {
    const form = new FormData()
    form.append('file', file)
    form.append('note', note)
    return request<{
      ok: boolean
      itemId?: string
      state: AppSnapshot['state']
      timeline: AppSnapshot['timeline']
      canUndo: boolean
      result: { receipts: { text: string }[]; errors: string[] }
    }>('/api/media', { method: 'POST', body: form })
  },
  undo: () =>
    request<{ ok: boolean; label: string | null; reason?: string; state: AppSnapshot['state']; canUndo: boolean; timeline: AppSnapshot['timeline'] }>(
      '/api/undo',
      { method: 'POST' },
    ),
  produce: (itemId: string, options: {
    format?: DraftFormat
    styleId?: string | null
    imageCount?: number
    shotCount?: number
    withScript?: boolean
    withTitle?: boolean
    brief?: string
    angle?: string
    opening?: string
    durationSeconds?: number
    visualStyle?: string
    aspectRatio?: string
    skillIds?: string[]
  } = {}) =>
    request<{ jobId: string; mock: boolean }>('/api/produce', {
      method: 'POST',
      body: JSON.stringify({ itemId, ...options }),
    }),
  production: (jobId: string) => request<{ job: ProductionState }>(`/api/produce/${jobId}`),
  latestProduction: (itemId: string) => request<{ job: ProductionState | null }>(`/api/items/${itemId}/production`),
  cancelProduction: (jobId: string) =>
    request<{ ok: boolean }>(`/api/produce/${jobId}/cancel`, { method: 'POST' }),
  streamProduction: (
    jobId: string,
    handlers: {
      onJob?: (job: ProductionState) => void
      onToken?: (text: string) => void
      onDone?: (job: ProductionState) => void
      onError?: (message: string) => void
    },
  ) => {
    const source = new EventSource(`/api/produce/${jobId}/stream`)
    const readJob = (event: MessageEvent) => {
      try {
        const job = JSON.parse(event.data) as ProductionState
        handlers.onJob?.(job)
        return job
      } catch {
        return null
      }
    }
    source.addEventListener('snapshot', readJob)
    source.addEventListener('job', readJob)
    source.addEventListener('token', event => {
      try {
        const data = JSON.parse((event as MessageEvent).data) as { text?: string }
        if (data.text) handlers.onToken?.(data.text)
      } catch {
        // Ignore malformed token frames.
      }
    })
    source.addEventListener('done', event => {
      const job = readJob(event as MessageEvent)
      if (job) handlers.onDone?.(job)
      source.close()
    })
    source.onerror = () => {
      handlers.onError?.('成稿连接中断，请重试')
      source.close()
    }
    return () => source.close()
  },
  provider: () => request<{ provider: ProviderConfig }>('/api/providers'),
  localRuntimes: () => request<{ runtimes: LocalRuntimeInfo[] }>('/api/local-runtimes'),
  profiles: () => request<{ profiles: ByokProfile[] }>('/api/profiles'),
  saveProfile: (input: ByokProfileInput) =>
    request<{ profile: ByokProfile; provider: ProviderConfig; profiles: ByokProfile[] }>('/api/profiles', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  activateProfile: (id: string) =>
    request<{ provider: ProviderConfig; profiles: ByokProfile[] }>(`/api/profiles/${encodeURIComponent(id)}/activate`, {
      method: 'POST',
    }),
  deleteProfile: (id: string) =>
    request<{ ok: boolean; profiles: ByokProfile[]; provider: ProviderConfig }>(`/api/profiles/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  testProfile: (id: string) =>
    request<{ ok: boolean; latencyMs: number; detail: string }>(`/api/profiles/${encodeURIComponent(id)}/test`, {
      method: 'POST',
    }),
  saveProvider: (input: ProviderInput) =>
    request<{ provider: ProviderConfig }>('/api/providers', {
      method: 'PUT',
      body: JSON.stringify(input),
    }),
  testProvider: (input: ProviderInput & { name?: string }) =>
    request<{ ok: boolean; latencyMs: number; detail: string }>('/api/providers/test', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  imageProvider: () => request<{ provider: ImageProviderConfig }>('/api/image-provider'),
  saveImageProvider: (input: ImageProviderInput) =>
    request<{ provider: ImageProviderConfig }>('/api/image-provider', {
      method: 'PUT',
      body: JSON.stringify(input),
    }),
  testImageProvider: () =>
    request<{ ok: boolean; latencyMs: number; detail: string }>('/api/image-provider/test', { method: 'POST' }),
  images: (itemId: string) => request<{ images: GeneratedImage[] }>(`/api/images/${itemId}`),
  generateImage: (input: ImageGenerationInput) =>
    request<{ image: GeneratedImage }>('/api/images/generate', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  generateChannels: (itemId: string) =>
    request<{ drafts: ChannelDraftRecord[] }>('/api/channels/generate', {
      method: 'POST',
      body: JSON.stringify({ itemId }),
    }),
  channelDrafts: (itemId: string) => request<{ drafts: ChannelDraftRecord[] }>(`/api/channels/${itemId}`),
  updateChannelDraft: (id: string, patch: { title?: string; body?: string; cta?: string; tags?: string[] }) =>
    request<{ draft: ChannelDraftRecord }>(`/api/channels/draft/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  performance: (itemId: string) =>
    request<{ snapshots: PerformanceSnapshot[]; report: PerformanceReport }>(`/api/performance/${itemId}`),
  savePerformance: (input: PerformanceSnapshotInput) =>
    request<{ snapshot: PerformanceSnapshot; report: PerformanceReport }>('/api/performance', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  deletePerformance: (id: string) =>
    request<{ ok: boolean }>(`/api/performance/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  exportPackage: (itemId: string) =>
    request<ExportResult>('/api/export', {
      method: 'POST',
      body: JSON.stringify({ itemId }),
    }),
  publishJobs: () => request<{ jobs: PublishJob[] }>('/api/publish'),
  createPublishJobs: (itemId: string) =>
    request<{ jobs: PublishJob[] }>('/api/publish/create', {
      method: 'POST',
      body: JSON.stringify({ itemId }),
    }),
  reviewPublish: (id: string, pass: boolean, note?: string) =>
    request<{ job: PublishJob }>(`/api/publish/${id}/review`, {
      method: 'POST',
      body: JSON.stringify({ pass, note }),
    }),
  schedulePublish: (id: string, scheduledAt: string) =>
    request<{ job: PublishJob }>(`/api/publish/${id}/schedule`, {
      method: 'POST',
      body: JSON.stringify({ scheduledAt }),
    }),
  exportPublish: (id: string) =>
    request<{ job: PublishJob; export: ExportResult }>(`/api/publish/${id}/export`, { method: 'POST' }),
  markPublished: (id: string, link: string) =>
    request<{ job: PublishJob }>(`/api/publish/${id}/mark`, {
      method: 'POST',
      body: JSON.stringify({ link }),
    }),
  manualPublish: (id: string) =>
    request<{ job: PublishJob }>(`/api/publish/${id}/manual`, { method: 'POST' }),
  backup: () => request<{ backup: BackupInfo }>('/api/backup', { method: 'POST' }),
  backups: () => request<{ backups: BackupInfo[] }>('/api/backups'),
  restoreBackup: (name: string) =>
    request<{ ok: boolean }>(`/api/backups/${encodeURIComponent(name)}/restore`, { method: 'POST' }),
  settings: () => request<{ settings: Settings }>('/api/settings'),
  updateSettings: (settings: Settings) =>
    request<{ settings: Settings }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    }),
  devices: () => request<{ devices: DeviceInfo[] }>('/api/devices'),
  collectCandidates: () => request<{ candidates: TopicCandidate[] }>('/api/collect/candidates'),
  collectLogs: () => request<{ run: CollectRunSummary | null; logs: CollectRunLog[] }>('/api/collect/logs'),
  collectRun: (input: {
    tracks: TopicTrack[]
    sources: TopicSourceId[]
    limit: number
    recentDays: number
  }) =>
    request<CollectRunResponse & { candidates: TopicCandidate[] }>('/api/collect/run', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  collectImport: (url: string, track: TopicTrack) =>
    request<{
      candidate: TopicCandidate
      duplicate: boolean
      run: CollectRunSummary
      logs: CollectRunLog[]
      candidates: TopicCandidate[]
    }>('/api/collect/import', {
      method: 'POST',
      body: JSON.stringify({ url, track }),
    }),
  collectSend: (ids: string[]) =>
    request<{
      ok: boolean
      itemIds: string[]
      errors: string[]
      candidates: TopicCandidate[]
    }>('/api/collect/send', {
      method: 'POST',
      body: JSON.stringify({ ids }),
    }),
  collectDelete: (ids: string[]) =>
    request<{ ok: boolean; removed: number; candidates: TopicCandidate[] }>('/api/collect/candidates', {
      method: 'DELETE',
      body: JSON.stringify({ ids }),
    }),
}
