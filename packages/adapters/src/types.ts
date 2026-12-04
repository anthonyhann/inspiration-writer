import type { ContentBlueprint, ContentPatch, ContentStrategy, ReviewPanelReport } from '@iw/shared'

export interface ApiLlmConfig {
  transport?: 'api'
  baseUrl: string
  apiKey: string
  model: string
}

export type CliRuntime = 'codex' | 'claude' | 'qwen' | 'cursor' | 'custom'

export interface CliLlmConfig {
  transport: 'cli'
  runtime: CliRuntime
  command: string
  args?: string[]
  model?: string
  timeoutMs?: number
}

export type LlmConfig = ApiLlmConfig | CliLlmConfig

export interface Fact {
  claim: string
  detail?: string
}

export interface FactPass {
  title: string
  titleOptions?: string[]
  facts: Fact[]
  outline: string[]
  coverText: string
  strategy?: ContentStrategy
  blueprint?: ContentBlueprint
  characters?: string
  images?: PlannedImage[]
  shots?: PlannedShot[]
}

export interface PlannedImage {
  anchor?: string
  caption: string
  prompt: string
}

export interface PlannedShot {
  no: number
  shot?: string
  visual: string
  voice: string
  seconds: number
  prompt?: string
}

export interface FactInput {
  title: string
  body: string
  platform?: string
  imageCount?: number
  shotCount?: number
  brief?: string
  angle?: string
  durationSeconds?: number
  visualStyle?: string
  aspectRatio?: string
  /** 写作 Skill 在策划阶段的额外约束。 */
  skillPlanInstructions?: string
}

export interface StyleInput {
  title: string
  body: string
  factPass: FactPass
  platform?: string
  format: 'script' | 'article'
  style: { name: string; tone: string; instructions: string }
  brief?: string
  angle?: string
  opening?: string
  durationSeconds?: number
  visualStyle?: string
  aspectRatio?: string
  strategy?: ContentStrategy
  /** 写作 Skill 在成稿阶段的额外约束。 */
  skillInstructions?: string
}

export interface ReviewInput {
  title: string
  draft: string
  format: 'script' | 'article'
  platform?: string
  opening?: string
  durationSeconds?: number
  strategy?: ContentStrategy
  blueprint?: ContentBlueprint
  issues?: string[]
}

export interface PanelReviewInput {
  title: string
  draft: string
  format: 'script' | 'article'
  platform?: string
  opening?: string
  durationSeconds?: number
  strategy?: ContentStrategy
  blueprint?: ContentBlueprint
  facts?: Fact[]
  outline?: string[]
}

export interface RepairInput {
  title: string
  draft: string
  format: 'script' | 'article'
  platform?: string
  durationSeconds?: number
  strategy?: ContentStrategy
  blueprint?: ContentBlueprint
  issues: string[]
  quotes?: string[]
}

export interface ChannelRules {
  titleMax: number
  allowLinks: boolean
  tagsMax: number
  tone: string
  language: string
  hooks: string[]
  ctaRules: string[]
  formatRules: string[]
}

export interface ChannelInput {
  masterTitle: string
  masterBody: string
  channel: string
  rules: ChannelRules
  blueprint?: ContentBlueprint
}

export interface ChannelDraft {
  title: string
  body: string
  cta: string
  tags: string[]
}

export interface HealthResult {
  ok: boolean
  latencyMs: number
  detail: string
}

export interface LlmAdapter {
  route: string
  factPass(input: FactInput, signal?: AbortSignal): Promise<FactPass>
  stylePass(input: StyleInput, onToken: (text: string) => void, signal?: AbortSignal): Promise<string>
  panelReviewPass(input: PanelReviewInput, signal?: AbortSignal): Promise<ReviewPanelReport>
  repairPass(input: RepairInput, signal?: AbortSignal): Promise<ContentPatch[]>
  reviewPass(input: ReviewInput, signal?: AbortSignal): Promise<string>
  channelDraft(input: ChannelInput, signal?: AbortSignal): Promise<ChannelDraft>
  healthcheck(signal?: AbortSignal): Promise<HealthResult>
}

export class ModelError extends Error {
  status?: number

  constructor(message: string, status?: number) {
    super(message)
    this.name = 'ModelError'
    this.status = status
  }
}
