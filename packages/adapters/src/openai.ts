import {
  channelSystemPrompt,
  channelUserPrompt,
  factSystemPrompt,
  factUserPrompt,
  panelReviewSystemPrompt,
  panelReviewUserPrompt,
  parseJsonObject,
  repairSystemPrompt,
  repairUserPrompt,
  reviewSystemPrompt,
  reviewUserPrompt,
  styleSystemPrompt,
  styleUserPrompt,
} from './prompts.ts'
import { ModelError, type ApiLlmConfig, type ChannelDraft, type ChannelInput, type Fact, type FactInput, type FactPass, type HealthResult, type LlmAdapter, type PanelReviewInput, type PlannedImage, type PlannedShot, type RepairInput, type ReviewInput, type StyleInput } from './types.ts'
import { buildFallbackBlueprint } from '@iw/shared'
import type {
  BlueprintSection,
  BlueprintSectionRole,
  ContentBlueprint,
  ContentCandidate,
  ContentClaim,
  ContentClaimConfidence,
  ContentClaimType,
  ContentPatch,
  ContentStrategy,
  ReviewJudgeResult,
  ReviewPanelReport,
} from '@iw/shared'

type FetchLike = typeof fetch

export function normalizeOpenAiBaseUrl(baseUrl: string): string {
  const trimmed = baseUrl.trim()
  if (!trimmed) return ''
  try {
    const url = new URL(trimmed)
    let path = url.pathname.replace(/\/+$/, '')
    if (path.endsWith('/chat/completions')) {
      path = path.slice(0, -'/chat/completions'.length)
    }
    if (url.hostname === 'ark.cn-beijing.volces.com') {
      if (path === '/api/plan') path = '/api/plan/v3'
      else if (path === '/api/coding') path = '/api/coding/v3'
      else if (!path || path === '/api') path = '/api/v3'
    } else if (
      (url.hostname === 'api.deepseek.com' || url.hostname === 'api.openai.com')
      && (!path || path === '/')
    ) {
      path = '/v1'
    }
    url.pathname = path || '/'
    return url.toString().replace(/\/+$/, '')
  } catch {
    return trimmed.replace(/\/+$/, '')
  }
}

async function responseError(response: Response): Promise<string> {
  const text = await response.text().catch(() => '')
  let message = ''
  try {
    const parsed = JSON.parse(text) as {
      error?: { message?: string }
      message?: string
    }
    message = parsed.error?.message ?? parsed.message ?? ''
  } catch {
    message = text.replace(/\s+/g, ' ').trim()
  }
  const detail = message ? `HTTP ${response.status} · ${message.slice(0, 300)}` : `HTTP ${response.status}`
  if (response.status === 401 || response.status === 403) {
    return `${detail} · API Key 无效，或这个 Key 不属于当前端点`
  }
  if (response.status === 404) {
    return `${detail} · 端点不存在，请检查 Base URL 是否包含 /v3 或 /v1`
  }
  return detail
}

function cleanFacts(value: unknown): Fact[] {
  if (!Array.isArray(value)) return []
  return value
    .map(item => {
      if (!item || typeof item !== 'object') return null
      const row = item as Record<string, unknown>
      const claim = typeof row.claim === 'string' ? row.claim.trim() : ''
      if (!claim) return null
      const detail = typeof row.detail === 'string' ? row.detail.trim() : undefined
      return { claim: claim.slice(0, 240), ...(detail ? { detail: detail.slice(0, 400) } : {}) }
    })
    .filter((item): item is Fact => Boolean(item))
    .slice(0, 8)
}

function cleanOutline(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value
    .map(item => (typeof item === 'string' ? item.trim().slice(0, 80) : ''))
    .filter(Boolean)
    .slice(0, 8)
}

function cleanTitles(value: unknown, fallback: string): string[] {
  const values = Array.isArray(value)
    ? value
        .map(item => (typeof item === 'string' ? item.trim().slice(0, 60) : ''))
        .filter(Boolean)
    : []
  const unique = values.filter((item, index) => values.indexOf(item) === index).slice(0, 5)
  return unique.length ? unique : [fallback]
}

function cleanImages(value: unknown, max = 3): PlannedImage[] {
  if (!Array.isArray(value)) return []
  return value
    .map(item => {
      if (!item || typeof item !== 'object') return null
      const row = item as Record<string, unknown>
      const caption = typeof row.caption === 'string' ? row.caption.trim().slice(0, 80) : ''
      const prompt = typeof row.prompt === 'string' ? row.prompt.trim().slice(0, 1200) : ''
      if (!caption && !prompt) return null
      const anchor = typeof row.anchor === 'string' ? row.anchor.trim().slice(0, 80) : undefined
      return { caption: caption || '配图', prompt: prompt || caption, ...(anchor ? { anchor } : {}) }
    })
    .filter((item): item is PlannedImage => Boolean(item))
    .slice(0, max)
}

function cleanShots(value: unknown, max = 6): PlannedShot[] {
  if (!Array.isArray(value)) return []
  return value
    .map((item, index): PlannedShot | null => {
      if (!item || typeof item !== 'object') return null
      const row = item as Record<string, unknown>
      const visual = typeof row.visual === 'string' ? row.visual.trim().slice(0, 200) : ''
      const voice = typeof row.voice === 'string' ? row.voice.trim().slice(0, 200) : ''
      const prompt = typeof row.prompt === 'string' ? row.prompt.trim().slice(0, 1200) : ''
      if (!visual && !voice && !prompt) return null
      const shot = typeof row.shot === 'string' ? row.shot.trim().slice(0, 20) : undefined
      const seconds = typeof row.seconds === 'number' && Number.isFinite(row.seconds)
        ? Math.max(1, Math.min(60, Math.round(row.seconds)))
        : 5
      return { no: index + 1, shot: shot || '中景', visual: visual || voice, voice: voice || visual, seconds, ...(prompt ? { prompt } : {}) }
    })
    .filter((item): item is PlannedShot => Boolean(item))
    .slice(0, max)
}

function cleanStrategy(value: unknown): FactPass['strategy'] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const row = value as Record<string, unknown>
  const text = (key: string, max = 240): string =>
    typeof row[key] === 'string' ? row[key].trim().slice(0, max) : ''
  const list = (key: string, max: number, items: number): string[] =>
    Array.isArray(row[key])
      ? row[key]
          .map(item => (typeof item === 'string' ? item.trim().slice(0, max) : ''))
          .filter(Boolean)
          .slice(0, items)
      : []
  const audience = text('audience')
  const readerState = text('readerState', 320)
  const audienceEvidence = list('audienceEvidence', 240, 6)
  const alternativeExplanations = list('alternativeExplanations', 240, 6)
  const validationQuestion = text('validationQuestion', 220)
  const corePromise = text('corePromise', 240)
  const coreInsight = text('coreInsight', 260)
  const tension = text('tension', 260)
  if (!coreInsight || !corePromise) return undefined
  return {
    audience,
    readerState,
    audienceEvidence,
    alternativeExplanations,
    validationQuestion,
    corePromise,
    coreInsight,
    tension,
    evidencePlan: list('evidencePlan', 220, 6),
    counterpoint: text('counterpoint', 260),
    emotionalArc: list('emotionalArc', 80, 6),
    ...(text('interactionHook', 160) ? { interactionHook: text('interactionHook', 160) } : {}),
  }
}

const CLAIM_TYPES: ContentClaimType[] = ['given', 'inferred', 'hypothesis', 'external']
const CLAIM_CONFIDENCE: ContentClaimConfidence[] = ['high', 'medium', 'low']
const SECTION_ROLES: BlueprintSectionRole[] = ['hook', 'tension', 'turn', 'proof', 'payoff', 'action']

function cleanCandidates(value: unknown, max: number): ContentCandidate[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  return value
    .map((item): ContentCandidate | null => {
      if (typeof item === 'string') {
        const text = item.trim()
        return text ? { text: text.slice(0, 120), mechanism: '候选' } : null
      }
      if (!item || typeof item !== 'object') return null
      const row = item as Record<string, unknown>
      const text = typeof row.text === 'string' ? row.text.trim() : ''
      if (!text) return null
      const mechanism = typeof row.mechanism === 'string' ? row.mechanism.trim().slice(0, 40) : ''
      return { text: text.slice(0, 120), mechanism: mechanism || '候选' }
    })
    .filter((item): item is ContentCandidate => Boolean(item))
    .filter(item => {
      if (seen.has(item.text)) return false
      seen.add(item.text)
      return true
    })
    .slice(0, max)
}

function cleanClaims(value: unknown): ContentClaim[] {
  if (!Array.isArray(value)) return []
  return value
    .map((item, index): ContentClaim | null => {
      if (!item || typeof item !== 'object') return null
      const row = item as Record<string, unknown>
      const text = typeof row.text === 'string' ? row.text.trim() : ''
      if (!text) return null
      const type = typeof row.type === 'string' && CLAIM_TYPES.includes(row.type as ContentClaimType)
        ? row.type as ContentClaimType
        : 'inferred'
      const confidence = typeof row.confidence === 'string' && CLAIM_CONFIDENCE.includes(row.confidence as ContentClaimConfidence)
        ? row.confidence as ContentClaimConfidence
        : 'medium'
      const id = typeof row.id === 'string' && row.id.trim() ? row.id.trim().slice(0, 24) : `c${index + 1}`
      const sourceId = typeof row.sourceId === 'string' ? row.sourceId.trim().slice(0, 60) : undefined
      const sourceLabel = typeof row.sourceLabel === 'string' ? row.sourceLabel.trim().slice(0, 80) : undefined
      return {
        id,
        text: text.slice(0, 240),
        type,
        verified: row.verified === true,
        confidence,
        ...(sourceId ? { sourceId } : {}),
        ...(sourceLabel ? { sourceLabel } : {}),
      }
    })
    .filter((item): item is ContentClaim => Boolean(item))
    .filter((item, index, rows) => rows.findIndex(row => row.id === item.id) === index)
    .slice(0, 12)
}

function cleanBlueprintSections(value: unknown, claims: ContentClaim[], outline: string[]): BlueprintSection[] {
  if (!Array.isArray(value) || !claims.length) return []
  const claimIds = new Set(claims.map(claim => claim.id))
  return value
    .map((item, index): BlueprintSection | null => {
      if (!item || typeof item !== 'object') return null
      const row = item as Record<string, unknown>
      const heading = typeof row.heading === 'string' ? row.heading.trim() : ''
      const role = typeof row.role === 'string' && SECTION_ROLES.includes(row.role as BlueprintSectionRole)
        ? row.role as BlueprintSectionRole
        : 'proof'
      const linked = Array.isArray(row.claimIds)
        ? row.claimIds
            .filter((id): id is string => typeof id === 'string' && claimIds.has(id.trim()))
            .map(id => id.trim())
            .slice(0, 4)
        : []
      const fallbackClaim = claims[index % claims.length].id
      const newInformation = typeof row.newInformation === 'string' ? row.newInformation.trim() : ''
      const targetChars = typeof row.targetChars === 'number' && Number.isFinite(row.targetChars)
        ? Math.max(80, Math.min(1200, Math.round(row.targetChars)))
        : undefined
      const targetSeconds = typeof row.targetSeconds === 'number' && Number.isFinite(row.targetSeconds)
        ? Math.max(1, Math.min(600, Math.round(row.targetSeconds)))
        : undefined
      const visualAnchor = typeof row.visualAnchor === 'string' ? row.visualAnchor.trim().slice(0, 120) : undefined
      const id = typeof row.id === 'string' && row.id.trim() ? row.id.trim().slice(0, 24) : `s${index + 1}`
      return {
        id,
        role,
        heading: (heading || outline[index] || `第 ${index + 1} 段`).slice(0, 80),
        claimIds: linked.length ? linked : [fallbackClaim],
        newInformation: (newInformation || claims.find(claim => claim.id === (linked[0] || fallbackClaim))?.text || '本段需要增加新信息').slice(0, 240),
        ...(targetChars ? { targetChars } : {}),
        ...(targetSeconds ? { targetSeconds } : {}),
        ...(visualAnchor ? { visualAnchor } : {}),
      }
    })
    .filter((item): item is BlueprintSection => Boolean(item))
    .slice(0, 8)
}

function cleanBlueprint(
  value: unknown,
  fallback: {
    title: string
    facts: Fact[]
    outline: string[]
    titleOptions: string[]
    strategy?: ContentStrategy
    durationSeconds?: number
  },
): ContentBlueprint | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const row = value as Record<string, unknown>
  const claims = cleanClaims(row.claims)
  const sections = cleanBlueprintSections(row.sections, claims, fallback.outline)
  if (!claims.length || !sections.length) return undefined
  const strategy = cleanStrategy(row.strategy) ?? fallback.strategy ?? {
    audience: '这篇内容真正要帮助的具体读者',
    readerState: '正在寻找一个能验证、能执行的判断',
    corePromise: sections[0].newInformation || fallback.title,
    coreInsight: claims[0].text,
    tension: sections[0].heading,
    evidencePlan: claims.slice(0, 3).map(claim => claim.text),
    counterpoint: '如果证据不足，先缩小承诺，不把推断写成事实。',
    emotionalArc: sections.map(section => section.heading).slice(0, 6),
  }
  const titles = cleanCandidates(row.titles, 5)
  const hooks = cleanCandidates(row.hooks, 3)
  const ctas = cleanCandidates(row.ctas, 2)
  const evidenceGaps = Array.isArray(row.evidenceGaps)
    ? row.evidenceGaps
        .filter((item): item is string => typeof item === 'string' && Boolean(item.trim()))
        .map(item => item.trim().slice(0, 260))
        .slice(0, 8)
    : []
  const fallbackBlueprint = buildFallbackBlueprint({
    title: fallback.title,
    facts: fallback.facts,
    outline: fallback.outline,
    titleOptions: fallback.titleOptions,
    strategy,
    ...(fallback.durationSeconds ? { durationSeconds: fallback.durationSeconds } : {}),
  })
  return {
    version: 1,
    strategy,
    claims,
    sections,
    titles: titles.length ? titles : fallbackBlueprint.titles,
    hooks: hooks.length ? hooks : fallbackBlueprint.hooks,
    ctas: ctas.length ? ctas : fallbackBlueprint.ctas,
    evidenceGaps: evidenceGaps.length ? evidenceGaps : fallbackBlueprint.evidenceGaps,
  }
}

const PANEL_IDS: ReviewJudgeResult['id'][] = ['retention', 'spoken', 'freshness', 'structure', 'evidence']
const PANEL_LABELS: Record<ReviewJudgeResult['id'], string> = {
  retention: '钩子与留存',
  spoken: '口语感',
  freshness: '新鲜度',
  structure: '结构',
  evidence: '证据',
}

export function normalizePanelReview(content: string): ReviewPanelReport {
  const parsed = parseJsonObject(content)
  const judges = Array.isArray(parsed.judges)
    ? parsed.judges
        .map((value): ReviewJudgeResult | null => {
          if (!value || typeof value !== 'object') return null
          const row = value as Record<string, unknown>
          const id = typeof row.id === 'string' && PANEL_IDS.includes(row.id as ReviewJudgeResult['id'])
            ? row.id as ReviewJudgeResult['id']
            : null
          if (!id) return null
          const rawScore = typeof row.score === 'number' && Number.isFinite(row.score) ? row.score : 0
          const score = Math.max(0, Math.min(10, Math.round(rawScore * 10) / 10))
          const verdict = row.verdict === 'pass' || row.verdict === 'warn' || row.verdict === 'fail'
            ? row.verdict
            : score >= 8 ? 'pass' : score >= 6 ? 'warn' : 'fail'
          const list = (value: unknown, max: number): string[] => Array.isArray(value)
            ? value.filter((item): item is string => typeof item === 'string' && Boolean(item.trim())).map(item => item.trim().slice(0, max)).slice(0, 6)
            : []
          return {
            id,
            label: typeof row.label === 'string' && row.label.trim() ? row.label.trim().slice(0, 20) : PANEL_LABELS[id],
            score,
            verdict,
            issues: list(row.issues, 240),
            quotes: list(row.quotes, 300),
            rewriteBrief: list(row.rewriteBrief, 260),
          }
        })
        .filter((item): item is ReviewJudgeResult => Boolean(item))
        .filter((item, index, rows) => rows.findIndex(row => row.id === item.id) === index)
        .slice(0, 5)
    : []
  const rawScore = typeof parsed.score === 'number' && Number.isFinite(parsed.score) ? parsed.score : 0
  const score = Math.max(0, Math.min(100, Math.round(rawScore)))
  const blocking = Array.isArray(parsed.blocking)
    ? parsed.blocking.filter((item): item is string => typeof item === 'string' && Boolean(item.trim())).map(item => item.trim().slice(0, 300)).slice(0, 8)
    : []
  const noFail = judges.length > 0 && judges.every(judge => judge.verdict !== 'fail')
  const passed = typeof parsed.passed === 'boolean'
    ? parsed.passed && noFail && score >= 80 && blocking.length === 0
    : noFail && score >= 80 && blocking.length === 0
  return { passed, score, judges, blocking }
}

export function normalizeContentPatches(content: string): ContentPatch[] {
  const parsed = parseJsonObject(content)
  if (!Array.isArray(parsed.patches)) return []
  return parsed.patches
    .map((value): ContentPatch | null => {
      if (!value || typeof value !== 'object') return null
      const row = value as Record<string, unknown>
      const target = typeof row.target === 'string' ? row.target.trim() : ''
      const replacement = typeof row.replacement === 'string' ? row.replacement.trim() : ''
      if (!target || !replacement) return null
      const reason = typeof row.reason === 'string' ? row.reason.trim().slice(0, 200) : undefined
      return { target: target.slice(0, 4000), replacement: replacement.slice(0, 5000), ...(reason ? { reason } : {}) }
    })
    .filter((item): item is ContentPatch => Boolean(item))
    .slice(0, 12)
}

export function normalizeFactPass(content: string, input: FactInput): FactPass {
  const parsed = parseJsonObject(content)
  const title = typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim().slice(0, 120) : input.title
  const facts = cleanFacts(parsed.facts)
  const outline = cleanOutline(parsed.outline)
  const strategy = cleanStrategy(parsed.strategy)
  const titleOptions = cleanTitles(parsed.titleOptions, title)
  const blueprint = cleanBlueprint(parsed.blueprint, {
    title,
    facts,
    outline,
    titleOptions,
    strategy,
    ...(input.durationSeconds ? { durationSeconds: input.durationSeconds } : {}),
  }) ?? buildFallbackBlueprint({
    title,
    facts,
    outline,
    titleOptions,
    strategy,
    reason: '模型未返回有效内容蓝图，已按事实卡与大纲本地补全。',
    ...(input.durationSeconds ? { durationSeconds: input.durationSeconds } : {}),
  })
  return {
    title,
    titleOptions: cleanTitles([...blueprint.titles.map(candidate => candidate.text), ...titleOptions], title),
    facts,
    outline: blueprint.sections.map(section => section.heading),
    coverText: typeof parsed.coverText === 'string' ? parsed.coverText.trim().slice(0, 20) : input.title.slice(0, 8),
    strategy: blueprint.strategy,
    blueprint,
    characters: typeof parsed.characters === 'string' ? parsed.characters.trim().slice(0, 400) : undefined,
    images: cleanImages(parsed.images, input.imageCount ?? 3),
    shots: cleanShots(parsed.shots, input.shotCount ?? 6),
  }
}

export class OpenAiCompatibleAdapter implements LlmAdapter {
  route = 'openai-compatible'
  private config: ApiLlmConfig
  private fetchImpl: FetchLike

  constructor(config: ApiLlmConfig, fetchImpl: FetchLike = fetch) {
    this.config = config
    this.fetchImpl = fetchImpl
  }

  private headers(): Record<string, string> {
    const headers: Record<string, string> = {
      'content-type': 'application/json',
    }
    if (this.config.apiKey) headers.authorization = `Bearer ${this.config.apiKey}`
    return headers
  }

  private url(path: string): string {
    return `${normalizeOpenAiBaseUrl(this.config.baseUrl)}${path}`
  }

  async factPass(input: FactInput, signal?: AbortSignal): Promise<FactPass> {
    const response = await this.fetchImpl(this.url('/chat/completions'), {
      method: 'POST',
      headers: this.headers(),
      signal,
      body: JSON.stringify({
        model: this.config.model,
        temperature: 0.4,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: factSystemPrompt() },
          { role: 'user', content: factUserPrompt(input) },
        ],
      }),
    })
    if (!response.ok) throw new ModelError(`事实遍失败：${await responseError(response)}`, response.status)
    const data = await response.json() as { choices?: { message?: { content?: string } }[] }
    const content = data.choices?.[0]?.message?.content ?? ''
    return normalizeFactPass(content, input)
  }

  async stylePass(input: StyleInput, onToken: (text: string) => void, signal?: AbortSignal): Promise<string> {
    const response = await this.fetchImpl(this.url('/chat/completions'), {
      method: 'POST',
      headers: this.headers(),
      signal,
      body: JSON.stringify({
        model: this.config.model,
        temperature: 0.65,
        stream: true,
        messages: [
          { role: 'system', content: styleSystemPrompt() },
          { role: 'user', content: styleUserPrompt(input) },
        ],
      }),
    })
    if (!response.ok) throw new ModelError(`文风遍失败：${await responseError(response)}`, response.status)
    if (!response.body) throw new ModelError('文风遍失败：响应没有 body')

    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    let article = ''
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const frames = buffer.split('\n\n')
      buffer = frames.pop() ?? ''
      for (const frame of frames) {
        const dataLine = frame.split('\n').find(line => line.startsWith('data:'))
        if (!dataLine) continue
        const payload = dataLine.slice(5).trim()
        if (!payload || payload === '[DONE]') continue
        try {
          const json = JSON.parse(payload) as { choices?: { delta?: { content?: string } }[] }
          const delta = json.choices?.[0]?.delta?.content
          if (delta) {
            article += delta
            onToken(delta)
          }
        } catch {
          // Ignore malformed SSE frames from compatible gateways.
        }
      }
    }
    return article
  }

  async panelReviewPass(input: PanelReviewInput, signal?: AbortSignal): Promise<ReviewPanelReport> {
    const response = await this.fetchImpl(this.url('/chat/completions'), {
      method: 'POST',
      headers: this.headers(),
      signal,
      body: JSON.stringify({
        model: this.config.model,
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: panelReviewSystemPrompt(input.format) },
          { role: 'user', content: panelReviewUserPrompt(input) },
        ],
      }),
    })
    if (!response.ok) throw new ModelError(`审稿面板失败：${await responseError(response)}`, response.status)
    const data = await response.json() as { choices?: { message?: { content?: string } }[] }
    const content = data.choices?.[0]?.message?.content ?? ''
    const report = normalizePanelReview(content)
    if (!report.judges.length) throw new ModelError('审稿面板失败：没有返回有效审稿结果')
    return report
  }

  async repairPass(input: RepairInput, signal?: AbortSignal): Promise<ContentPatch[]> {
    const response = await this.fetchImpl(this.url('/chat/completions'), {
      method: 'POST',
      headers: this.headers(),
      signal,
      body: JSON.stringify({
        model: this.config.model,
        temperature: 0.25,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: repairSystemPrompt() },
          { role: 'user', content: repairUserPrompt(input) },
        ],
      }),
    })
    if (!response.ok) throw new ModelError(`定向修复失败：${await responseError(response)}`, response.status)
    const data = await response.json() as { choices?: { message?: { content?: string } }[] }
    return normalizeContentPatches(data.choices?.[0]?.message?.content ?? '')
  }

  async reviewPass(input: ReviewInput, signal?: AbortSignal): Promise<string> {
    const response = await this.fetchImpl(this.url('/chat/completions'), {
      method: 'POST',
      headers: this.headers(),
      signal,
      body: JSON.stringify({
        model: this.config.model,
        temperature: 0.35,
        messages: [
          { role: 'system', content: reviewSystemPrompt() },
          { role: 'user', content: reviewUserPrompt(input) },
        ],
      }),
    })
    if (!response.ok) throw new ModelError(`终审失败：${await responseError(response)}`, response.status)
    const data = await response.json() as { choices?: { message?: { content?: string } }[] }
    const content = data.choices?.[0]?.message?.content?.trim() ?? ''
    if (!content) throw new ModelError('终审失败：模型没有返回终稿')
    return content
  }

  async channelDraft(input: ChannelInput, signal?: AbortSignal): Promise<ChannelDraft> {
    const response = await this.fetchImpl(this.url('/chat/completions'), {
      method: 'POST',
      headers: this.headers(),
      signal,
      body: JSON.stringify({
        model: this.config.model,
        temperature: 0.6,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: channelSystemPrompt() },
          { role: 'user', content: channelUserPrompt(input) },
        ],
      }),
    })
    if (!response.ok) throw new ModelError(`渠道版生成失败：${await responseError(response)}`, response.status)
    const data = await response.json() as { choices?: { message?: { content?: string } }[] }
    const parsed = parseJsonObject(data.choices?.[0]?.message?.content ?? '')
    const title = typeof parsed.title === 'string' ? parsed.title.trim() : input.masterTitle
    const body = typeof parsed.body === 'string' ? parsed.body.trim() : input.masterBody
    const cta = typeof parsed.cta === 'string' ? parsed.cta.trim() : '下一步'
    const tags = Array.isArray(parsed.tags)
      ? parsed.tags.map(tag => (typeof tag === 'string' ? tag.trim().slice(0, 24) : '')).filter(Boolean).slice(0, input.rules.tagsMax)
      : []
    return {
      title: title.slice(0, input.rules.titleMax),
      body: body.slice(0, 20_000),
      cta: cta.slice(0, 120),
      tags,
    }
  }

  async healthcheck(signal?: AbortSignal): Promise<HealthResult> {
    const started = Date.now()
    try {
      const response = await this.fetchImpl(this.url('/chat/completions'), {
        method: 'POST',
        headers: this.headers(),
        signal,
        body: JSON.stringify({
          model: this.config.model,
          temperature: 0,
          max_tokens: 8,
          messages: [{ role: 'user', content: '只回复 OK' }],
        }),
      })
      if (!response.ok) return { ok: false, latencyMs: Date.now() - started, detail: await responseError(response) }
      const data = await response.json() as { choices?: { message?: { content?: string } }[] }
      const detail = data.choices?.[0]?.message?.content?.trim() || '已连通'
      return { ok: true, latencyMs: Date.now() - started, detail: detail.slice(0, 80) }
    } catch (error) {
      return { ok: false, latencyMs: Date.now() - started, detail: error instanceof Error ? error.message : '连接失败' }
    }
  }
}
