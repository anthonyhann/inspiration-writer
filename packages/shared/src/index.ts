import type { DraftFormat, Item, Op, State, TimelineEntry } from '@iw/core'

export type { DraftFormat, Item, Op, State, TimelineEntry }

export interface User {
  id: string
  email: string
  emailMasked: string
  createdAt: string
}

export interface TrialInfo {
  total: number
  used: number
  remaining: number
}

export interface DeviceInfo {
  id: string
  name: string
  lastSeenAt: string
  current?: boolean
}

export interface AppSnapshot {
  state: State
  timeline: TimelineEntry[]
  canUndo: boolean
  user: User | null
}

export interface ProduceResult {
  title: string
  article: string
  engine: string
  degraded: boolean
}

export type ProviderMode = 'api' | 'local'
export type ProviderTransport = 'api' | 'cli'
export type LocalRuntimeId =
  | 'magpie'
  | 'codex'
  | 'claude'
  | 'qwen'
  | 'cursor'
  | 'ollama'
  | 'lmstudio'
  | 'llamacpp'
  | 'multica'
  | 'custom'
export const MODEL_PURPOSES = ['write', 'outline', 'proofread', 'summary'] as const
export type ModelPurpose = typeof MODEL_PURPOSES[number]
/**
 * 节点可绑定的路由目标：
 * - `current`：当前默认连接（向后兼容）
 * - `runtime:<id>`：本机运行时，如 `runtime:codex`、`runtime:magpie`
 * - `profile:<id>`：已保存的远程 API 配档
 */
export const LEGACY_MODEL_ROUTE_IDS = [
  'current',
  'magpie',
  'codex',
  'claude',
  'qwen',
  'cursor',
  'ollama',
  'lmstudio',
  'llamacpp',
  'custom',
] as const
export type ModelRouteId = string
export type ModelRoutes = Partial<Record<ModelPurpose, ModelRouteId>>

export function runtimeRouteId(runtimeId: string): string {
  return `runtime:${runtimeId}`
}

export function profileRouteId(profileId: string): string {
  return `profile:${profileId}`
}

export function parseModelRoute(value: string | undefined): { kind: 'current' | 'runtime' | 'profile'; id: string } | null {
  if (!value) return null
  if (value === 'current') return { kind: 'current', id: 'current' }
  if (value.startsWith('runtime:')) return { kind: 'runtime', id: value.slice('runtime:'.length) }
  if (value.startsWith('profile:')) return { kind: 'profile', id: value.slice('profile:'.length) }
  // 兼容旧数据：裸运行时 id 视为 runtime
  if (LEGACY_MODEL_ROUTE_IDS.includes(value as (typeof LEGACY_MODEL_ROUTE_IDS)[number]) && value !== 'current') {
    return { kind: 'runtime', id: value }
  }
  return null
}

export interface ByokProfileInput {
  id?: string
  name: string
  baseUrl: string
  model: string
  apiKey?: string
}

export interface ByokProfile {
  id: string
  name: string
  baseUrl: string
  model: string
  apiKeyMasked: string
  configured: boolean
  isDefault: boolean
}

export interface ProviderConfig {
  mode: ProviderMode
  transport: ProviderTransport
  provider: 'openai-compatible' | 'mock' | 'magpie' | 'cli'
  baseUrl: string
  model: string
  apiKeyMasked: string
  configured: boolean
  runtime?: LocalRuntimeId
  command?: string
  args?: string[]
  detail?: string
  profileId?: string
}

export interface ProviderInput {
  mode?: ProviderMode
  baseUrl: string
  model: string
  apiKey?: string
  runtime?: LocalRuntimeId
  command?: string
  args?: string[]
  profileId?: string
}

export interface ImageProviderConfig {
  baseUrl: string
  model: string
  apiKeyMasked: string
  configured: boolean
  size?: string
  detail: string
}

export interface ImageProviderInput {
  baseUrl: string
  model: string
  apiKey?: string
  size?: string
}

export interface ImageGenerationInput {
  itemId: string
  productionId?: string
  kind: 'cover' | 'image'
  index?: number
  prompt: string
  caption?: string
  aspectRatio?: string
  size?: string
}

export interface GeneratedImage {
  id: string
  itemId: string
  productionId?: string
  kind: 'cover' | 'image'
  index?: number
  prompt: string
  caption?: string
  url: string
  model: string
  createdAt: string
}

export interface LocalModelOption {
  id: string
  label: string
}

export interface LocalRuntimeInfo {
  id: LocalRuntimeId
  label: string
  kind: 'gateway' | 'cli' | 'agent' | 'custom'
  installed: boolean
  available: boolean
  direct: boolean
  command?: string
  baseUrl?: string
  version?: string
  detail: string
  models: LocalModelOption[]
  defaultModel?: string
  needsKey?: boolean
}

export type WritingSkillCategory = 'structure' | 'hook' | 'style' | 'visual' | 'review'

export interface WritingSkill {
  id: string
  name: string
  category: WritingSkillCategory
  description: string
  appliesTo: DraftFormat[]
  /** 追加到文风遍 system prompt 的写作指令。 */
  instructions: string
  /** 大纲/事实遍阶段的额外约束。 */
  planInstructions?: string
  builtin: boolean
  enabledByDefault?: boolean
}

export interface ContentStrategy {
  audience: string
  readerState: string
  audienceEvidence?: string[]
  alternativeExplanations?: string[]
  validationQuestion?: string
  corePromise: string
  coreInsight: string
  tension: string
  evidencePlan: string[]
  counterpoint: string
  emotionalArc: string[]
  interactionHook?: string
}

export type ContentClaimType = 'given' | 'inferred' | 'hypothesis' | 'external'
export type ContentClaimConfidence = 'high' | 'medium' | 'low'

export interface ContentClaim {
  id: string
  text: string
  type: ContentClaimType
  sourceId?: string
  sourceLabel?: string
  verified: boolean
  confidence: ContentClaimConfidence
}

export type BlueprintSectionRole = 'hook' | 'tension' | 'turn' | 'proof' | 'payoff' | 'action'

export interface BlueprintSection {
  id: string
  role: BlueprintSectionRole
  heading: string
  claimIds: string[]
  newInformation: string
  targetChars?: number
  targetSeconds?: number
  visualAnchor?: string
}

export interface ContentCandidate {
  text: string
  mechanism: string
}

export type TitleCandidate = ContentCandidate
export type HookCandidate = ContentCandidate
export type CtaCandidate = ContentCandidate

export interface ContentBlueprint {
  version: 1
  strategy: ContentStrategy
  claims: ContentClaim[]
  sections: BlueprintSection[]
  titles: TitleCandidate[]
  hooks: HookCandidate[]
  ctas: CtaCandidate[]
  evidenceGaps: string[]
}

export type ContentQualityDimension =
  | 'hook'
  | 'insight'
  | 'specificity'
  | 'structure'
  | 'density'
  | 'credibility'
  | 'emotion'
  | 'rhythm'
  | 'platformFit'
  | 'cta'

export interface ContentQualityIssue {
  level: 'block' | 'warn' | 'note'
  code: string
  message: string
}

export interface ContentDensityReport {
  score: number
  newInfoRatio: number
  repeatedIdeaRatio: number
  averageSentenceLength: number
  longSentenceRatio: number
  charsPerSecond?: number
  sentencesPerMinute?: number
  notes: string[]
}

export interface ContentQualityReport {
  score: number
  passed: boolean
  dimensions: Record<ContentQualityDimension, number>
  issues: ContentQualityIssue[]
  charCount: number
  density?: ContentDensityReport
}

export interface ProductionMetrics {
  startedAt: string
  finishedAt?: string
  totalMs?: number
  stages: {
    factMs?: number
    styleMs?: number
    panelMs?: number
    repairMs?: number
    recheckMs?: number
  }
  panelAttempts: number
  panelFailed: boolean
  panelError?: string
  repairApplied: number
  repairRejected: number
  repairRounds?: number
}

export interface ReviewJudgeResult {
  id: 'retention' | 'spoken' | 'freshness' | 'structure' | 'evidence'
  label: string
  score: number
  verdict: 'pass' | 'warn' | 'fail'
  issues: string[]
  quotes?: string[]
  rewriteBrief: string[]
}

export interface ReviewPanelReport {
  passed: boolean
  score: number
  judges: ReviewJudgeResult[]
  blocking: string[]
}

export interface ContentPatch {
  target: string
  replacement: string
  reason?: string
}

export interface RejectedContentPatch {
  patch: ContentPatch
  reason: string
}

export interface ProductionState {
  id: string
  itemId: string
  status: 'running' | 'done' | 'failed'
  stage: 'queued' | 'fact' | 'style' | 'review' | 'done' | 'failed'
  progress: number
  engine: string
  degraded: boolean
  facts?: { claim: string; detail?: string }[]
  outline?: string[]
  plan?: ProductionPlan
  brief?: string
  article?: string
  error?: string
  startedAt: string
  finishedAt?: string
}

export interface ProductionImagePlan {
  anchor?: string
  caption: string
  prompt: string
}

export interface ProductionShotPlan {
  no: number
  shot?: string
  visual: string
  voice: string
  seconds: number
  prompt?: string
}

export interface ProductionPlan {
  title: string
  titleOptions?: string[]
  coverText: string
  angle?: string
  opening?: string
  durationSeconds?: number
  visualStyle?: string
  aspectRatio?: string
  imageCount?: number
  shotCount?: number
  facts: { claim: string; detail?: string }[]
  outline: string[]
  strategy?: ContentStrategy
  blueprint?: ContentBlueprint
  quality?: ContentQualityReport
  originalArticle?: string
  originalQuality?: ContentQualityReport
  metrics?: ProductionMetrics
  reviewPanel?: ReviewPanelReport
  repair?: {
    applied: number
    patches: ContentPatch[]
    rejected: RejectedContentPatch[]
    rounds?: number
  }
  characters?: string
  images: ProductionImagePlan[]
  shots: ProductionShotPlan[]
}

export interface ChannelCheckIssue {
  level: 'ok' | 'warn' | 'block'
  code: string
  message: string
}

export interface ChannelDraftRecord {
  id: string
  itemId: string
  channel: string
  label: string
  title: string
  body: string
  cta: string
  tags: string[]
  status: 'draft' | 'checked' | 'blocked'
  checkResult: ChannelCheckIssue[]
  engine: string
  degraded: boolean
  updatedAt: string
}

export interface PerformanceSnapshotInput {
  itemId: string
  productionId?: string
  channel: string
  label?: string
  url?: string
  views?: number
  likes?: number
  saves?: number
  comments?: number
  shares?: number
  follows?: number
  capturedAt?: string
}

export interface PerformanceSnapshot {
  id: string
  itemId: string
  productionId?: string
  channel: string
  label: string
  url?: string
  views: number
  likes: number
  saves: number
  comments: number
  shares: number
  follows: number
  capturedAt: string
  createdAt: string
}

export interface PerformanceChannelSummary {
  channel: string
  label: string
  views: number
  likes: number
  saves: number
  comments: number
  shares: number
  follows: number
  engagementRate: number
  saveRate: number
  followRate: number
  latestAt: string
}

export interface PerformanceReport {
  itemId: string
  channels: PerformanceChannelSummary[]
  totals: Omit<PerformanceChannelSummary, 'channel' | 'label' | 'latestAt'>
  snapshotCount: number
  note: string
}

export interface ExportResult {
  path: string
  files: string[]
  channels: string[]
}

export type PublishStatus = 'pending_review' | 'approved' | 'published' | 'failed' | 'manual'

export interface PublishJob {
  id: string
  itemId: string
  draftId: string
  channel: string
  label: string
  title: string
  status: PublishStatus
  scheduledAt?: string
  approvedAt?: string
  publishedAt?: string
  link?: string
  error?: string
  exportPath?: string
  checkResult: ChannelCheckIssue[]
  createdAt: string
  updatedAt: string
}

export interface BackupInfo {
  name: string
  path: string
  createdAt: string
  files: string[]
}

export interface StylePreset {
  id: string
  name: string
  category: string
  description: string
  tone: string
  instructions: string
}

export const STYLE_PRESETS: StylePreset[] = [
  {
    id: 'ai-tech',
    name: 'AI 科技博主',
    category: '科技数码',
    description: '把复杂技术讲成能听懂的比喻，再说明它跟读者有什么关系。',
    tone: '克制、解释型',
    instructions: '先给判断，再用具体场景解释；少术语，不用宏大叙事；每段不超过 4 行。',
  },
  {
    id: 'travel',
    name: '旅行博主',
    category: '旅行探店',
    description: '用感官细节把人带到现场，再给真正有用的建议。',
    tone: '慢、感官、具体',
    instructions: '从一个具体时刻开场，写声音、光线、动作；少用攻略体，不列空泛清单。',
  },
  {
    id: 'opinion',
    name: '观点博主',
    category: '观点认知',
    description: '先给判断，再给三条理由，不替读者做决定。',
    tone: '短句、判断明确',
    instructions: '开头直接给判断；每条理由配一个事实或场景；不用“首先/其次”套话。',
  },
  {
    id: 'tutorial',
    name: '干货教程博主',
    category: '干货教程',
    description: '步骤拆到能照着做，写清前置条件和失败点。',
    tone: '指令式、可执行',
    instructions: '按步骤写；每步写清前置条件、操作和失败点；不要只给结论。',
  },
]

export function findStylePreset(id: string | null | undefined): StylePreset {
  return STYLE_PRESETS.find(style => style.id === id) ?? STYLE_PRESETS[0]
}

export interface ApiErrorBody {
  error: string
  message: string
}

export interface Settings {
  theme?: 'light' | 'dark'
  exportDir?: string
  defaultPlatform?: string
  modelRoutes?: ModelRoutes
  compactDensity?: boolean
  reduceMotion?: boolean
  publishConfirm?: boolean
  /** 首次引导是否已关闭；存在本机设置里，不随端口变化丢失。 */
  onboarded?: boolean
  /** 写稿台启用的内置 Skill id；未设置时使用默认集合。 */
  writingSkills?: string[]
  /** 自定义本机 CLI 模板：名称 + 命令 + 参数。 */
  customCliPresets?: { id: string; name: string; command: string; args: string[] }[]
}

export * from './skills.ts'
export * from './content-quality.ts'
export * from './content-patches.ts'
export * from './content-blueprint.ts'

export const TOPIC_TRACKS = [
  'AI 编程',
  'AI 应用',
  '独立开发',
  '副业',
  '效率工具',
  '自媒体',
  '职场',
  '产品',
  '设计',
  '数码',
  '商业',
  '财经',
  '教育',
  '健康',
  '生活方式',
  '旅行',
  '美食',
  '母婴',
] as const
export type TopicTrack = typeof TOPIC_TRACKS[number]

export const TOPIC_KINDS = ['article', 'longform', 'video', 'short'] as const
export type TopicKind = typeof TOPIC_KINDS[number]

export const TOPIC_SOURCES = [
  { id: 'hacker-news', label: 'Hacker News', type: '公开 API', detail: '最新故事、票数与评论数' },
  { id: 'product-hunt', label: 'Product Hunt', type: '公开 RSS', detail: '最新产品发布，无互动数' },
  { id: 'devto', label: 'Dev.to', type: '公开 API', detail: '标签文章、反应数与评论数' },
  { id: 'manual', label: '手动导入', type: '网页元数据', detail: '只抓标题、摘要与公开封面' },
] as const
export type TopicSourceId = typeof TOPIC_SOURCES[number]['id']

export type TopicSignal = 1 | 2 | 3

export interface TopicCandidate {
  id: string
  title: string
  summary: string
  url: string
  sourceId: TopicSourceId
  sourceLabel: string
  track: TopicTrack
  kind: TopicKind
  author?: string
  publishedAt?: string
  collectedAt: string
  signal: TopicSignal
  signalDetail: string
  coverUrl?: string
  importedItemId?: string
}

export type TopicCandidateDraft = Omit<TopicCandidate, 'id' | 'collectedAt' | 'importedItemId'>

export interface CollectSourceResult {
  sourceId: TopicSourceId
  label: string
  status: 'ok' | 'warn' | 'skip'
  count: number
  detail: string
}

export interface CollectRunLog {
  id: string
  runId: string
  at: string
  level: 'ok' | 'warn' | 'skip' | 'info'
  source: string
  title: string
  detail: string
  amount?: string
}

export interface CollectRunSummary {
  id: string
  startedAt: string
  finishedAt: string
  status: 'done' | 'partial' | 'failed'
  added: number
  duplicates: number
  failed: number
  sources: CollectSourceResult[]
}

export interface CollectRunResponse {
  run: CollectRunSummary
  logs: CollectRunLog[]
}

export function normalizeTopicTitle(title: string): string {
  return title
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\u3000]+/g, '')
    .replace(/[\p{P}\p{S}]+/gu, '')
}

export interface ChannelDraftInput {
  channel: string
  title: string
  body: string
  cta?: string
  tags?: string[]
}
