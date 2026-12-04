import { useEffect, useMemo, useRef, useState } from 'react'
import {
  findStylePreset,
  BUILTIN_WRITING_SKILLS,
  profileRouteId,
  runtimeRouteId,
  STYLE_PRESETS,
  WRITING_SKILL_CATEGORY_LABEL,
  type AppSnapshot,
  type ByokProfile,
  type ChannelDraftRecord,
  type GeneratedImage,
  type ImageProviderConfig,
  type LocalRuntimeInfo,
  type ModelPurpose,
  type ModelRouteId,
  type PerformanceReport,
  type PerformanceSnapshot,
  type ProductionState,
  type ProviderConfig,
  type Settings,
} from '@iw/shared'
import { CHANNEL_PROFILES } from '@iw/channels'
import type { DraftFormat, Item } from '@iw/core'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { api, ApiError } from '../api.ts'
import { CoverArt, coverSvg } from '../components/CoverArt.tsx'
import { Icon } from '../components/Icon.tsx'

const STATUS_LABEL: Record<string, string> = {
  idea: '灵感',
  outline: '大纲',
  draft: '草稿',
  ready: '待发',
  published: '已发',
}

const BLUEPRINT_ROLE_LABEL: Record<string, string> = {
  hook: '钩子',
  tension: '张力',
  turn: '转折',
  proof: '证据',
  payoff: '兑现',
  action: '行动',
}

const CLAIM_TYPE_LABEL: Record<string, string> = {
  given: '素材',
  inferred: '推断',
  hypothesis: '假设',
  external: '外部',
}

const CLAIM_CONFIDENCE_LABEL: Record<string, string> = {
  high: '高置信',
  medium: '中置信',
  low: '低置信',
}

type StoryboardRow = {
  no: string
  visual: string
  subtitle: string
  duration: string
}

type ChannelForm = {
  title: string
  body: string
  cta: string
  tags: string
}

type PerformanceForm = {
  channel: string
  url: string
  views: string
  likes: string
  saves: string
  comments: string
  shares: string
  follows: string
}

const EMPTY_PERFORMANCE_FORM: PerformanceForm = {
  channel: 'xiaohongshu',
  url: '',
  views: '',
  likes: '',
  saves: '',
  comments: '',
  shares: '',
  follows: '',
}

function formatCount(value: number): string {
  if (value >= 100_000_000) return `${(value / 100_000_000).toFixed(1)}亿`
  if (value >= 10_000) return `${(value / 10_000).toFixed(1)}万`
  return value.toLocaleString('zh-CN')
}

function formatPercent(value: number): string {
  return `${(value * 100).toFixed(1)}%`
}

function formatDateTime(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function wrapCoverText(value: string): string[] {
  const text = value.replace(/\s+/g, ' ').trim()
  if (!text) return ['']
  const max = /[\u3400-\u9fff]/.test(text) ? 10 : 18
  const lines: string[] = []
  for (let index = 0; index < text.length && lines.length < 3; index += max) {
    lines.push(text.slice(index, index + max))
  }
  return lines
}

function coverDimensions(ratio: string): [number, number] {
  if (ratio === '16:9') return [1600, 900]
  if (ratio === '3:4') return [1200, 1600]
  return [1400, 1050]
}

function safeFilename(value: string): string {
  return value.replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 60) || '封面'
}

function channelDraftForm(draft: ChannelDraftRecord): ChannelForm {
  return {
    title: draft.title,
    body: draft.body,
    cta: draft.cta,
    tags: draft.tags.join('，'),
  }
}

function renderProse(article: string) {
  return article.split('\n').filter(Boolean).map((line, index) => {
    if (line.startsWith('# ')) return null
    if (line.startsWith('## ')) {
      const text = line.slice(3)
      const match = text.match(/^(\d+)\s+(.*)$/)
      return <h2 key={index}>{match ? <><span className="n">{match[1]}</span>{match[2]}</> : text}</h2>
    }
    if (line.startsWith('> ')) return <blockquote key={index}>{line.slice(2)}</blockquote>
    const labeled = line.match(/^(画面|口播|字幕|旁白)[：:]\s*(.+)$/)
    if (labeled) {
      return <p key={index}><span className="mono" style={{ color: 'var(--ink-4)', marginRight: 7 }}>{labeled[1]}</span>{labeled[2]}</p>
    }
    return <p key={index}>{line}</p>
  })
}

function concise(value: string, max = 48): string {
  return value
    .replace(/\s+/g, ' ')
    .replace(/^[-*>#\s]+/, '')
    .replace(/^\d{1,2}[.、\s]+/, '')
    .trim()
    .slice(0, max)
}

function degradedNotice(job: ProductionState): string {
  return job.engine === 'local-structure'
    ? '模型不可用，已降级为结构草稿'
    : '部分节点已降级，已使用当前可用模型完成成稿'
}

function visualKind(style: string, index: number): string {
  const kinds: Record<string, string[]> = {
    极简线稿: ['contour', 'paper', 'type'],
    编辑摄影: ['dusk', 'mesh', 'glass'],
    信息图: ['grid', 'riso', 'dots'],
    水墨: ['waves', 'paper', 'contour'],
  }
  const list = kinds[style] ?? kinds['极简线稿']
  return list[index % list.length]
}

function uniquePoints(values: string[]): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const value of values) {
    const point = concise(value)
    const key = point.replace(/[\s，。！？；：、“”‘’"'（）()《》【】]/g, '')
    if (!key || seen.has(key)) continue
    seen.add(key)
    result.push(point)
  }
  return result
}

function durationOf(text: string): string {
  const chars = text.replace(/\s+/g, '').length
  return `${Math.max(3, Math.min(8, Math.ceil(chars / 7) + 2))}s`
}

function parseScriptStoryboard(article: string): StoryboardRow[] {
  type DraftShot = { no: string; visuals: string[]; subtitles: string[]; duration?: string }
  const shots: DraftShot[] = []
  let current: DraftShot | null = null

  function flush() {
    if (current && (current.visuals.length || current.subtitles.length)) shots.push(current)
    current = null
  }

  for (const raw of article.split('\n')) {
    const line = raw.trim()
    if (!line) continue
    const heading = line.match(/^##\s*(?:镜头|镜|分镜|shot)\s*0?(\d+)/i)
    if (heading) {
      flush()
      current = { no: heading[1].padStart(2, '0'), visuals: [], subtitles: [] }
      continue
    }
    if (!current) continue
    const clean = line.replace(/^[-*>]\s*/, '').trim()
    const visual = clean.match(/^(?:画面|镜头|场景)[：:]\s*(.+)$/)
    const speech = clean.match(/^(?:口播|字幕|旁白|台词)[：:]\s*(.+)$/)
    const duration = clean.match(/^(?:时长|duration)[：:]\s*(.+)$/i)
    if (visual) current.visuals.push(visual[1])
    else if (speech) current.subtitles.push(speech[1])
    else if (duration) current.duration = duration[1].trim()
    else if (!clean.startsWith('#')) current.subtitles.push(clean)
  }
  flush()

  return shots.slice(0, 6).map((shot, index) => ({
    no: shot.no || String(index + 1).padStart(2, '0'),
    visual: concise(shot.visuals.join(' / ') || '按这一镜的口播补一个具体画面', 40),
    subtitle: concise(shot.subtitles.join(' ') || '（这一镜暂无口播）', 52),
    duration: shot.duration || durationOf(shot.subtitles.join('')),
  }))
}

function buildStoryboard(item: Item, job: ProductionState | null, format: DraftFormat): StoryboardRow[] {
  if (job?.plan && job.plan.shots.length === 0) return []
  const plannedShots = job?.plan?.shots ?? []
  if (plannedShots.length) {
    return plannedShots.slice(0, 12).map((shot, index) => ({
      no: String(index + 1).padStart(2, '0'),
      visual: concise([shot.shot, shot.visual].filter(Boolean).join(' · '), 52),
      subtitle: concise(shot.voice, 52),
      duration: `${shot.seconds || durationOf(shot.voice).replace('s', '')}s`,
    }))
  }

  const scriptRows = job?.article ? parseScriptStoryboard(job.article) : []
  if (format === 'script' && scriptRows.length) return scriptRows

  const facts = (job?.facts ?? []).map(fact => fact.claim)
  const outline = (job?.outline ?? []).filter(Boolean)
  const source = job?.article || item.production?.article || item.body || ''
  const sentences = source
    .split(/[。！？!?；;\n，,、：:]+/)
    .map(sentence => sentence.trim())
    .filter(Boolean)
  const points = uniquePoints([...outline, ...facts, ...sentences])
  const title = concise(item.title, 24) || '当前灵感'
  const pick = (index: number, fallback: string) => points[index] || fallback
  const rows: StoryboardRow[] = [
    { no: '01', visual: '开场标题卡，直接出现当前选题', subtitle: title, duration: '' },
    { no: '02', visual: '把核心判断做成大字卡', subtitle: pick(0, title), duration: '' },
    { no: '03', visual: '补一个事实、数字或具体场景', subtitle: pick(1, pick(0, title)), duration: '' },
    { no: '04', visual: '拆出能照着做的一步', subtitle: pick(2, pick(1, title)), duration: '' },
    { no: '05', visual: '指出边界、反例或前后对比', subtitle: pick(3, pick(2, title)), duration: '' },
    { no: '06', visual: '收束并给出下一步', subtitle: `把「${title}」继续走完整。`, duration: '' },
  ]
  return rows.map(row => ({ ...row, duration: durationOf(row.subtitle) }))
}

export function Studio() {
  const { itemId } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const startedState = location.state as { jobId?: string; mock?: boolean } | null
  const startedJobId = startedState?.jobId
  const [snapshot, setSnapshot] = useState<AppSnapshot | null>(null)
  const [article, setArticle] = useState('')
  const [engine, setEngine] = useState('')
  const [job, setJob] = useState<ProductionState | null>(null)
  const [format, setFormat] = useState<DraftFormat>('article')
  const [styleId, setStyleId] = useState('ai-tech')
  const [brief, setBrief] = useState('')
  const [angle, setAngle] = useState('')
  const [opening, setOpening] = useState('')
  const [durationSeconds, setDurationSeconds] = useState(60)
  const [visualStyle, setVisualStyle] = useState('极简线稿')
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '4:3' | '3:4'>('4:3')
  const [imageCount, setImageCount] = useState(3)
  const [shotCount, setShotCount] = useState(6)
  const [selectedTitle, setSelectedTitle] = useState('')
  const [provider, setProvider] = useState<ProviderConfig | null>(null)
  const [localRuntimes, setLocalRuntimes] = useState<LocalRuntimeInfo[]>([])
  const [profiles, setProfiles] = useState<ByokProfile[]>([])
  const [modelRoutes, setModelRoutes] = useState<Settings['modelRoutes']>({})
  const [enabledSkills, setEnabledSkills] = useState<string[]>([])
  const [skillPanelOpen, setSkillPanelOpen] = useState(false)
  const [routeSaving, setRouteSaving] = useState<ModelPurpose | null>(null)
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState('')
  const [channelDrafts, setChannelDrafts] = useState<ChannelDraftRecord[]>([])
  const [channelLoading, setChannelLoading] = useState(false)
  const [channelSaving, setChannelSaving] = useState(false)
  const [channelError, setChannelError] = useState('')
  const [activeChannel, setActiveChannel] = useState('')
  const [channelForm, setChannelForm] = useState<ChannelForm | null>(null)
  const [channelExportPath, setChannelExportPath] = useState('')
  const [performanceSnapshots, setPerformanceSnapshots] = useState<PerformanceSnapshot[]>([])
  const [performanceReport, setPerformanceReport] = useState<PerformanceReport | null>(null)
  const [performanceForm, setPerformanceForm] = useState<PerformanceForm>(EMPTY_PERFORMANCE_FORM)
  const [performanceOpen, setPerformanceOpen] = useState(false)
  const [performanceBusy, setPerformanceBusy] = useState(false)
  const [performanceError, setPerformanceError] = useState('')
  const [coverVariant, setCoverVariant] = useState(0)
  const [imageProvider, setImageProvider] = useState<ImageProviderConfig | null>(null)
  const [generatedImages, setGeneratedImages] = useState<GeneratedImage[]>([])
  const [imageBusy, setImageBusy] = useState<string | null>(null)
  const [imageError, setImageError] = useState('')
  const stopStream = useRef<(() => void) | null>(null)

  async function load() {
    try {
      const [nextSnapshot, latest, settingsResult, providerResult, runtimeResult, profilesResult] = await Promise.all([
        api.snapshot(),
        itemId && !startedJobId
          ? api.latestProduction(itemId).catch(() => ({ job: null }))
          : Promise.resolve({ job: null }),
        api.settings(),
        api.provider(),
        api.localRuntimes().catch(() => ({ runtimes: [] as LocalRuntimeInfo[] })),
        api.profiles().catch(() => ({ profiles: [] as ByokProfile[] })),
      ])
      setSnapshot(nextSnapshot)
      setModelRoutes(settingsResult.settings.modelRoutes ?? {})
      setEnabledSkills(settingsResult.settings.writingSkills ?? BUILTIN_WRITING_SKILLS.filter(skill => skill.enabledByDefault).map(skill => skill.id))
      setProvider(providerResult.provider)
      setLocalRuntimes(runtimeResult.runtimes)
      setProfiles(profilesResult.profiles)
      setFormat(nextSnapshot.state.draftFormat)
      setStyleId(nextSnapshot.state.activeStyleId ?? 'ai-tech')
      if (latest.job) {
        setJob(latest.job)
        setArticle(latest.job.article ?? '')
        setEngine(latest.job.engine)
        setBrief(latest.job.brief ?? '')
        setAngle(latest.job.plan?.angle ?? '')
        setOpening(latest.job.plan?.opening ?? '')
        setDurationSeconds(latest.job.plan?.durationSeconds ?? 60)
        setVisualStyle(latest.job.plan?.visualStyle ?? '极简线稿')
        setAspectRatio((latest.job.plan?.aspectRatio as '16:9' | '4:3' | '3:4' | undefined) ?? (latest.job.plan?.durationSeconds ? '16:9' : '4:3'))
        setImageCount(latest.job.plan?.imageCount ?? 3)
        setShotCount(latest.job.plan?.shotCount ?? 6)
        setSelectedTitle(latest.job.plan?.title || nextSnapshot.state.items.find(row => row.id === itemId)?.title || '')
        setBusy(latest.job.status === 'running')
      }
    } catch (cause) {
      setToast(cause instanceof ApiError ? cause.message : '加载失败')
    }
  }

  useEffect(() => {
    setJob(null)
    setArticle('')
    setEngine('')
    setBrief('')
    setAngle('')
    setOpening('')
    setDurationSeconds(60)
    setVisualStyle('极简线稿')
    setAspectRatio('4:3')
    setImageCount(3)
    setShotCount(6)
    setSelectedTitle('')
    setBusy(false)
    void load()
    return () => {
      stopStream.current?.()
    }
  }, [itemId])

  useEffect(() => {
    if (!itemId) return
    let cancelled = false
    setGeneratedImages([])
    setImageError('')
    Promise.all([
      api.images(itemId).catch(() => ({ images: [] as GeneratedImage[] })),
      api.imageProvider().catch(() => ({ provider: null as ImageProviderConfig | null })),
    ]).then(([imageResult, providerResult]) => {
      if (cancelled) return
      setGeneratedImages(imageResult.images)
      setImageProvider(providerResult.provider)
    }).catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [itemId])

  useEffect(() => {
    if (!itemId) return
    let cancelled = false
    setPerformanceSnapshots([])
    setPerformanceReport(null)
    setPerformanceError('')
    api.performance(itemId)
      .then(({ snapshots, report }) => {
        if (cancelled) return
        setPerformanceSnapshots(snapshots)
        setPerformanceReport(report)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [itemId])

  useEffect(() => {
    if (!itemId) return
    let cancelled = false
    setChannelDrafts([])
    setActiveChannel('')
    setChannelForm(null)
    setChannelError('')
    setChannelExportPath('')
    api.channelDrafts(itemId)
      .then(({ drafts }) => {
        if (cancelled) return
        setChannelDrafts(drafts)
        if (drafts[0]) {
          setActiveChannel(drafts[0].channel)
          setChannelForm(channelDraftForm(drafts[0]))
        }
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [itemId])

  useEffect(() => {
    if (!startedJobId) return
    setBusy(true)
    setArticle('')
    setEngine(startedState?.mock ? 'local-structure' : 'model')
    setJob({
      id: startedJobId,
      itemId: itemId ?? '',
      status: 'running',
      stage: 'queued',
      progress: 0,
      engine: startedState?.mock ? 'local-structure' : 'model',
      degraded: Boolean(startedState?.mock),
      startedAt: new Date().toISOString(),
    })
    stopStream.current?.()
    stopStream.current = api.streamProduction(startedJobId, {
      onJob: next => setJob(next),
      onToken: text => setArticle(previous => previous + text),
      onDone: next => {
        setBusy(false)
        setJob(next)
        setArticle(next.article ?? '')
        setEngine(next.engine)
        setSelectedTitle(next.plan?.title || item?.title || '')
        flash(next.degraded ? degradedNotice(next) : '高质量成稿完成')
      },
      onError: message => {
        setBusy(false)
        flash(message)
      },
    })
    return () => {
      stopStream.current?.()
    }
  }, [startedJobId])

  const item: Item | undefined = snapshot?.state.items.find(row => row.id === itemId)
  const storyboard = useMemo(() => item ? buildStoryboard(item, job, format) : [], [item, job, format])
  const activeStyle = useMemo(() => findStylePreset(styleId), [styleId])
  const coverText = job?.plan?.coverText || concise(item?.title ?? '', 12)
  const titleOptions = job?.plan?.titleOptions ?? []
  const blueprint = job?.plan?.blueprint
  const displayTitle = selectedTitle || job?.plan?.title || item?.title || ''
  const storyboardSeconds = useMemo(
    () => storyboard.reduce((total, row) => total + (Number.parseInt(row.duration, 10) || 0), 0),
    [storyboard],
  )
  const plannedImages = job?.plan?.images ?? []
  const reviewPanel = job?.plan?.reviewPanel
  const repair = job?.plan?.repair
  const density = job?.plan?.quality?.density
  const originalArticle = job?.plan?.originalArticle
  const originalQuality = job?.plan?.originalQuality
  const metrics = job?.plan?.metrics
  const activeChannelDraft = channelDrafts.find(draft => draft.channel === activeChannel) ?? channelDrafts[0]
  const activeChannelProfile = activeChannelDraft
    ? CHANNEL_PROFILES[activeChannelDraft.channel as keyof typeof CHANNEL_PROFILES]
    : undefined
  const channelStale = Boolean(
    channelDrafts.length
    && job?.finishedAt
    && channelDrafts.every(draft => Date.parse(draft.updatedAt) < Date.parse(job.finishedAt!)),
  )
  const channelBlocked = channelDrafts.some(draft => draft.status === 'blocked')
  const performanceChannelOptions = channelDrafts.length
    ? channelDrafts.map(draft => ({ id: draft.channel, label: draft.label }))
    : Object.values(CHANNEL_PROFILES).map(profile => ({ id: profile.id, label: profile.label }))
  const performanceChannelLabel = performanceChannelOptions.find(option => option.id === performanceForm.channel)?.label
    ?? performanceForm.channel
  const outputVisualStyle = job?.plan?.visualStyle ?? visualStyle
  const outputAspectRatio = job?.plan?.aspectRatio ?? aspectRatio
  const outputDuration = job?.plan?.durationSeconds ?? durationSeconds
  const coverKind = visualKind(outputVisualStyle, coverVariant)
  const aiCover = generatedImages.find(image => image.kind === 'cover' && (!job?.id || !image.productionId || image.productionId === job.id))
  const aiImageFor = (index: number) => generatedImages.find(image => (
    image.kind === 'image'
    && image.index === index
    && (!job?.id || !image.productionId || image.productionId === job.id)
  ))
  const activeLocalRuntime = provider?.mode === 'local'
    ? localRuntimes.find(runtime => runtime.id === provider.runtime)
    : undefined
  const currentModelLabel = !provider?.configured
    ? '未配置'
    : provider.mode === 'local'
      ? activeLocalRuntime?.label ?? provider.detail ?? '本机 CLI'
      : provider.model || 'BYOK API'
  const routeRuntime = (id: string) => localRuntimes.find(runtime => runtimeRouteId(runtime.id) === id)
  const routeAvailable = (id: ModelRouteId): boolean => {
    if (id === 'current') return true
    if (id.startsWith('profile:')) {
      return profiles.some(profile => profileRouteId(profile.id) === id && profile.configured)
    }
    const runtime = routeRuntime(id)
    if (!runtime) return false
    if (runtime.id === 'custom') {
      return Boolean(provider?.mode === 'local' && provider.runtime === 'custom' && provider.configured)
    }
    return Boolean(runtime.available || (provider?.mode === 'local' && provider.runtime === runtime.id && provider.configured))
  }
  const routeStatus = (id: ModelRouteId): string => {
    if (id === 'current') return currentModelLabel
    if (id.startsWith('profile:')) {
      const profile = profiles.find(row => profileRouteId(row.id) === id)
      return profile ? `${profile.model}${profile.configured ? '' : ' · 缺 Key'}` : '配档不存在'
    }
    const runtime = routeRuntime(id)
    if (!runtime) return '未检测到'
    if (runtime.id === 'custom') {
      return provider?.mode === 'local' && provider.runtime === 'custom' && provider.configured ? '已保存' : '需先在设置保存'
    }
    if (runtime.needsKey) return '需 Key'
    if (!runtime.installed) return '未安装'
    return runtime.available ? '可用' : '未启动'
  }
  const modelRouteOptions: { id: ModelRouteId; label: string; available: boolean }[] = [
    { id: 'current', label: `当前默认 · ${currentModelLabel}`, available: true },
    ...localRuntimes
      .filter(runtime => runtime.id !== 'multica')
      .map(runtime => ({
        id: runtimeRouteId(runtime.id),
        label: `${runtime.label} · ${routeStatus(runtimeRouteId(runtime.id))}`,
        available: routeAvailable(runtimeRouteId(runtime.id)),
      })),
    ...profiles.map(profile => ({
      id: profileRouteId(profile.id),
      label: `API · ${profile.name} · ${profile.model}`,
      available: profile.configured,
    })),
  ]
  const routeFor = (purpose: ModelPurpose): ModelRouteId => {
    const saved = modelRoutes?.[purpose]
    if (saved && modelRouteOptions.some(option => option.id === saved)) return saved
    // 兼容旧数据：裸运行时 id 转成 runtime: 前缀
    if (saved && !saved.startsWith('runtime:') && !saved.startsWith('profile:')) {
      const migrated = runtimeRouteId(saved)
      if (modelRouteOptions.some(option => option.id === migrated)) return migrated
    }
    return 'current'
  }

  async function chooseRoute(purpose: ModelPurpose, routeId: ModelRouteId) {
    const previous = modelRoutes
    const next = { ...previous, [purpose]: routeId }
    setModelRoutes(next)
    setRouteSaving(purpose)
    try {
      const result = await api.updateSettings({ modelRoutes: next })
      setModelRoutes(result.settings.modelRoutes ?? next)
      const label = purpose === 'outline' ? '构思 / 大纲' : '写稿'
      flash(`${label}已切换为${modelRouteOptions.find(option => option.id === routeId)?.label ?? routeId}`)
    } catch (cause) {
      setModelRoutes(previous)
      flash(cause instanceof ApiError ? cause.message : '模型切换失败')
    } finally {
      setRouteSaving(null)
    }
  }

  async function toggleSkill(skillId: string, enabled: boolean) {
    const next = enabled
      ? [...new Set([...enabledSkills, skillId])]
      : enabledSkills.filter(id => id !== skillId)
    setEnabledSkills(next)
    try {
      const result = await api.updateSettings({ writingSkills: next })
      const skill = BUILTIN_WRITING_SKILLS.find(row => row.id === skillId)
      flash(`${skill?.name ?? 'Skill'} 已${enabled ? '启用' : '关闭'}`)
      void result
    } catch (cause) {
      setEnabledSkills(enabledSkills)
      flash(cause instanceof ApiError ? cause.message : 'Skill 切换失败')
    }
  }

  function flash(text: string) {
    setToast(text)
    window.setTimeout(() => setToast(''), 2600)
  }

  async function generate() {
    if (!item) return
    setBusy(true)
    setArticle('')
    setEngine('')
    setJob(null)
    stopStream.current?.()
    try {
      const started = await api.produce(item.id, {
        format,
        styleId,
        brief,
        angle,
        opening,
        durationSeconds: format === 'script' ? durationSeconds : undefined,
        visualStyle,
        aspectRatio,
        imageCount,
        shotCount,
        skillIds: enabledSkills,
      })
      setJob({
        id: started.jobId,
        itemId: item.id,
        status: 'running',
        stage: 'queued',
        progress: 0,
        engine: started.mock ? 'local-structure' : 'model',
        degraded: started.mock,
        startedAt: new Date().toISOString(),
      })
      stopStream.current = api.streamProduction(started.jobId, {
        onJob: next => setJob(next),
        onToken: text => setArticle(previous => previous + text),
        onDone: next => {
          setBusy(false)
          setJob(next)
          setArticle(next.article ?? '')
          setEngine(next.engine)
          setSelectedTitle(next.plan?.title || item.title)
          flash(next.degraded ? degradedNotice(next) : '高质量成稿完成')
        },
        onError: message => {
          setBusy(false)
          flash(message)
        },
      })
    } catch (cause) {
      flash(cause instanceof ApiError ? cause.message : '生成失败')
      setBusy(false)
    }
  }

  function selectChannelDraft(draft: ChannelDraftRecord) {
    setActiveChannel(draft.channel)
    setChannelForm(channelDraftForm(draft))
  }

  async function generateChannels() {
    if (!itemId) return
    setChannelLoading(true)
    setChannelError('')
    setChannelExportPath('')
    try {
      const { drafts } = await api.generateChannels(itemId)
      setChannelDrafts(drafts)
      if (drafts[0]) selectChannelDraft(drafts[0])
      flash(`已生成 ${drafts.length} 个渠道版`)
    } catch (cause) {
      const message = cause instanceof ApiError ? cause.message : '渠道版生成失败'
      setChannelError(message)
      flash(message)
    } finally {
      setChannelLoading(false)
    }
  }

  async function saveChannelDraft() {
    if (!activeChannelDraft || !channelForm) return
    setChannelSaving(true)
    try {
      const { draft } = await api.updateChannelDraft(activeChannelDraft.id, {
        title: channelForm.title,
        body: channelForm.body,
        cta: channelForm.cta,
        tags: channelForm.tags.split(/[,，\s]+/).map(tag => tag.trim()).filter(Boolean),
      })
      setChannelDrafts(current => current.map(row => row.id === draft.id ? draft : row))
      setChannelForm(channelDraftForm(draft))
      flash(draft.status === 'blocked' ? '已保存，仍有阻塞项需要处理' : '渠道版已保存并通过校验')
    } catch (cause) {
      flash(cause instanceof ApiError ? cause.message : '渠道版保存失败')
    } finally {
      setChannelSaving(false)
    }
  }

  async function copyChannelDraft() {
    if (!activeChannelDraft || !channelForm) return
    const text = [
      channelForm.title,
      '',
      channelForm.body,
      '',
      channelForm.cta,
      channelForm.tags.trim() ? `\n#${channelForm.tags.split(/[,，\s]+/).filter(Boolean).join(' #')}` : '',
    ].join('\n').trim()
    try {
      await navigator.clipboard.writeText(text)
      flash(`${activeChannelDraft.label}渠道版已复制`)
    } catch {
      flash('复制失败，请手动选中文本')
    }
  }

  async function exportChannelPackage() {
    if (!itemId) return
    try {
      const result = await api.exportPackage(itemId)
      setChannelExportPath(result.path)
      flash(`发布包已导出，共 ${result.files.length} 个文件`)
    } catch (cause) {
      flash(cause instanceof ApiError ? cause.message : '发布包导出失败')
    }
  }

  function openPerformanceForm() {
    setPerformanceError('')
    setPerformanceForm(current => {
      const preferred = activeChannelDraft?.channel
      const channel = preferred && performanceChannelOptions.some(option => option.id === preferred)
        ? preferred
        : performanceChannelOptions[0]?.id ?? current.channel
      return { ...current, channel }
    })
    setPerformanceOpen(true)
  }

  async function savePerformance() {
    if (!itemId) return
    setPerformanceBusy(true)
    setPerformanceError('')
    try {
      const { snapshot, report } = await api.savePerformance({
        itemId,
        productionId: job?.id,
        channel: performanceForm.channel,
        label: performanceChannelOptions.find(option => option.id === performanceForm.channel)?.label,
        url: performanceForm.url.trim() || undefined,
        views: Number(performanceForm.views) || 0,
        likes: Number(performanceForm.likes) || 0,
        saves: Number(performanceForm.saves) || 0,
        comments: Number(performanceForm.comments) || 0,
        shares: Number(performanceForm.shares) || 0,
        follows: Number(performanceForm.follows) || 0,
      })
      setPerformanceSnapshots(current => [snapshot, ...current])
      setPerformanceReport(report)
      setPerformanceOpen(false)
      setPerformanceForm(current => ({
        ...EMPTY_PERFORMANCE_FORM,
        channel: current.channel,
      }))
      flash('表现数据已回流')
    } catch (cause) {
      const message = cause instanceof ApiError ? cause.message : '表现数据保存失败'
      setPerformanceError(message)
      flash(message)
    } finally {
      setPerformanceBusy(false)
    }
  }

  async function removePerformanceSnapshot(id: string) {
    if (!itemId) return
    try {
      await api.deletePerformance(id)
      const result = await api.performance(itemId)
      setPerformanceSnapshots(result.snapshots)
      setPerformanceReport(result.report)
      flash('已删除一条回流记录')
    } catch (cause) {
      flash(cause instanceof ApiError ? cause.message : '删除失败')
    }
  }

  async function chooseFormat(next: DraftFormat) {
    if (next === format) return
    const previous = format
    setFormat(next)
      setAspectRatio(next === 'script' ? '16:9' : '4:3')
      if (next === 'script') {
        setShotCount(Math.max(3, Math.min(24, Math.round(durationSeconds / 10))))
      }
    try {
      const result = await api.ops('切换体裁', [{ op: 'set_format', format: next }], 'ui')
      setSnapshot(current => current
        ? { ...current, state: result.state, timeline: [...current.timeline, result.entry] }
        : current)
      flash(next === 'script' ? '已切换为视频脚本，重新成稿后分镜会按脚本同步' : '已切换为文章，重新成稿后按文章结构生成')
    } catch (cause) {
      setFormat(previous)
      flash(cause instanceof ApiError ? cause.message : '体裁切换失败')
    }
  }

  async function chooseStyle(next: string) {
    if (next === styleId) return
    const previous = styleId
    setStyleId(next)
    try {
      const result = await api.ops('切换写作风格', [{ op: 'set_style', id: next }], 'ui')
      setSnapshot(current => current
        ? { ...current, state: result.state, timeline: [...current.timeline, result.entry] }
        : current)
      flash(`写作风格已切换为「${findStylePreset(next).name}」`)
    } catch (cause) {
      setStyleId(previous)
      flash(cause instanceof ApiError ? cause.message : '风格切换失败')
    }
  }

  function chooseDuration(seconds: number) {
    setDurationSeconds(seconds)
    setShotCount(Math.max(3, Math.min(24, Math.round(seconds / 10))))
  }

  async function cancel() {
    if (!job) return
    await api.cancelProduction(job.id).catch(() => undefined)
    stopStream.current?.()
    setBusy(false)
    flash('已取消本次成稿')
  }

  async function markDraft() {
    if (!item) return
    try {
      await api.ops('标记为草稿', [{ op: 'set_status', id: item.id, status: 'draft' }], 'ui')
      flash('已标记为草稿')
      await load()
    } catch (cause) {
      flash(cause instanceof ApiError ? cause.message : '操作失败')
    }
  }

  async function undo() {
    try {
      const result = await api.undo()
      flash(result.ok ? `已回退：${result.label}` : result.reason ?? '无法回退')
      await load()
    } catch (cause) {
      flash(cause instanceof ApiError ? cause.message : '回退失败')
    }
  }

  function draftBody(): string {
    const value = article || job?.article || ''
    return value.replace(/^#\s+.+\n+/, '').trim()
  }

  async function copyDraft() {
    const body = draftBody() || item?.body || ''
    const text = `# ${displayTitle}\n\n${body}`
    try {
      await navigator.clipboard.writeText(text)
      flash('成稿已复制')
    } catch {
      const area = document.createElement('textarea')
      area.value = text
      document.body.appendChild(area)
      area.select()
      document.execCommand('copy')
      area.remove()
      flash('成稿已复制')
    }
  }

  function downloadDraft() {
    const body = draftBody() || item?.body || ''
    const blob = new Blob([`# ${displayTitle}\n\n${body}\n`], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `${displayTitle.replace(/[\\/:*?"<>|]+/g, '-').slice(0, 60) || '成稿'}.md`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  async function downloadArt(kind: string, value: string, filenameBase: string, format: 'png' | 'svg') {
    const [width, height] = coverDimensions(outputAspectRatio)
    const lines = wrapCoverText(value)
    const fontSize = Math.round(width * (outputAspectRatio === '3:4' ? 0.075 : 0.064))
    const lineHeight = Math.round(fontSize * 1.22)
    const padding = Math.round(width * 0.058)
    const text = lines.map((line, index) => (
      `<text x="${padding}" y="${height - padding - (lines.length - 1 - index) * lineHeight}" `
      + `font-family="Songti SC, Noto Serif SC, serif" font-size="${fontSize}" font-weight="600" `
      + `letter-spacing="-0.02em" fill="#ffffff">${escapeXml(line)}</text>`
    )).join('')
    const art = coverSvg(kind).replace('<svg ', '<svg width="100%" height="100%" ')
    const svg = [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
      art,
      '<defs><linearGradient id="coverShade" x1="0" y1="0" x2="0" y2="1">',
      '<stop offset=".38" stop-color="#080a0e" stop-opacity="0"/>',
      '<stop offset="1" stop-color="#080a0e" stop-opacity=".78"/>',
      '</linearGradient></defs>',
      '<rect width="100%" height="100%" fill="url(#coverShade)"/>',
      text,
      '</svg>',
    ].join('')
    const filename = `${safeFilename(filenameBase)}.${format}`
    if (format === 'svg') {
      const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }))
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = filename
      anchor.click()
      URL.revokeObjectURL(url)
      flash(`${format.toUpperCase()} 已下载`)
      return
    }
    try {
      const image = new Image()
      const source = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }))
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve()
        image.onerror = () => reject(new Error('封面渲染失败'))
        image.src = source
      })
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const context = canvas.getContext('2d')
      if (!context) throw new Error('当前环境不支持导出图片')
      context.drawImage(image, 0, 0, width, height)
      URL.revokeObjectURL(source)
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'))
      if (!blob) throw new Error('封面导出失败')
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = filename
      anchor.click()
      URL.revokeObjectURL(url)
      flash(`${format.toUpperCase()} 已下载`)
    } catch (cause) {
      flash(cause instanceof Error ? cause.message : '图片导出失败')
    }
  }

  async function downloadCover(format: 'png' | 'svg') {
    await downloadArt(coverKind, coverText, `${safeFilename(displayTitle)}-封面`, format)
  }

  async function generateAiImage(kind: 'cover' | 'image', index?: number) {
    if (!itemId) return
    if (!imageProvider?.configured) {
      setImageError('请先在设置 → 模型连接配置图片模型（Base URL / 模型 / Key）')
      return
    }
    const prompt = kind === 'cover'
      ? [
          `Editorial cover background for a Chinese social media article titled "${displayTitle}".`,
          blueprint?.strategy.coreInsight ? `Core idea: ${blueprint.strategy.coreInsight}.` : '',
          `Visual style: ${outputVisualStyle}. Aspect ratio: ${outputAspectRatio}.`,
          'No text, no letters, no watermark, no logo.',
        ].filter(Boolean).join(' ')
      : (() => {
          const image = plannedImages[index ?? 0]
          if (!image) return ''
          return [
            image.prompt || image.caption,
            `Visual style: ${outputVisualStyle}. Aspect ratio: ${outputAspectRatio}.`,
            'No text, no letters, no watermark, no logo.',
          ].join(' ')
        })()
    if (!prompt.trim()) {
      setImageError('这条内容还没有可用的画面提示')
      return
    }
    const busyKey = kind === 'cover' ? 'cover' : `image-${index ?? 0}`
    setImageBusy(busyKey)
    setImageError('')
    try {
      const result = await api.generateImage({
        itemId,
        productionId: job?.id,
        kind,
        ...(kind === 'image' ? { index: index ?? 0 } : {}),
        prompt,
        caption: kind === 'cover' ? coverText : plannedImages[index ?? 0]?.caption,
        aspectRatio: outputAspectRatio,
      })
      setGeneratedImages(current => [result.image, ...current])
      flash(kind === 'cover' ? 'AI 封面已生成' : 'AI 配图已生成')
    } catch (cause) {
      const message = cause instanceof ApiError ? cause.message : 'AI 图片生成失败'
      setImageError(message)
      flash(message)
    } finally {
      setImageBusy(null)
    }
  }

  if (!item) {
    return (
      <div className="page-inner">
        <div className="page-head">
          <div>
            <div className="eyebrow">写稿台 · Studio</div>
            <h1>找不到这条内容。</h1>
            <p className="lead">它可能已被删除，或链接不属于当前本机数据。</p>
          </div>
        </div>
        <button className="btn btn-primary" type="button" onClick={() => navigate('/content')}>回到内容</button>
      </div>
    )
  }

  const status = STATUS_LABEL[item.status] ?? item.status
  const draft = article || job?.article || ''
  const hasDraft = Boolean(draft.trim())
  const wordCount = draft.replace(/\s+/g, '').length
  const titleCandidates = [...new Set([
    ...(blueprint?.titles.map(candidate => candidate.text) ?? []),
    ...titleOptions,
  ].filter(Boolean))].slice(0, 5)
  const titleMechanisms = new Map(blueprint?.titles.map(candidate => [candidate.text, candidate.mechanism]) ?? [])
  const progressLabel = !job
    ? ''
    : job.stage === 'queued'
      ? '正在理解素材'
      : job.stage === 'fact'
        ? '整理事实、大纲和标题'
        : job.stage === 'style'
          ? '正在写成可以直接发的稿'
          : job.stage === 'review'
            ? '终审正在修掉空话、重复和 AI 腔'
            : job.stage === 'failed'
              ? '生成失败'
              : '成稿完成'

  return (
    <>
      <div className="docbar studio2-top">
        <button className="icon-btn" type="button" onClick={() => navigate('/content')} aria-label="返回内容列表">
          <Icon name="chevron-left" size={15} />
        </button>
        <div className="grow">
          <div className="row" style={{ gap: 7 }}>
            <h1>内容生产</h1>
            <span className="badge badge--accent"><i className="bd" />{status}</span>
            <span className="mono" style={{ color: 'var(--ink-4)' }}>已保存 · {new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}</span>
          </div>
          <div className="row" style={{ marginTop: 2, gap: 9 }}>
            <span className="mono" style={{ color: 'var(--ink-4)' }}>{item.id} · {item.platform ?? '渠道待定'} · {format === 'script' ? '视频脚本' : '图文文章'}</span>
          </div>
        </div>
        <div className="row" style={{ gap: 6 }}>
          {busy ? <button className="btn btn-ghost btn-sm" type="button" onClick={() => void cancel()}>取消</button> : null}
          <button className="btn btn-secondary btn-sm" type="button" onClick={() => void markDraft()}>
            标记草稿<Icon name="check" size={12} />
          </button>
          <button className="btn btn-primary btn-sm" type="button" onClick={() => void generate()} disabled={busy}>
            <Icon name="spark" size={12} />
            {busy ? '生成中…' : hasDraft ? '重新成稿' : '生成成稿'}
          </button>
        </div>
      </div>

      <div className="studio-lite">
        <aside className="studio-lite-side" aria-label="创作设置">
          <section className="studio-panel">
            <div className="studio-panel-hd">
              <span>这次要写什么</span>
              <span className="mono">自动保存</span>
            </div>
            <div className="studio-material">
              <b>{item.title}</b>
              <p>{item.body || '还没有补充素材。可以直接写生成要求，模型会按标题先出稿。'}</p>
            </div>

            <div className="studio-field">
              <label>体裁</label>
              <span className="seg studio-format-sw" role="group" aria-label="体裁">
                <button type="button" aria-pressed={format === 'article'} onClick={() => void chooseFormat('article')}>文章</button>
                <button type="button" aria-pressed={format === 'script'} onClick={() => void chooseFormat('script')}>视频脚本</button>
              </span>
            </div>

            <div className="studio-field">
              <label htmlFor="studio-style">写作风格</label>
              <select
                className="select select--sm"
                id="studio-style"
                value={styleId}
                onChange={event => void chooseStyle(event.target.value)}
              >
                {STYLE_PRESETS.map(style => (
                  <option value={style.id} key={style.id}>{style.name} · {style.tone}</option>
                ))}
              </select>
            </div>

            <div className="studio-field">
              <label>执行模型</label>
              <div className="studio-model-grid">
                <label>
                  <span>构思 / 大纲</span>
                  <select
                    className="select select--sm"
                    value={routeFor('outline')}
                    disabled={routeSaving !== null}
                    onChange={event => void chooseRoute('outline', event.target.value as ModelRouteId)}
                  >
                    {modelRouteOptions.map(option => (
                      <option value={option.id} key={option.id} disabled={!option.available}>{option.label}</option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>写稿</span>
                  <select
                    className="select select--sm"
                    value={routeFor('write')}
                    disabled={routeSaving !== null}
                    onChange={event => void chooseRoute('write', event.target.value as ModelRouteId)}
                  >
                    {modelRouteOptions.map(option => (
                      <option value={option.id} key={option.id} disabled={!option.available}>{option.label}</option>
                    ))}
                  </select>
                </label>
              </div>
              <span className="hint">与设置页用途绑定同步；本机 CLI 与 BYOK 都使用你自己的账号或额度。</span>
            </div>

            <div className="studio-field studio-skills">
              <button className="studio-skills-hd" type="button" aria-expanded={skillPanelOpen} onClick={() => setSkillPanelOpen(value => !value)}>
                <span>写作 Skill</span>
                <span className="mono">{enabledSkills.filter(id => BUILTIN_WRITING_SKILLS.some(skill => skill.id === id && skill.appliesTo.includes(format))).length} 个启用</span>
                <Icon name="chevron-down" size={12} />
              </button>
              <div className="studio-skill-chips">
                {BUILTIN_WRITING_SKILLS.filter(skill => skill.appliesTo.includes(format)).map(skill => {
                  const active = enabledSkills.includes(skill.id)
                  return (
                    <button
                      className={`studio-skill-chip${active ? ' is-on' : ''}`}
                      type="button"
                      key={skill.id}
                      aria-pressed={active}
                      title={`${WRITING_SKILL_CATEGORY_LABEL[skill.category]} · ${skill.description}`}
                      onClick={() => void toggleSkill(skill.id, !active)}
                    >
                      <span className="studio-skill-cat">{WRITING_SKILL_CATEGORY_LABEL[skill.category]}</span>
                      {skill.name}
                    </button>
                  )
                })}
              </div>
              {skillPanelOpen ? (
                <div className="studio-skill-list">
                  {BUILTIN_WRITING_SKILLS.filter(skill => skill.appliesTo.includes(format)).map(skill => {
                    const active = enabledSkills.includes(skill.id)
                    return (
                      <label className="studio-skill-row" key={skill.id}>
                        <input type="checkbox" checked={active} onChange={event => void toggleSkill(skill.id, event.target.checked)} />
                        <span>
                          <b>{skill.name}</b>
                          <small>{skill.description}</small>
                        </span>
                      </label>
                    )
                  })}
                </div>
              ) : null}
            </div>

            <div className="studio-field">
              <label htmlFor="studio-angle">切入角度和重点</label>
              <textarea
                className="textarea studio-brief"
                id="studio-angle"
                rows={4}
                value={angle}
                onChange={event => setAngle(event.target.value)}
                placeholder="写给谁、从什么角度写、必须讲到哪几个点。例如：写给怕选错工具的创作者，核心观点是别只看排行榜。"
              />
              <span className="hint">这段会同时影响大纲、事实筛选和正文取舍。</span>
            </div>

            {format === 'script' ? (
              <div className="studio-field">
                <label>脚本时长</label>
                <div className="studio-duration">
                  {[
                    { seconds: 30, label: '30 秒' },
                    { seconds: 60, label: '1 分钟' },
                    { seconds: 120, label: '2 分钟' },
                    { seconds: 180, label: '3 分钟' },
                  ].map(option => (
                    <button
                      type="button"
                      key={option.seconds}
                      className={durationSeconds === option.seconds ? 'is-on' : ''}
                      aria-pressed={durationSeconds === option.seconds}
                      onClick={() => chooseDuration(option.seconds)}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
                <span className="hint">约 {Math.round(durationSeconds * 7.5)} 字口播 · 自动规划 {shotCount} 镜。时长越长，案例和细节越充分。</span>
              </div>
            ) : null}

            <div className="studio-field">
              <label htmlFor="studio-opening">开头第一句 <span className="studio-optional">选填</span></label>
              <textarea
                className="textarea studio-opening"
                id="studio-opening"
                rows={2}
                value={opening}
                onChange={event => setOpening(event.target.value)}
                placeholder={format === 'script' ? '写下视频第一句口播，例如：我以前旅行前，会把攻略做到凌晨两点。' : '写下文章导语第一句。留空则由模型决定。'}
              />
            </div>

            <div className="studio-field">
              <label>画面与配图</label>
              <div className="studio-visual-settings">
                <div>
                  <span>画幅</span>
                  <div className="studio-ratio-row">
                    {(['16:9', '4:3', '3:4'] as const).map(ratio => (
                      <button
                        type="button"
                        key={ratio}
                        className={aspectRatio === ratio ? 'is-on' : ''}
                        aria-pressed={aspectRatio === ratio}
                        onClick={() => setAspectRatio(ratio)}
                      >
                        {ratio}
                      </button>
                    ))}
                  </div>
                </div>
                <label>
                  <span>视觉风格</span>
                  <select className="select select--sm" value={visualStyle} onChange={event => setVisualStyle(event.target.value)}>
                    {['极简线稿', '编辑摄影', '信息图', '水墨'].map(style => <option value={style} key={style}>{style}</option>)}
                  </select>
                </label>
                <label>
                  <span>配图数量</span>
                  <select className="select select--sm" value={imageCount} onChange={event => setImageCount(Number(event.target.value))}>
                    {[0, 1, 2, 3, 4, 5, 6].map(value => <option value={value} key={value}>{value} 张</option>)}
                  </select>
                </label>
              </div>
              <span className="hint">封面与配图会按正文内容、画幅和视觉风格在本地生成，不依赖额外图片模型。</span>
            </div>

            <div className="studio-field">
              <label htmlFor="studio-brief">额外要求 <span className="studio-optional">选填</span></label>
              <textarea
                className="textarea studio-brief"
                id="studio-brief"
                rows={3}
                value={brief}
                onChange={event => setBrief(event.target.value)}
                placeholder="例如：少讲概念，多讲具体场景；结尾不要口号，只给一个行动。"
              />
            </div>

            <button className="btn btn-primary studio-generate" type="button" onClick={() => void generate()} disabled={busy}>
              <Icon name="spark" size={13} />
              {busy ? '正在成稿…' : hasDraft ? '重新成稿' : '生成成稿'}
            </button>

            {job ? (
              <div className="studio-progress">
                <div className="studio-progress-top">
                  <b>{progressLabel}</b>
                  <span className="mono">{job.progress}%</span>
                </div>
                <div className="studio-progress-bar"><i style={{ width: `${job.progress}%` }} /></div>
                <p>
                  {job.error
                    ? job.error
                    : job.degraded
                      ? degradedNotice(job)
                      : `引擎 ${job.engine || engine} · 使用你配置的模型`}
                </p>
                {busy ? <button className="btn-link" type="button" onClick={() => void cancel()}>取消这次生成</button> : null}
              </div>
            ) : null}
          </section>

          <section className="studio-panel studio-tip">
            <span className="studio-tip-k">写完就能用</span>
            <b>少一点设置，多一点好稿子。</b>
            <p>当前风格：{activeStyle.name}。要换语气就在上方「写作风格」里切换；写作 Skill 会按体裁自动匹配。</p>
            <button className="btn-link" type="button" onClick={() => navigate('/settings')}>管理写作 Skill</button>
          </section>
        </aside>

        <section className="studio-lite-main" aria-label="成稿">
          <div className="studio-output-hd">
            <div>
              <h2>成稿</h2>
              <span className="badge badge--line">{format === 'script' ? '视频脚本' : '文章'}</span>
              {hasDraft ? <span className="mono">{wordCount} 字{format === 'script' ? ` · ${storyboard.length} 镜 · ${storyboardSeconds} 秒` : ''}</span> : null}
            </div>
            <div className="studio-output-actions">
              <button className="btn btn-ghost btn-sm" type="button" onClick={() => void copyDraft()} disabled={!hasDraft}>
                <Icon name="copy" size={12} />复制
              </button>
              <button className="btn btn-ghost btn-sm" type="button" onClick={downloadDraft} disabled={!hasDraft}>
                <Icon name="folder" size={12} />下载 .md
              </button>
            </div>
          </div>

          {hasDraft ? (
            <div className="studio-result">
              <section className="studio-result-summary">
                <div className="studio-result-copy">
                  <div className="studio-result-kicker">
                    <span className="badge badge--line">{format === 'script' ? '视频脚本' : '图文文章'}</span>
                    <span className="mono">{wordCount} 字</span>
                    {job?.plan?.quality ? (
                      <span
                        className="badge badge--line"
                        title={job.plan.quality.issues.map(issue => issue.message).join('\n') || '本地质量检查通过'}
                      >
                        质量 {job.plan.quality.score}
                      </span>
                    ) : null}
                    {format === 'script'
                      ? <><span className="dot-sep" /><span className="mono">{storyboard.length} 镜 · 约 {storyboardSeconds} 秒</span></>
                      : <><span className="dot-sep" /><span className="mono">{plannedImages.length} 张配图</span></>}
                  </div>
                  <h1
                    className="studio-result-title"
                    contentEditable
                    suppressContentEditableWarning
                    spellCheck={false}
                    onBlur={event => {
                      const next = event.currentTarget.textContent?.replace(/\s+/g, ' ').trim()
                      if (next) setSelectedTitle(next)
                    }}
                  >{displayTitle}</h1>
                  <div className="studio-result-meta">
                    <span>{activeStyle.name}</span>
                    <span className="dot-sep" />
                    <span>{outputVisualStyle} · {outputAspectRatio}</span>
                    {format === 'script' ? <><span className="dot-sep" /><span>目标 {outputDuration} 秒</span></> : null}
                    {job?.engine ? <><span className="dot-sep" /><span>{job.engine}</span></> : null}
                  </div>
                  {reviewPanel || density ? (
                    <div className="studio-review-panel">
                      <div className="studio-review-head">
                        <b>审稿面板</b>
                        {reviewPanel ? (
                          <span className={reviewPanel.passed ? 'is-pass' : 'is-warn'}>
                            {reviewPanel.passed ? '全部通过' : `${reviewPanel.score} 分 · 待改`}
                          </span>
                        ) : null}
                        {density ? <span>密度 {density.score}/10</span> : null}
                        {repair ? <span>定向修复 {repair.applied} 处{repair.rounds && repair.rounds > 1 ? ` · ${repair.rounds} 轮` : ''}</span> : null}
                        {metrics?.panelAttempts ? <span>审稿 {metrics.panelAttempts} 次</span> : null}
                        {metrics?.totalMs ? <span>{Math.max(1, Math.round(metrics.totalMs / 1000))}s</span> : null}
                        {metrics?.panelFailed ? <span className="is-warn">审稿降级</span> : null}
                      </div>
                      {reviewPanel ? (
                        <div className="studio-review-judges">
                          {reviewPanel.judges.map(judge => (
                            <span
                              key={judge.id}
                              className={`studio-review-judge is-${judge.verdict}`}
                              title={[...judge.issues, ...judge.rewriteBrief].join('\n') || '通过'}
                            >
                              <b>{judge.label}</b>
                              <em>{judge.score}</em>
                            </span>
                          ))}
                        </div>
                      ) : null}
                      {density ? (
                        <p>
                          新信息 {Math.round(density.newInfoRatio * 100)}%
                          <span className="dot-sep" />
                          重复 {Math.round(density.repeatedIdeaRatio * 100)}%
                          {density.charsPerSecond ? <><span className="dot-sep" />{density.charsPerSecond} 字/秒</> : null}
                          {density.notes.length ? <><span className="dot-sep" />{density.notes.join('；')}</> : null}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                  {titleCandidates.length > 1 ? (
                    <details className="studio-title-picks">
                      <summary>换标题<span className="mono">{titleCandidates.length} 个候选</span></summary>
                      <div>
                        {titleCandidates.map((title, index) => (
                          <button
                            type="button"
                            className={displayTitle === title ? 'is-on' : ''}
                            key={`${title}-${index}`}
                            onClick={() => setSelectedTitle(title)}
                          >
                            <span className="mono">{String(index + 1).padStart(2, '0')}</span>
                            <span className="studio-title-text">{title}</span>
                            {titleMechanisms.get(title) ? <em className="studio-title-mechanism">{titleMechanisms.get(title)}</em> : null}
                          </button>
                        ))}
                      </div>
                    </details>
                  ) : null}
                </div>

                <div className="studio-result-collage">
                  <div
                    className={`studio-cover-large ratio-${outputAspectRatio.replace(':', '-')}`}
                  >
                    {aiCover ? <img className="studio-ai-cover" src={aiCover.url} alt={coverText} /> : <CoverArt kind={coverKind} />}
                    <span>封面</span>
                    <div className="studio-cover-tools">
                      <button type="button" onClick={() => void generateAiImage('cover')} disabled={imageBusy === 'cover'}>
                        {imageBusy === 'cover' ? '生成中…' : 'AI 生图'}
                      </button>
                      <button type="button" onClick={() => setCoverVariant(current => current + 1)}>换一版</button>
                      <button type="button" onClick={() => void downloadCover('png')}>PNG</button>
                      <button type="button" onClick={() => void downloadCover('svg')}>SVG</button>
                    </div>
                    <b>{coverText}</b>
                  </div>
                  {plannedImages.slice(0, 2).map((image, index) => (
                    <div className="studio-collage-image" key={`${image.caption}-${index}`}>
                      <CoverArt kind={visualKind(outputVisualStyle, index + 1)} />
                      <span>{image.caption}</span>
                    </div>
                  ))}
                </div>
              </section>

              {imageError ? (
                <p className="studio-image-error">
                  {imageError}
                  <button className="btn-link" type="button" onClick={() => navigate('/settings')}>去配置</button>
                </p>
              ) : null}

              {blueprint ? (
                <details className="studio-blueprint">
                  <summary>
                    <b>内容骨架</b>
                    <span>{blueprint.sections.length} 段 · {blueprint.claims.length} 条依据 · {blueprint.titles.length} 个标题</span>
                    <span className={blueprint.evidenceGaps.length ? 'is-warn' : ''}>
                      {blueprint.evidenceGaps.length ? `${blueprint.evidenceGaps.length} 个待补证据` : '证据已标注'}
                    </span>
                  </summary>
                  <div className="studio-blueprint-body">
                    <div className="studio-blueprint-strategy">
                      <span className="mono">核心判断</span>
                      <p>{blueprint.strategy.coreInsight}</p>
                      <div>
                        <span>承诺 · {blueprint.strategy.corePromise}</span>
                        {blueprint.strategy.counterpoint ? <span>边界 · {blueprint.strategy.counterpoint}</span> : null}
                      </div>
                    </div>
                    <div className="studio-blueprint-sections">
                      {blueprint.sections.map(section => (
                        <article key={section.id} className={`is-${section.role}`}>
                          <header>
                            <b>{BLUEPRINT_ROLE_LABEL[section.role] ?? section.role}</b>
                            <span className="mono">{section.id}</span>
                          </header>
                          <h3>{section.heading}</h3>
                          <p>{section.newInformation}</p>
                          <footer>
                            {section.claimIds.map(id => <span className="mono" key={id}>{id}</span>)}
                            {section.targetChars ? <span className="mono">{section.targetChars} 字</span> : null}
                            {section.targetSeconds ? <span className="mono">{section.targetSeconds} 秒</span> : null}
                          </footer>
                        </article>
                      ))}
                    </div>
                    <div className="studio-blueprint-grid">
                      <section>
                        <header>证据卡<span className="mono">{blueprint.claims.length}</span></header>
                        <div className="studio-blueprint-claims">
                          {blueprint.claims.map(claim => (
                            <article key={claim.id}>
                              <span className={`studio-claim-type is-${claim.type}`}>{CLAIM_TYPE_LABEL[claim.type] ?? claim.type}</span>
                              <b className="mono">{claim.id}</b>
                              <p>{claim.text}</p>
                              <em>{claim.verified ? '来源已标注' : '待核对来源'} · {CLAIM_CONFIDENCE_LABEL[claim.confidence] ?? claim.confidence}</em>
                            </article>
                          ))}
                        </div>
                      </section>
                      <section>
                        <header>标题 / 钩子 / CTA<span className="mono">{blueprint.titles.length + blueprint.hooks.length + blueprint.ctas.length}</span></header>
                        <div className="studio-blueprint-lines">
                          {blueprint.titles.map((candidate, index) => (
                            <p key={`title-${candidate.text}-${index}`}><span className="mono">标题</span>{candidate.text}<em>{candidate.mechanism}</em></p>
                          ))}
                          {blueprint.hooks.map((candidate, index) => (
                            <p key={`hook-${candidate.text}-${index}`}><span className="mono">钩子</span>{candidate.text}<em>{candidate.mechanism}</em></p>
                          ))}
                          {blueprint.ctas.map((candidate, index) => (
                            <p key={`cta-${candidate.text}-${index}`}><span className="mono">行动</span>{candidate.text}<em>{candidate.mechanism}</em></p>
                          ))}
                        </div>
                      </section>
                    </div>
                    {blueprint.evidenceGaps.length ? (
                      <div className="studio-blueprint-gaps">
                        <b>待补证据</b>
                        {blueprint.evidenceGaps.map((gap, index) => <span key={`${gap}-${index}`}>{gap}</span>)}
                      </div>
                    ) : null}
                  </div>
                </details>
              ) : null}

              {originalArticle && originalArticle !== draft ? (
                <details className="studio-version-compare">
                  <summary>
                    版本对比
                    <span>
                      初稿 {originalQuality?.score ?? '—'} → 终稿 {job?.plan?.quality?.score ?? '—'}
                      {metrics?.repairApplied ? ` · 修复 ${metrics.repairApplied} 处` : ''}
                      {metrics?.repairRounds && metrics.repairRounds > 1 ? ` · ${metrics.repairRounds} 轮` : ''}
                    </span>
                  </summary>
                  <div className="studio-compare-grid">
                    <article>
                      <header>初稿</header>
                      <div className="studio-prose studio-prose--clean">{renderProse(originalArticle)}</div>
                    </article>
                    <article>
                      <header>终稿</header>
                      <div className="studio-prose studio-prose--clean">{renderProse(draft)}</div>
                    </article>
                  </div>
                </details>
              ) : null}

              <div className={`studio-result-grid ${format === 'script' ? 'has-storyboard' : 'has-images'}`}>
                <article className="studio-doc-card">
                  <header>
                    <b>{format === 'script' ? '脚本' : '文章'}</b>
                    <span className="mono">{activeStyle.name} · {wordCount} 字</span>
                  </header>
                  <div className="studio-prose studio-prose--clean">{renderProse(draft)}</div>
                </article>

                {format === 'script' ? (
                  <aside className="studio-story-card">
                    <header>
                      <b>分镜头脚本</b>
                      <span className="mono">约 {storyboardSeconds} 秒 · {storyboard.length} 镜</span>
                    </header>
                    <div className="studio-shot-grid">
                      {storyboard.map((row, index) => (
                        <article className="studio-shot" key={row.no}>
                          <div className="studio-shot-art"><CoverArt kind={visualKind(outputVisualStyle, index + 1)} /></div>
                          <span className="mono">{row.no} · {row.duration}</span>
                          <p>{row.subtitle}</p>
                          <small>{row.visual}</small>
                        </article>
                      ))}
                    </div>
                  </aside>
                ) : (
                  <aside className="studio-image-card">
                    <header>
                      <b>配图</b>
                      <span className="mono">{plannedImages.length} 张 · {outputAspectRatio}</span>
                    </header>
                    {plannedImages.length ? plannedImages.map((image, index) => (
                      <article className="studio-image-item" key={`${image.caption}-${index}`}>
                        <div className="studio-image-art">
                          {aiImageFor(index)
                            ? <img className="studio-ai-image" src={aiImageFor(index)!.url} alt={image.caption} />
                            : <CoverArt kind={visualKind(outputVisualStyle, index)} />}
                        </div>
                        <div>
                          <b>{image.caption}</b>
                          <span>{image.anchor ? `放在「${image.anchor}」后` : '按正文节奏插入'}</span>
                          <button
                            className="btn-link studio-image-download"
                            type="button"
                            onClick={() => void generateAiImage('image', index)}
                            disabled={imageBusy === `image-${index}`}
                          >
                            {imageBusy === `image-${index}` ? '生成中…' : 'AI 生图'}
                          </button>
                          <button
                            className="btn-link studio-image-download"
                            type="button"
                            onClick={() => void downloadArt(visualKind(outputVisualStyle, index), image.caption, `${displayTitle}-配图-${index + 1}`, 'png')}
                          >
                            下载 PNG
                          </button>
                        </div>
                      </article>
                    )) : <p className="studio-side-empty">这次没有规划配图，可以调高“配图数量”后重新成稿。</p>}
                  </aside>
                )}
              </div>

              <section className="studio-channels">
                <header className="studio-channels-hd">
                  <div>
                    <b>一稿多发</b>
                    <span>母稿只写一次，按平台规则派生 6 个渠道版。</span>
                  </div>
                  <div className="studio-channels-actions">
                    {channelDrafts.length ? (
                      <>
                        <button className="btn btn-sm" type="button" onClick={() => void generateChannels()} disabled={channelLoading}>
                          <Icon name="refresh" size={12} />{channelLoading ? '派生中…' : '重新派生'}
                        </button>
                        <button
                          className="btn btn-primary btn-sm"
                          type="button"
                          onClick={() => void exportChannelPackage()}
                          disabled={channelBlocked || channelLoading}
                          title={channelBlocked ? '先处理阻塞项再导出' : '导出母稿、渠道版、清单与校验文件'}
                        >
                          <Icon name="download" size={12} />导出发布包
                        </button>
                      </>
                    ) : null}
                  </div>
                </header>
                {channelStale ? (
                  <div className="studio-channel-stale">
                    <span>母稿已更新，渠道版可能过期。</span>
                    <button className="btn-link" type="button" onClick={() => void generateChannels()}>重新派生</button>
                  </div>
                ) : null}
                {channelError ? <p className="studio-channel-error">{channelError}</p> : null}
                {channelExportPath ? <p className="studio-channel-export"><Icon name="folder" size={12} />{channelExportPath}</p> : null}
                {channelLoading ? (
                  <div className="studio-channel-loading">
                    <span className="studio-loader" />
                    <div><b>正在派生 6 个渠道版</b><p>每个平台单独改写、校验，不复制同一篇稿。</p></div>
                  </div>
                ) : channelDrafts.length ? (
                  <div className="studio-channel-layout">
                    <div className="studio-channel-list">
                      {channelDrafts.map(draft => {
                        const blocking = draft.checkResult.filter(issue => issue.level === 'block').length
                        return (
                          <button
                            type="button"
                            className={`studio-channel-tab ${activeChannelDraft?.channel === draft.channel ? 'is-on' : ''} ${draft.status === 'blocked' ? 'is-blocked' : ''}`}
                            key={draft.id}
                            onClick={() => selectChannelDraft(draft)}
                          >
                            <span className="studio-channel-tab-hd">
                              <b>{draft.label}</b>
                              <em>{draft.status === 'blocked' ? `${blocking} 项阻塞` : draft.status === 'checked' ? '通过' : '草稿'}</em>
                            </span>
                            <span className="studio-channel-tab-title">{draft.title}</span>
                            <small>{draft.body.replace(/\s+/g, ' ').slice(0, 54)}</small>
                          </button>
                        )
                      })}
                    </div>
                    {activeChannelDraft && channelForm ? (
                      <div className="studio-channel-editor">
                        <header>
                          <div>
                            <b>{activeChannelDraft.label}</b>
                            <span>{activeChannelDraft.engine}{activeChannelDraft.degraded ? ' · 结构降级' : ''}</span>
                          </div>
                          <div className="studio-channel-editor-actions">
                            <button className="btn-link" type="button" onClick={() => void copyChannelDraft()}>复制</button>
                            <button className="btn btn-primary btn-sm" type="button" onClick={() => void saveChannelDraft()} disabled={channelSaving}>
                              {channelSaving ? '保存中…' : '保存并校验'}
                            </button>
                          </div>
                        </header>
                        <label className="studio-channel-field">
                          <span>标题<em>{channelForm.title.length}/{activeChannelProfile?.titleMax ?? '—'}</em></span>
                          <input value={channelForm.title} onChange={event => setChannelForm({ ...channelForm, title: event.target.value })} />
                        </label>
                        <label className="studio-channel-field">
                          <span>正文<em>{channelForm.body.replace(/\s+/g, '').length} 字</em></span>
                          <textarea rows={11} value={channelForm.body} onChange={event => setChannelForm({ ...channelForm, body: event.target.value })} />
                        </label>
                        <div className="studio-channel-field-row">
                          <label className="studio-channel-field">
                            <span>CTA</span>
                            <input value={channelForm.cta} onChange={event => setChannelForm({ ...channelForm, cta: event.target.value })} />
                          </label>
                          <label className="studio-channel-field">
                            <span>标签<em>逗号分隔</em></span>
                            <input value={channelForm.tags} onChange={event => setChannelForm({ ...channelForm, tags: event.target.value })} />
                          </label>
                        </div>
                        <div className={`studio-channel-check is-${activeChannelDraft.status}`}>
                          <header>
                            平台校验
                            <span>
                              {activeChannelDraft.checkResult.filter(issue => issue.level === 'block').length} 阻塞
                              {' · '}
                              {activeChannelDraft.checkResult.filter(issue => issue.level === 'warn').length} 提醒
                            </span>
                          </header>
                          {activeChannelDraft.checkResult.length ? activeChannelDraft.checkResult.map((issue, index) => (
                            <p key={`${issue.code}-${index}`} className={`is-${issue.level}`}>
                              <b>{issue.level === 'block' ? '阻塞' : issue.level === 'warn' ? '提醒' : '通过'}</b>
                              {issue.message}
                            </p>
                          )) : (
                            <p className="is-ok"><b>通过</b>标题、正文、外链、标签与 CTA 都符合平台规则。</p>
                          )}
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <div className="studio-channel-empty">
                    <div>
                      <b>母稿已经可用，下一步按平台分发。</b>
                      <p>小红书、抖音、视频号、公众号、B站、知乎一次生成；每个版本会单独校验标题长度、外链、标签和 CTA。</p>
                    </div>
                    <button className="btn btn-primary" type="button" onClick={() => void generateChannels()}>
                      <Icon name="send" size={13} />生成 6 个渠道版
                    </button>
                  </div>
                )}
              </section>

              <section className="studio-performance">
                <header className="studio-performance-hd">
                  <div>
                    <b>表现回流</b>
                    <span>发布后回填平台累计数据，用真实表现校准下一轮选题、标题和渠道。</span>
                  </div>
                  {performanceReport?.snapshotCount ? (
                    <button className="btn btn-sm" type="button" onClick={openPerformanceForm}>
                      <Icon name="chart" size={12} />回填数据
                    </button>
                  ) : null}
                </header>
                {performanceError ? <p className="studio-performance-error">{performanceError}</p> : null}
                {performanceOpen ? (
                  <div className="studio-performance-form">
                    <header>
                      <b>回填 {performanceChannelLabel}</b>
                      <button className="btn-link" type="button" onClick={() => setPerformanceOpen(false)}>收起</button>
                    </header>
                    <div className="studio-performance-form-row">
                      <label className="studio-channel-field">
                        <span>渠道</span>
                        <select value={performanceForm.channel} onChange={event => setPerformanceForm({ ...performanceForm, channel: event.target.value })}>
                          {performanceChannelOptions.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
                        </select>
                      </label>
                      <label className="studio-channel-field">
                        <span>发布链接<em>选填</em></span>
                        <input value={performanceForm.url} onChange={event => setPerformanceForm({ ...performanceForm, url: event.target.value })} placeholder="https://" />
                      </label>
                    </div>
                    <div className="studio-performance-form-metrics">
                      {([
                        ['views', '浏览'],
                        ['likes', '点赞'],
                        ['saves', '收藏'],
                        ['comments', '评论'],
                        ['shares', '转发'],
                        ['follows', '关注'],
                      ] as const).map(([key, label]) => (
                        <label className="studio-channel-field" key={key}>
                          <span>{label}</span>
                          <input
                            inputMode="numeric"
                            value={performanceForm[key]}
                            onChange={event => setPerformanceForm({ ...performanceForm, [key]: event.target.value })}
                            placeholder="0"
                          />
                        </label>
                      ))}
                    </div>
                    <div className="studio-performance-form-actions">
                      <span>按平台当前累计数据填写；同一渠道多次回填时取最新一条计算。</span>
                      <button className="btn btn-primary btn-sm" type="button" onClick={() => void savePerformance()} disabled={performanceBusy}>
                        {performanceBusy ? '保存中…' : '保存并计算'}
                      </button>
                    </div>
                  </div>
                ) : null}
                {performanceReport?.snapshotCount ? (
                  <>
                    <div className="studio-performance-summary">
                      <article><span>总浏览</span><b>{formatCount(performanceReport.totals.views)}</b></article>
                      <article><span>互动率</span><b>{formatPercent(performanceReport.totals.engagementRate)}</b></article>
                      <article><span>收藏率</span><b>{formatPercent(performanceReport.totals.saveRate)}</b></article>
                      <article><span>关注率</span><b>{formatPercent(performanceReport.totals.followRate)}</b></article>
                    </div>
                    <div className="studio-performance-channels">
                      {performanceReport.channels.map(channel => (
                        <article key={channel.channel}>
                          <header><b>{channel.label}</b><span>{formatCount(channel.views)} 浏览</span></header>
                          <div>
                            <span>互动 {formatPercent(channel.engagementRate)}</span>
                            <span>收藏 {formatPercent(channel.saveRate)}</span>
                            <span>关注 {formatPercent(channel.followRate)}</span>
                          </div>
                          <footer>
                            <span>{formatDateTime(channel.latestAt)}</span>
                            <span>赞 {formatCount(channel.likes)} · 藏 {formatCount(channel.saves)} · 评 {formatCount(channel.comments)}</span>
                          </footer>
                        </article>
                      ))}
                    </div>
                    <details className="studio-performance-history">
                      <summary>回流记录<span>{performanceSnapshots.length} 条</span></summary>
                      {performanceSnapshots.slice(0, 12).map(snapshot => (
                        <p key={snapshot.id}>
                          <span>{formatDateTime(snapshot.capturedAt)}</span>
                          <b>{snapshot.label}</b>
                          <em>{formatCount(snapshot.views)} 浏览 · {formatCount(snapshot.likes)} 赞 · {formatCount(snapshot.saves)} 藏</em>
                          <button className="btn-link" type="button" onClick={() => void removePerformanceSnapshot(snapshot.id)}>删除</button>
                        </p>
                      ))}
                    </details>
                    <p className="studio-performance-note">{performanceReport.note}</p>
                  </>
                ) : (
                  <div className="studio-performance-empty">
                    <div>
                      <b>还没有表现数据。</b>
                      <p>发布后把平台的浏览、点赞、收藏、评论、转发和关注回填一次，就能看到哪个渠道真正有效，也能反推标题和开头该保留什么。</p>
                    </div>
                    <button className="btn btn-primary" type="button" onClick={openPerformanceForm}>
                      <Icon name="chart" size={13} />回填第一条数据
                    </button>
                  </div>
                )}
              </section>

              <div className="studio-result-foot">
                {(job?.facts?.length || job?.outline?.length) ? (
                  <details className="studio-fold">
                    <summary>写作依据<span className="mono">{job?.facts?.length ?? 0} 条事实 · {job?.outline?.length ?? 0} 段结构</span></summary>
                    <div className="studio-fold-bd">
                      {job?.outline?.length ? <ol>{job.outline.map((row, index) => <li key={`${row}-${index}`}>{row}</li>)}</ol> : null}
                      {job?.facts?.length ? <ul>{job.facts.map((fact, index) => <li key={`${fact.claim}-${index}`}><b>{fact.claim}</b>{fact.detail ? <span>{fact.detail}</span> : null}</li>)}</ul> : null}
                    </div>
                  </details>
                ) : null}
                <footer className="studio-sheet-footer">
                  <span>本机 SQLite · 内容与视觉均在本机生成</span>
                  <button className="btn-link" type="button" onClick={() => void undo()}>回退一步</button>
                </footer>
              </div>
            </div>
          ) : busy ? (
            <div className="studio-empty studio-empty--loading">
              <span className="studio-loader" />
              <h2>{progressLabel || '正在成稿'}</h2>
              <p>先整理事实与结构，再写成可直接使用的正文。完成后会出现在这里。</p>
              <div className="studio-progress-bar"><i style={{ width: `${job?.progress ?? 8}%` }} /></div>
            </div>
          ) : (
            <div className="studio-empty">
              <span className="studio-empty-ic"><Icon name="pen" size={22} /></span>
              <h2>还没有成稿</h2>
              <p>左侧选体裁、风格，写下这次想突出什么，然后点「生成成稿」。这里只放最终可用的稿子，不展示中间问答。</p>
              <button className="btn btn-primary" type="button" onClick={() => void generate()}>
                <Icon name="spark" size={13} />生成第一版
              </button>
            </div>
          )}
        </section>
      </div>

      {toast ? (
        <div className="toast-wrap">
          <div className="toast" role="status"><Icon name="check" size={13} /><span>{toast}</span></div>
        </div>
      ) : null}
    </>
  )
}
