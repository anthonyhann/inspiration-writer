import { randomBytes } from 'node:crypto'
import { createAdapter, MockAdapter } from '@iw/adapters'
import {
  assessContentQuality,
  applyContentPatches,
  buildFallbackBlueprint,
  composeSkillInstructions,
  sanitizePublishableContent,
  softenUnsupportedScenes,
  skillsForFormat,
  type ContentQualityReport,
  type ContentPatch,
  type ProductionMetrics,
  type RejectedContentPatch,
  type ReviewPanelReport,
} from '@iw/shared'
import { findStylePreset, type ProductionState, type StylePreset } from '@iw/shared'
import type { DraftFormat, Item } from '@iw/core'
import { SecretStore } from './secrets.ts'
import { Store } from './store.ts'
import {
  engineLabel,
  isMockConfig,
  resolveModelRoutes,
  type ResolvedModelRoute,
} from './model-routes.ts'

type Listener = (event: string, data: unknown) => void
export interface ProductionOptions {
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
  /** 写稿台选中的写作 Skill id；未传时用设置页的默认集合。 */
  skillIds?: string[]
}

function newJobId(): string {
  return `prd_${Date.now().toString(36)}${randomBytes(4).toString('hex')}`
}

function expectedPanelIds(format: DraftFormat): string[] {
  return format === 'script'
    ? ['retention', 'spoken', 'freshness', 'structure']
    : ['retention', 'evidence', 'freshness', 'structure']
}

function panelReportComplete(report: ReviewPanelReport, format: DraftFormat): boolean {
  const expected = expectedPanelIds(format)
  return expected.every(id => report.judges.some(judge => judge.id === id))
}

function cloneQuality(report: ContentQualityReport): ContentQualityReport {
  return JSON.parse(JSON.stringify(report)) as ContentQualityReport
}

const QUALITY_DIMENSION_LABEL: Record<string, string> = {
  hook: '钩子',
  insight: '判断',
  specificity: '具体性',
  structure: '结构',
  density: '信息密度',
  credibility: '可信度',
  emotion: '情绪',
  rhythm: '节奏',
  platformFit: '平台适配',
  cta: 'CTA',
}

function repairBriefFor(quality: ContentQualityReport, panel?: ReviewPanelReport): string[] {
  const weakest = Object.entries(quality.dimensions)
    .sort((left, right) => left[1] - right[1])
    .slice(0, 2)
    .map(([dimension, score]) => `最低维度 ${QUALITY_DIMENSION_LABEL[dimension] ?? dimension} ${score}/10：本轮优先补具体信息`)
  return [
    ...weakest,
    ...quality.issues.filter(issue => issue.level !== 'note').map(issue => issue.message),
    ...(panel?.judges.flatMap(judge => judge.rewriteBrief.map(brief => `${judge.label}：${brief}`)) ?? []),
    ...(panel?.blocking ?? []),
  ]
}

function repairTargetReached(quality: ContentQualityReport, panel?: ReviewPanelReport): boolean {
  return quality.score >= 85 && !quality.issues.some(issue => issue.level === 'block') && (!panel || panel.passed)
}

export async function panelReviewWithRetry(
  format: DraftFormat,
  run: () => Promise<ReviewPanelReport>,
  isAborted: () => boolean,
  maxAttempts = 2,
): Promise<{ report?: ReviewPanelReport; attempts: number; error?: string }> {
  let lastError: string | undefined
  for (let attempt = 1; attempt <= Math.max(1, maxAttempts); attempt += 1) {
    try {
      const report = await run()
      if (!panelReportComplete(report, format)) {
        throw new Error(`审稿面板缺少审稿官：${expectedPanelIds(format).join(', ')}`)
      }
      return { report, attempts: attempt }
    } catch (error) {
      if (isAborted()) throw error
      lastError = error instanceof Error ? error.message : '审稿面板返回无效结果'
    }
  }
  return { attempts: Math.max(1, maxAttempts), ...(lastError ? { error: lastError } : {}) }
}

export class ProductionManager {
  private readonly jobs = new Map<string, ProductionState>()
  private readonly listeners = new Map<string, Set<Listener>>()
  private readonly controllers = new Map<string, AbortController>()
  private readonly store: Store
  private readonly secrets: SecretStore

  constructor(store: Store, secrets: SecretStore) {
    this.store = store
    this.secrets = secrets
  }

  get(id: string): ProductionState | undefined {
    return this.jobs.get(id) ?? this.store.getProduction(id)
  }

  async start(accountId: string, item: Item, options: ProductionOptions = {}): Promise<{ jobId: string; mock: boolean }> {
    const withScript = options.withScript !== false
    const resolved = await resolveModelRoutes({
      secrets: this.secrets,
      settings: this.store.settings(),
      purposes: withScript ? ['outline', 'write'] : ['outline'],
    })
    const outlineRoute = resolved.outline!
    const writeRoute = resolved.write ?? outlineRoute
    const routes = withScript ? [outlineRoute, writeRoute] : [outlineRoute]
    const mock = routes.every(route => !route.config || isMockConfig(route.config))
    const state = this.store.loadState()
    const format = options.format ?? state.draftFormat
    const style = findStylePreset(options.styleId ?? state.activeStyleId)
    const imageCount = Math.max(0, Math.min(8, Math.round(options.imageCount ?? 3)))
    const durationSeconds = format === 'script'
      ? Math.max(15, Math.min(600, Math.round(options.durationSeconds ?? 60)))
      : undefined
    const autoShotCount = durationSeconds ? Math.max(3, Math.min(24, Math.round(durationSeconds / 10))) : 6
    const shotCount = Math.max(0, Math.min(24, Math.round(options.shotCount ?? autoShotCount)))
    const withTitle = options.withTitle !== false
    const brief = options.brief?.trim().slice(0, 800) ?? ''
    const angle = options.angle?.trim().slice(0, 600) ?? ''
    const opening = options.opening?.trim().slice(0, 240) ?? ''
    const visualStyle = options.visualStyle?.trim().slice(0, 40) || '极简线稿'
    const aspectRatio = ['16:9', '4:3', '3:4'].includes(options.aspectRatio ?? '')
      ? options.aspectRatio!
      : format === 'script' ? '16:9' : '4:3'
    const skills = skillsForFormat(format, options.skillIds ?? this.store.settings().writingSkills)
    const skillPlanInstructions = composeSkillInstructions(skills, 'plan')
    const skillInstructions = composeSkillInstructions(skills, 'write')
    const outlineEngine = engineLabel(outlineRoute)
    const writeEngine = engineLabel(writeRoute)
    const engine = !withScript || outlineEngine === writeEngine
      ? outlineEngine
      : `大纲 ${outlineEngine} · 写稿 ${writeEngine}`
    const degraded = mock || routes.some(route => route.degraded)

    const jobId = newJobId()
    const job: ProductionState = {
      id: jobId,
      itemId: item.id,
      status: 'running',
      stage: 'queued',
      progress: 0,
      engine,
      degraded,
      ...(brief ? { brief } : {}),
      startedAt: new Date().toISOString(),
    }
    this.jobs.set(jobId, job)
    this.store.saveProduction(job)
    this.emit(jobId, 'job', job)

    queueMicrotask(() => {
      void this.run(job, item, outlineRoute, writeRoute, degraded, format, style, {
        imageCount,
        shotCount,
        withScript,
        withTitle,
        brief,
        angle,
        opening,
        durationSeconds,
        visualStyle,
        aspectRatio,
        skillPlanInstructions,
        skillInstructions,
      })
    })
    return { jobId, mock }
  }

  latestForItem(itemId: string): ProductionState | undefined {
    return this.store.latestProduction(itemId)
  }

  subscribe(id: string, listener: Listener): () => void {
    const set = this.listeners.get(id) ?? new Set<Listener>()
    set.add(listener)
    this.listeners.set(id, set)
    const current = this.get(id)
    if (current) {
      listener('snapshot', current)
      if (current.status !== 'running') listener('done', current)
    }
    return () => {
      set.delete(listener)
      if (!set.size) this.listeners.delete(id)
    }
  }

  cancel(id: string): boolean {
    const controller = this.controllers.get(id)
    if (!controller) return false
    controller.abort()
    return true
  }

  private emit(id: string, event: string, data: unknown): void {
    for (const listener of this.listeners.get(id) ?? []) listener(event, data)
  }

  private update(job: ProductionState, patch: Partial<ProductionState>): void {
    Object.assign(job, patch)
    this.store.saveProduction(job)
    this.emit(job.id, 'job', job)
  }

  private async run(
    job: ProductionState,
    item: Item,
    outlineRoute: ResolvedModelRoute,
    writeRoute: ResolvedModelRoute,
    routeDegraded: boolean,
    format: DraftFormat,
    style: StylePreset,
    options: {
      imageCount: number
      shotCount: number
      withScript: boolean
      withTitle: boolean
      brief: string
      angle: string
      opening: string
      durationSeconds?: number
      visualStyle: string
      aspectRatio: string
      skillPlanInstructions: string
      skillInstructions: string
    },
  ): Promise<void> {
    const controller = new AbortController()
    this.controllers.set(job.id, controller)
    const runStartedAt = Date.now()
    const metrics: ProductionMetrics = {
      startedAt: new Date(runStartedAt).toISOString(),
      stages: {},
      panelAttempts: 0,
      panelFailed: false,
      repairApplied: 0,
      repairRejected: 0,
      repairRounds: 0,
    }
    let ticker: ReturnType<typeof setInterval> | undefined
    const startPulse = (max: number) => {
      if (ticker) clearInterval(ticker)
      ticker = setInterval(() => {
        if (job.status !== 'running' || job.progress >= max) return
        this.update(job, { progress: Math.min(max, job.progress + 2) })
      }, 1200)
    }
    const stopPulse = () => {
      if (!ticker) return
      clearInterval(ticker)
      ticker = undefined
    }
    try {
      const factAdapter = outlineRoute.config && !isMockConfig(outlineRoute.config)
        ? createAdapter(outlineRoute.config)
        : new MockAdapter()
      const styleAdapter = writeRoute.config && !isMockConfig(writeRoute.config)
        ? createAdapter(writeRoute.config)
        : new MockAdapter()
      this.update(job, { stage: 'fact', progress: 8 })
      startPulse(30)
      const factStarted = Date.now()
      const factPass = await factAdapter.factPass(
        {
          title: item.title,
          body: item.body,
          platform: item.platform,
          imageCount: options.imageCount,
          shotCount: options.shotCount,
          brief: options.brief,
          angle: options.angle,
          durationSeconds: options.durationSeconds,
          visualStyle: options.visualStyle,
          aspectRatio: options.aspectRatio,
          skillPlanInstructions: options.skillPlanInstructions,
        },
        controller.signal,
      )
      metrics.stages.factMs = Date.now() - factStarted
      const backup = await new MockAdapter().factPass({
        title: item.title,
        body: item.body,
        platform: item.platform,
        imageCount: options.imageCount,
        shotCount: options.shotCount,
      })
      const images = [...(factPass.images ?? [])].slice(0, options.imageCount)
      if (images.length < options.imageCount) images.push(...(backup.images ?? []).slice(images.length, options.imageCount))
      const shots = [...(factPass.shots ?? [])].slice(0, options.shotCount)
      if (shots.length < options.shotCount) shots.push(...(backup.shots ?? []).slice(shots.length, options.shotCount))
      const facts = factPass.facts.length ? factPass.facts : backup.facts
      const blueprint = factPass.blueprint ?? backup.blueprint ?? buildFallbackBlueprint({
        title: factPass.title || item.title,
        facts,
        outline: factPass.outline.length ? factPass.outline : backup.outline,
        titleOptions: factPass.titleOptions?.length ? factPass.titleOptions : backup.titleOptions,
        strategy: factPass.strategy ?? backup.strategy,
        ...(options.durationSeconds ? { durationSeconds: options.durationSeconds } : {}),
        reason: '模型未返回内容蓝图，已按事实卡与大纲本地补全。',
      })
      const outline = blueprint.sections.map(section => section.heading)
      const strategy = blueprint.strategy
      const titleOptions = options.withTitle
        ? [...new Set([
            ...blueprint.titles.map(candidate => candidate.text),
            ...(factPass.titleOptions ?? []),
            factPass.title || item.title,
          ].filter(Boolean))].slice(0, 5)
        : [item.title]
      const normalizedFactPass = { ...factPass, facts, outline, strategy, blueprint, images, shots }
      const plan = {
        title: options.withTitle ? (factPass.title || blueprint.titles[0]?.text || item.title) : item.title,
        titleOptions,
        coverText: options.withTitle ? (factPass.coverText || item.title.slice(0, 12)) : item.title.slice(0, 12),
        angle: options.angle || undefined,
        opening: options.opening || undefined,
        durationSeconds: options.durationSeconds,
        visualStyle: options.visualStyle,
        aspectRatio: options.aspectRatio,
        imageCount: options.imageCount,
        shotCount: options.shotCount,
        facts,
        outline,
        strategy,
        blueprint,
        ...(factPass.characters ? { characters: factPass.characters } : {}),
        images,
        shots: shots.map((shot, index) => ({ ...shot, no: index + 1 })),
      }
      this.update(job, {
        stage: 'style',
        progress: 35,
        facts,
        outline,
        plan,
      })

      if (!options.withScript) {
        stopPulse()
        this.update(job, {
          status: 'done',
          stage: 'done',
          progress: 100,
          article: '',
          finishedAt: new Date().toISOString(),
          degraded: routeDegraded,
        })
        this.emit(job.id, 'done', job)
        return
      }

      let streamed = ''
      const plannedFactPass = { ...normalizedFactPass, title: plan.title, coverText: plan.coverText }
      startPulse(65)
      const styleStarted = Date.now()
      const article = await styleAdapter.stylePass(
        {
          title: plan.title,
          body: item.body,
          factPass: plannedFactPass,
          platform: item.platform,
          format,
          style,
          brief: options.brief,
          angle: options.angle,
          opening: options.opening,
          durationSeconds: options.durationSeconds,
          visualStyle: options.visualStyle,
          aspectRatio: options.aspectRatio,
          strategy,
          skillInstructions: options.skillInstructions,
        },
        token => {
          streamed += token
          job.article = streamed
          job.progress = Math.max(job.progress, Math.min(94, 35 + Math.round(streamed.length / 30)))
          this.emit(job.id, 'token', { text: token })
          this.emit(job.id, 'job', job)
        },
        controller.signal,
      )
      metrics.stages.styleMs = Date.now() - styleStarted

      const qualityContext = {
        format,
        platform: item.platform,
        durationSeconds: options.durationSeconds,
        opening: options.opening,
        title: plan.title,
        source: item.body,
        facts,
        outline,
        strategy,
      }
      const evaluateQuality = (draft: string) => assessContentQuality(draft, qualityContext)
      let finalArticle = sanitizePublishableContent(article || streamed)
      let quality = evaluateQuality(finalArticle)
      const originalArticle = finalArticle
      const originalQuality = cloneQuality(quality)
      const initiallySoftened = softenUnsupportedScenes(finalArticle, quality)
      if (initiallySoftened !== finalArticle) {
        finalArticle = initiallySoftened
        quality = evaluateQuality(finalArticle)
      }
      let panel: ReviewPanelReport | undefined

      const canReview = Boolean(writeRoute.config && !isMockConfig(writeRoute.config))
      const shouldRunPanel = canReview && (
        !quality.passed
        || quality.score < 90
        || format === 'script'
        || (quality.density?.score ?? 10) < 7
      )
      if (shouldRunPanel) {
        stopPulse()
        this.update(job, { stage: 'review', progress: 78, article: finalArticle })
        startPulse(96)
        const panelStarted = Date.now()
        const panelResult = await panelReviewWithRetry(
          format,
          () => styleAdapter.panelReviewPass({
            title: plan.title,
            draft: finalArticle,
            format,
            platform: item.platform,
            opening: options.opening,
            durationSeconds: options.durationSeconds,
            strategy,
            blueprint,
            facts,
            outline,
          }, controller.signal),
          () => controller.signal.aborted,
        )
        panel = panelResult.report
        metrics.stages.panelMs = Date.now() - panelStarted
        metrics.panelAttempts = panelResult.attempts
        metrics.panelFailed = !panel
        if (panelResult.error) metrics.panelError = panelResult.error
        if (panel && metrics.panelAttempts > 1) {
          quality.issues.push({
            level: 'note',
            code: 'panel-retried',
            message: `审稿面板首次失败，重试 ${metrics.panelAttempts - 1} 次后成功`,
          })
        }
        if (!panel) {
          quality.issues.push({
            level: 'note',
            code: 'panel-review-failed',
            message: `多维审稿未完成：${(panelResult.error ?? '未知错误').slice(0, 160)}`,
          })
        }
      }

      const rank = (nextQuality: typeof quality, nextPanel: ReviewPanelReport | undefined): number =>
        nextQuality.score
        + (nextPanel ? Math.round(nextPanel.score / 20) : 0)
        + (nextPanel?.passed ? 3 : 0)
        - (nextPanel?.blocking.length ?? 0) * 4
      let best = { article: finalArticle, quality, panel }
      let bestRank = rank(quality, panel)
      let repair: { applied: number; patches: ContentPatch[]; rejected: RejectedContentPatch[]; rounds?: number } | undefined
      const shouldRewrite = canReview && !repairTargetReached(quality, panel)
      if (shouldRewrite) {
        for (let round = 1; round <= 2; round += 1) {
          if (repairTargetReached(best.quality, best.panel)) break
          const issues = repairBriefFor(best.quality, best.panel)
          if (!issues.length) break
          const quotes = best.panel?.judges.flatMap(judge => judge.quotes ?? []) ?? []
          stopPulse()
          startPulse(96)
          this.update(job, { stage: 'review', progress: Math.min(95, 84 + round * 4), article: best.article })
          const repairStarted = Date.now()
          try {
            const patches = await styleAdapter.repairPass({
              title: plan.title,
              draft: best.article,
              format,
              platform: item.platform,
              durationSeconds: options.durationSeconds,
              strategy,
              blueprint,
              issues,
              quotes,
            }, controller.signal)
            metrics.stages.repairMs = (metrics.stages.repairMs ?? 0) + (Date.now() - repairStarted)
            if (!patches.length) break
            const patched = applyContentPatches(best.article, patches, { shotAware: format === 'script' })
            const repaired = sanitizePublishableContent(patched.text)
            if (!patched.applied.length || repaired === best.article) break
            const repairedQuality = evaluateQuality(repaired)
            let repairedPanel: ReviewPanelReport | undefined
            const recheckStarted = Date.now()
            if (best.panel) {
              try {
                repairedPanel = await styleAdapter.panelReviewPass({
                  title: plan.title,
                  draft: repaired,
                  format,
                  platform: item.platform,
                  opening: options.opening,
                  durationSeconds: options.durationSeconds,
                  strategy,
                  blueprint,
                  facts,
                  outline,
                }, controller.signal)
              } catch (panelError) {
                if (controller.signal.aborted) throw panelError
                repairedQuality.issues.push({
                  level: 'note',
                  code: 'panel-review-failed',
                  message: panelError instanceof Error ? `复审未完成：${panelError.message.slice(0, 160)}` : '复审未完成',
                })
              }
            }
            metrics.stages.recheckMs = (metrics.stages.recheckMs ?? 0) + (Date.now() - recheckStarted)
            if (repairedQuality.score < best.quality.score) break
            const repairedRank = rank(repairedQuality, repairedPanel)
            if (repairedRank <= bestRank) break
            metrics.repairApplied += patched.applied.length
            metrics.repairRejected += patched.rejected.length
            metrics.repairRounds = round
            if (!repair) repair = { applied: 0, patches: [], rejected: [], rounds: 0 }
            repair.applied += patched.applied.length
            repair.patches.push(...patched.applied)
            repair.rejected.push(...patched.rejected)
            repair.rounds = round
            best = { article: repaired, quality: repairedQuality, panel: repairedPanel ?? best.panel }
            bestRank = repairedRank
          } catch (repairError) {
            if (controller.signal.aborted) throw repairError
            best.quality.issues.push({
              level: 'note',
              code: 'repair-failed',
              message: repairError instanceof Error ? `定向修复未完成：${repairError.message.slice(0, 160)}` : '定向修复未完成',
            })
            break
          }
        }
        finalArticle = best.article
        quality = best.quality
        panel = best.panel
      }
      const polished = softenUnsupportedScenes(finalArticle, quality)
      if (polished !== finalArticle) {
        finalArticle = polished
        quality = evaluateQuality(finalArticle)
      }
      stopPulse()
      this.update(job, {
        status: 'done',
        stage: 'done',
        progress: 100,
        article: finalArticle,
        ...(job.plan ? {
          plan: {
            ...job.plan,
            quality,
            originalArticle,
            originalQuality,
            metrics: {
              ...metrics,
              stages: { ...metrics.stages },
              finishedAt: new Date().toISOString(),
              totalMs: Date.now() - runStartedAt,
            },
            ...(panel ? { reviewPanel: panel } : {}),
            ...(repair ? { repair } : {}),
          },
        } : {}),
        finishedAt: new Date().toISOString(),
        degraded: routeDegraded,
      })
      this.emit(job.id, 'done', job)
    } catch (error) {
      stopPulse()
      if (controller.signal.aborted) {
        this.update(job, {
          status: 'failed',
          stage: 'failed',
          error: '已取消',
          finishedAt: new Date().toISOString(),
        })
        this.emit(job.id, 'done', job)
        return
      }

      try {
        const fallback = new MockAdapter()
        const factPass = await fallback.factPass({
          title: item.title,
          body: item.body,
          platform: item.platform,
          imageCount: options.imageCount,
          shotCount: options.shotCount,
        })
        const blueprint = factPass.blueprint ?? buildFallbackBlueprint({
          title: factPass.title || item.title,
          facts: factPass.facts,
          outline: factPass.outline,
          titleOptions: factPass.titleOptions,
          strategy: factPass.strategy,
          ...(options.durationSeconds ? { durationSeconds: options.durationSeconds } : {}),
          reason: '模型不可用，已降级为本地结构草稿并补全内容蓝图。',
        })
        const titleOptions = options.withTitle
          ? [...new Set([
              ...blueprint.titles.map(candidate => candidate.text),
              ...(factPass.titleOptions ?? []),
              factPass.title || item.title,
            ].filter(Boolean))].slice(0, 5)
          : [item.title]
        const plan = {
          title: options.withTitle ? (factPass.title || blueprint.titles[0]?.text || item.title) : item.title,
          titleOptions,
          coverText: options.withTitle ? (factPass.coverText || item.title.slice(0, 12)) : item.title.slice(0, 12),
          angle: options.angle || undefined,
          opening: options.opening || undefined,
          durationSeconds: options.durationSeconds,
          visualStyle: options.visualStyle,
          aspectRatio: options.aspectRatio,
          imageCount: options.imageCount,
          shotCount: options.shotCount,
          facts: factPass.facts,
          outline: blueprint.sections.map(section => section.heading),
          strategy: blueprint.strategy,
          blueprint,
          ...(factPass.characters ? { characters: factPass.characters } : {}),
          images: (factPass.images ?? []).slice(0, options.imageCount),
          shots: (factPass.shots ?? []).slice(0, options.shotCount).map((shot, index) => ({ ...shot, no: index + 1 })),
        }
        const plannedFactPass = {
          ...factPass,
          title: plan.title,
          coverText: plan.coverText,
          outline: blueprint.sections.map(section => section.heading),
          strategy: blueprint.strategy,
          blueprint,
        }
        const article = await fallback.stylePass(
          {
            title: plan.title,
            body: item.body,
            factPass: plannedFactPass,
            platform: item.platform,
            format,
            style,
            brief: options.brief,
            angle: options.angle,
            opening: options.opening,
            durationSeconds: options.durationSeconds,
            visualStyle: options.visualStyle,
            aspectRatio: options.aspectRatio,
            strategy: blueprint.strategy,
          },
          () => undefined,
        )
        const finalArticle = sanitizePublishableContent(article)
        const quality = assessContentQuality(finalArticle, {
          format,
          platform: item.platform,
          durationSeconds: options.durationSeconds,
          opening: options.opening,
          title: plan.title,
          source: item.body,
          facts: factPass.facts,
          outline: factPass.outline,
          strategy: blueprint.strategy,
        })
        this.update(job, {
          status: 'done',
          stage: 'done',
          progress: 100,
          engine: 'local-structure',
          degraded: true,
          facts: factPass.facts,
          outline: factPass.outline,
          plan: { ...plan, quality },
          article: finalArticle,
          error: error instanceof Error ? error.message : '模型不可用，已降级为结构草稿',
          finishedAt: new Date().toISOString(),
        })
      } catch {
        this.update(job, {
          status: 'failed',
          stage: 'failed',
          error: error instanceof Error ? error.message : '生成失败',
          finishedAt: new Date().toISOString(),
        })
      }
      this.emit(job.id, 'done', job)
    } finally {
      stopPulse()
      this.controllers.delete(job.id)
    }
  }
}
