import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'
import type {
  CollectSourceResult,
  TopicCandidateDraft,
  TopicKind,
  TopicSourceId,
  TopicTrack,
} from '@iw/shared'
import { TOPIC_SOURCES, TOPIC_TRACKS } from '@iw/shared'

export interface CollectRequest {
  tracks: TopicTrack[]
  sources: TopicSourceId[]
  limit: number
  recentDays: number
}

export interface CollectorLog {
  at: string
  level: 'ok' | 'warn' | 'skip' | 'info'
  source: string
  title: string
  detail: string
  amount?: string
}

export interface CollectOutcome {
  candidates: TopicCandidateDraft[]
  logs: CollectorLog[]
  sources: CollectSourceResult[]
}

interface HackerNewsHit {
  objectID?: string
  title?: string | null
  url?: string | null
  author?: string | null
  created_at?: string | null
  points?: number | null
  num_comments?: number | null
  story_text?: string | null
}

interface DevToArticle {
  title?: string
  description?: string
  url?: string
  cover_image?: string | null
  published_at?: string
  tag_list?: string[]
  positive_reactions_count?: number
  comments_count?: number
  reading_time_minutes?: number
  user?: { name?: string }
}

const SOURCE_LABEL = Object.fromEntries(TOPIC_SOURCES.map(source => [source.id, source.label])) as Record<TopicSourceId, string>

const HN_QUERIES: Record<TopicTrack, string> = {
  'AI 编程': 'AI coding',
  'AI 应用': 'AI application',
  独立开发: 'indie hacker',
  副业: 'side project',
  效率工具: 'productivity',
  自媒体: 'creator economy',
  职场: 'remote work',
  产品: 'product management',
  设计: 'design tools',
  数码: 'hardware',
  商业: 'startup business',
  财经: 'fintech',
  教育: 'education',
  健康: 'health',
  生活方式: 'lifestyle',
  旅行: 'travel',
  美食: 'food',
  母婴: 'parenting',
}

const TRACK_KEYWORDS: Record<TopicTrack, string[]> = {
  'AI 编程': ['ai coding', 'coding with ai', 'coding agent', 'claude code', 'copilot', 'cursor', 'ai programming', 'ai developer', 'mcp', 'ai 编程', '编程', '智能体编程'],
  'AI 应用': ['ai app', 'ai tool', 'ai assistant', 'chatbot', 'llm', 'generative ai', 'gpt', '大模型', 'ai 应用', '人工智能应用', '聊天机器人'],
  独立开发: ['indie', 'side project', 'solo founder', 'bootstrapp', '独立开发', '一人公司', '个人项目'],
  副业: ['side hustle', 'passive income', 'freelance', '副业', '变现', '接单'],
  效率工具: ['productivity', 'workflow', 'automation', 'note-taking', '效率', '工作流', '自动化', '笔记'],
  自媒体: ['creator', 'newsletter', 'content creation', 'podcast', 'writing', '自媒体', '创作者', '内容创作', '公众号'],
  职场: ['career', 'remote work', 'hiring', 'workplace', '职场', '远程办公', '招聘', '工作'],
  产品: ['product management', 'roadmap', 'product launch', 'saas', '产品经理', '产品设计', '需求'],
  设计: ['design', 'ux', 'ui', 'figma', '设计', '交互'],
  数码: ['hardware', 'device', 'gadget', 'phone', 'laptop', '数码', '手机', '电脑', '硬件'],
  商业: ['business', 'startup', 'revenue', 'pricing', '商业', '创业', '营收', '定价'],
  财经: ['finance', 'fintech', 'market', 'invest', '财经', '金融', '投资', '股市'],
  教育: ['education', 'learning', 'course', 'tutorial', '教育', '学习', '课程', '教程'],
  健康: ['health', 'fitness', 'mental', 'sleep', '健康', '健身', '睡眠'],
  生活方式: ['lifestyle', 'habit', 'minimal', '生活', '习惯', '极简'],
  旅行: ['travel', 'trip', 'destination', '旅行', '旅游', '目的地'],
  美食: ['food', 'recipe', 'cooking', '美食', '食谱', '烹饪'],
  母婴: ['parenting', 'baby', 'mother', '母婴', '育儿', '宝宝'],
}

const XML_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
}

function decodeEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number.parseInt(dec, 10)))
    .replace(/&([a-z]+);/gi, (match, entity: string) => XML_ENTITIES[entity.toLowerCase()] ?? match)
}

function stripHtml(value: string | null | undefined): string {
  if (!value) return ''
  return decodeEntities(value.replace(/<script\b[\s\S]*?<\/script>/gi, ' ').replace(/<style\b[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim()
}

function compact(value: string, max: number): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, max)
}

function dateWithin(value: string | null | undefined, days: number): boolean {
  if (!value) return true
  const timestamp = Date.parse(value)
  if (!Number.isFinite(timestamp)) return true
  return timestamp >= Date.now() - days * 86_400_000
}

function signalFromEngagement(points: number, comments: number): 1 | 2 | 3 {
  const total = Math.max(0, points) + Math.max(0, comments) * 2
  if (total >= 120) return 3
  if (total >= 25) return 2
  return 1
}

function absoluteHttpUrl(raw: string | null | undefined, base?: string): string | undefined {
  if (!raw) return undefined
  try {
    const url = new URL(decodeEntities(raw.trim()), base)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined
    url.hash = ''
    return url.toString()
  } catch {
    return undefined
  }
}

export function classifyTopic(text: string, tracks: readonly TopicTrack[] = TOPIC_TRACKS): TopicTrack | undefined {
  const haystack = text.toLowerCase()
  let best: { track: TopicTrack; score: number } | undefined
  for (const track of tracks) {
    const score = TRACK_KEYWORDS[track].reduce((sum, keyword) => sum + (haystack.includes(keyword.toLowerCase()) ? 1 : 0), 0)
    if (score > 0 && (!best || score > best.score)) best = { track, score }
  }
  return best?.track
}

async function fetchWithTimeout(url: string, timeoutMs = 10_000): Promise<Response> {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      accept: 'application/json, application/atom+xml, text/html;q=0.9, */*;q=0.7',
      'user-agent': 'InspirationWriter/0.1 (+local topic collector)',
    },
  })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return response
}

async function collectHackerNews(tracks: TopicTrack[], limit: number, recentDays: number): Promise<{
  candidates: TopicCandidateDraft[]
  logs: CollectorLog[]
  result: CollectSourceResult
}> {
  const perTrack = Math.max(1, Math.min(8, Math.ceil(limit / Math.max(1, tracks.length))))
  const candidates: TopicCandidateDraft[] = []
  const logs: CollectorLog[] = []
  let failures = 0
  const since = Math.floor((Date.now() - recentDays * 86_400_000) / 1000)

  for (const track of tracks) {
    const query = encodeURIComponent(HN_QUERIES[track])
    const url = `https://hn.algolia.com/api/v1/search?query=${query}&tags=story&hitsPerPage=${perTrack}&numericFilters=created_at_i>${since}`
    try {
      const response = await fetchWithTimeout(url)
      const payload = await response.json() as { hits?: HackerNewsHit[] }
      const hits = Array.isArray(payload.hits) ? payload.hits : []
      let accepted = 0
      for (const hit of hits) {
        const title = compact(hit.title ?? '', 200)
        if (!title) continue
        const url = absoluteHttpUrl(hit.url) ?? absoluteHttpUrl(`https://news.ycombinator.com/item?id=${hit.objectID ?? ''}`)
        if (!url) continue
        const points = hit.points ?? 0
        const comments = hit.num_comments ?? 0
        candidates.push({
          title,
          summary: compact(stripHtml(hit.story_text) || 'Hacker News 公开故事链接，正文请回原文阅读。', 420),
          url,
          sourceId: 'hacker-news',
          sourceLabel: SOURCE_LABEL['hacker-news'],
          track,
          kind: 'longform',
          author: compact(hit.author ?? '', 80) || undefined,
          publishedAt: hit.created_at ?? undefined,
          signal: signalFromEngagement(points, comments),
          signalDetail: `HN ${points} points · ${comments} comments`,
        })
        accepted += 1
        if (accepted >= perTrack) break
      }
      logs.push({
        at: new Date().toISOString(),
        level: 'ok',
        source: 'Hacker News',
        title: track,
        detail: `公开搜索完成，按来源票数与评论数计算信号；${accepted ? '已加入候选池' : '本轮没有新结果'}。`,
        amount: `+${accepted}`,
      })
    } catch (error) {
      failures += 1
      logs.push({
        at: new Date().toISOString(),
        level: 'warn',
        source: 'Hacker News',
        title: track,
        detail: error instanceof Error ? `公开 API 请求失败：${error.message}` : '公开 API 请求失败',
        amount: '失败',
      })
    }
  }
  const acceptedCandidates = candidates.slice(0, limit)

  return {
    candidates: acceptedCandidates,
    logs,
    result: {
      sourceId: 'hacker-news',
      label: 'Hacker News',
      status: failures === tracks.length ? 'warn' : failures ? 'warn' : acceptedCandidates.length ? 'ok' : 'skip',
      count: acceptedCandidates.length,
      detail: failures ? `${failures} 个赛道请求失败；其余结果已保留` : acceptedCandidates.length ? '公开故事已采集' : '本轮无匹配结果',
    },
  }
}

function xmlValue(block: string, tag: string): string {
  const match = block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i'))
  if (!match) return ''
  return stripHtml(match[1].replace(/^<!\[CDATA\[|\]\]>$/g, ''))
}

function xmlAttribute(block: string, tag: string, attribute: string): string {
  const match = block.match(new RegExp(`<${tag}\\b[^>]*\\b${attribute}=["']([^"']+)["'][^>]*>`, 'i'))
  return match ? decodeEntities(match[1]) : ''
}

export function parseProductHuntFeed(xml: string, tracks: readonly TopicTrack[], limit: number, recentDays: number): TopicCandidateDraft[] {
  const entries = [...xml.matchAll(/<entry\b[^>]*>([\s\S]*?)<\/entry>/gi)].slice(0, 80)
  const candidates: TopicCandidateDraft[] = []
  for (const match of entries) {
    const block = match[1]
    const title = compact(xmlValue(block, 'title'), 200)
    if (!title) continue
    const content = block.match(/<content\b[^>]*>([\s\S]*?)<\/content>/i)?.[1] ?? ''
    const summary = compact(stripHtml(content) || xmlValue(block, 'summary'), 420)
    const publishedAt = xmlValue(block, 'published') || xmlValue(block, 'updated')
    if (!dateWithin(publishedAt, recentDays)) continue
    const track = classifyTopic(`${title} ${summary}`, tracks)
    if (!track) continue
    const url = absoluteHttpUrl(xmlAttribute(block, 'link', 'href')) ??
      absoluteHttpUrl(block.match(/<link\b[^>]*>([^<]+)<\/link>/i)?.[1])
    if (!url) continue
    const coverUrl = absoluteHttpUrl(content.match(/<img\b[^>]*\bsrc=["']([^"']+)["']/i)?.[1])
    const author = compact(xmlValue(block, 'name'), 80) || undefined
    candidates.push({
      title,
      summary: summary || 'Product Hunt 最新产品发布；源不提供互动数。',
      url,
      sourceId: 'product-hunt',
      sourceLabel: SOURCE_LABEL['product-hunt'],
      track,
      kind: 'short',
      author,
      publishedAt: publishedAt || undefined,
      signal: 1,
      signalDetail: 'Product Hunt · 最新发布（源无互动数）',
      coverUrl,
    })
    if (candidates.length >= limit) break
  }
  return candidates
}

async function collectProductHunt(tracks: TopicTrack[], limit: number, recentDays: number): Promise<{
  candidates: TopicCandidateDraft[]
  logs: CollectorLog[]
  result: CollectSourceResult
}> {
  try {
    const response = await fetchWithTimeout('https://www.producthunt.com/feed')
    const xml = await response.text()
    const candidates = parseProductHuntFeed(xml, tracks, limit, recentDays)
    return {
      candidates,
      logs: [{
        at: new Date().toISOString(),
        level: 'ok',
        source: 'Product Hunt',
        title: '公开 Atom Feed',
        detail: candidates.length
          ? '已按标题与摘要归类；该源不提供票数，信号固定为低。'
          : 'Feed 可访问，但本轮没有命中所选赛道。',
        amount: `+${candidates.length}`,
      }],
      result: {
        sourceId: 'product-hunt',
        label: 'Product Hunt',
        status: candidates.length ? 'ok' : 'skip',
        count: candidates.length,
        detail: candidates.length ? '最新产品发布已采集' : '无匹配赛道',
      },
    }
  } catch (error) {
    return {
      candidates: [],
      logs: [{
        at: new Date().toISOString(),
        level: 'warn',
        source: 'Product Hunt',
        title: '公开 Atom Feed',
        detail: error instanceof Error ? `Feed 请求失败：${error.message}` : 'Feed 请求失败',
        amount: '失败',
      }],
      result: {
        sourceId: 'product-hunt',
        label: 'Product Hunt',
        status: 'warn',
        count: 0,
        detail: '源暂时不可用',
      },
    }
  }
}

function devToKind(article: DevToArticle): TopicKind {
  const tagText = (article.tag_list ?? []).join(' ').toLowerCase()
  if (tagText.includes('video')) return 'video'
  return 'longform'
}

async function collectDevTo(tracks: TopicTrack[], limit: number, recentDays: number): Promise<{
  candidates: TopicCandidateDraft[]
  logs: CollectorLog[]
  result: CollectSourceResult
}> {
  try {
    const response = await fetchWithTimeout('https://dev.to/api/articles?per_page=80&top=30')
    const articles = await response.json() as DevToArticle[]
    const candidates: TopicCandidateDraft[] = []
    let skipped = 0
    for (const article of Array.isArray(articles) ? articles : []) {
      const title = compact(article.title ?? '', 200)
      const summary = compact(article.description ?? '', 420)
      if (!title) continue
      if (!dateWithin(article.published_at, recentDays)) {
        skipped += 1
        continue
      }
      const track = classifyTopic(`${title} ${summary} ${(article.tag_list ?? []).join(' ')}`, tracks)
      if (!track) continue
      const url = absoluteHttpUrl(article.url)
      if (!url) continue
      const reactions = article.positive_reactions_count ?? 0
      const comments = article.comments_count ?? 0
      candidates.push({
        title,
        summary: summary || `Dev.to 文章 · 约 ${article.reading_time_minutes ?? '?'} 分钟阅读`,
        url,
        sourceId: 'devto',
        sourceLabel: SOURCE_LABEL.devto,
        track,
        kind: devToKind(article),
        author: compact(article.user?.name ?? '', 80) || undefined,
        publishedAt: article.published_at,
        signal: signalFromEngagement(reactions, comments),
        signalDetail: `Dev.to ${reactions} reactions · ${comments} comments`,
        coverUrl: absoluteHttpUrl(article.cover_image),
      })
      if (candidates.length >= limit) break
    }
    return {
      candidates,
      logs: [{
        at: new Date().toISOString(),
        level: 'ok',
        source: 'Dev.to',
        title: '公开文章 API',
        detail: skipped ? `已采集；${skipped} 条超出时间范围被跳过。` : '已采集公开文章元数据。',
        amount: `+${candidates.length}`,
      }],
      result: {
        sourceId: 'devto',
        label: 'Dev.to',
        status: candidates.length ? 'ok' : 'skip',
        count: candidates.length,
        detail: candidates.length ? '公开文章已采集' : '无匹配赛道',
      },
    }
  } catch (error) {
    return {
      candidates: [],
      logs: [{
        at: new Date().toISOString(),
        level: 'warn',
        source: 'Dev.to',
        title: '公开文章 API',
        detail: error instanceof Error ? `API 请求失败：${error.message}` : 'API 请求失败',
        amount: '失败',
      }],
      result: {
        sourceId: 'devto',
        label: 'Dev.to',
        status: 'warn',
        count: 0,
        detail: '源暂时不可用',
      },
    }
  }
}

export async function collectTopics(request: CollectRequest): Promise<CollectOutcome> {
  const tracks = request.tracks.filter((track): track is TopicTrack => TOPIC_TRACKS.includes(track))
  const selected = tracks.length ? tracks : [...TOPIC_TRACKS]
  const sources = request.sources.filter(source => source === 'hacker-news' || source === 'product-hunt' || source === 'devto')
  const limit = Math.max(6, Math.min(60, Math.round(request.limit)))
  const recentDays = Math.max(1, Math.min(90, Math.round(request.recentDays)))
  const jobs: Promise<{ candidates: TopicCandidateDraft[]; logs: CollectorLog[]; result: CollectSourceResult }>[] = []
  if (sources.includes('hacker-news')) jobs.push(collectHackerNews(selected, limit, recentDays))
  if (sources.includes('product-hunt')) jobs.push(collectProductHunt(selected, limit, recentDays))
  if (sources.includes('devto')) jobs.push(collectDevTo(selected, limit, recentDays))

  const settled = await Promise.allSettled(jobs)
  const candidates: TopicCandidateDraft[] = []
  const logs: CollectorLog[] = []
  const results: CollectSourceResult[] = []
  for (const item of settled) {
    if (item.status === 'fulfilled') {
      candidates.push(...item.value.candidates)
      logs.push(...item.value.logs)
      results.push(item.value.result)
    } else {
      logs.push({
        at: new Date().toISOString(),
        level: 'warn',
        source: '采集器',
        title: '未处理异常',
        detail: item.reason instanceof Error ? item.reason.message : '采集任务异常',
        amount: '失败',
      })
    }
  }

  const seen = new Set<string>()
  const unique = candidates.filter(candidate => {
    const key = candidate.title.normalize('NFKC').toLowerCase().replace(/[\s\u3000]+/g, '').replace(/[\p{P}\p{S}]+/gu, '')
    if (!key || seen.has(key)) return false
    seen.add(key)
    return true
  })
  return { candidates: unique, logs, sources: results }
}

function isPrivateIpv4(address: string): boolean {
  const parts = address.split('.').map(Number)
  if (parts.length !== 4 || parts.some(part => !Number.isInteger(part) || part < 0 || part > 255)) return true
  const [a, b] = parts
  return a === 0 ||
    a === 10 ||
    a === 127 ||
    a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19))
}

function isPrivateAddress(address: string): boolean {
  const normalized = address.toLowerCase().replace(/^\[|\]$/g, '')
  const mapped = normalized.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/)
  if (mapped) return isPrivateIpv4(mapped[1])
  if (isIP(normalized) === 4) return isPrivateIpv4(normalized)
  if (isIP(normalized) === 6) {
    if (normalized === '::' || normalized === '::1') return true
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true
    if (/^fe[89ab]/.test(normalized)) return true
    if (normalized.startsWith('ff')) return true
  }
  return false
}

function isLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, '')
  return host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal' ||
    host === 'instance-data'
}

export async function assertSafePublicUrl(raw: string): Promise<URL> {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new Error('链接格式无效')
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('只支持 http 或 https 链接')
  if (url.username || url.password) throw new Error('链接不能包含账号密码')
  const hostname = url.hostname.replace(/^\[|\]$/g, '').toLowerCase()
  if (!hostname || isLocalHostname(hostname)) throw new Error('不能导入本机或内网地址')
  if (isIP(hostname)) {
    if (isPrivateAddress(hostname)) throw new Error('不能导入本机或内网地址')
    return url
  }
  const addresses = await lookup(hostname, { all: true, verbatim: true }).catch(() => {
    throw new Error('域名解析失败')
  })
  if (!addresses.length) throw new Error('域名解析失败')
  if (addresses.some(item => isPrivateAddress(item.address))) throw new Error('不能导入本机或内网地址')
  return url
}

async function readLimitedText(response: Response, maxBytes = 1_500_000): Promise<string> {
  const declared = Number(response.headers.get('content-length') ?? '0')
  if (declared > maxBytes) throw new Error('页面过大，已停止抓取')
  if (!response.body) return ''
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > maxBytes) {
      await reader.cancel()
      throw new Error('页面过大，已停止抓取')
    }
    chunks.push(value)
  }
  return new TextDecoder().decode(Buffer.concat(chunks))
}

function metaContent(html: string, names: string[]): string | undefined {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const key = tag.match(/\b(?:property|name)=["']([^"']+)["']/i)?.[1]?.toLowerCase()
    if (!key || !names.includes(key)) continue
    const content = tag.match(/\bcontent=["']([^"']*)["']/i)?.[1]
    if (content) return decodeEntities(content).trim()
  }
  return undefined
}

function findCover(html: string, base: string): string | undefined {
  return absoluteHttpUrl(metaContent(html, ['og:image', 'og:image:url', 'twitter:image', 'twitter:image:src']), base)
}

function inferKind(html: string): TopicKind {
  const type = (metaContent(html, ['og:type']) ?? '').toLowerCase()
  if (type.includes('video') || /<meta\b[^>]*(?:property|name)=["']og:video/i.test(html)) return 'video'
  if (type === 'article') return 'longform'
  return 'article'
}

export async function importTopicFromUrl(rawUrl: string, requestedTrack?: TopicTrack): Promise<TopicCandidateDraft> {
  let current = await assertSafePublicUrl(rawUrl.trim())
  let response: Response | undefined
  for (let redirect = 0; redirect < 4; redirect += 1) {
    response = await fetch(current, {
      redirect: 'manual',
      signal: AbortSignal.timeout(12_000),
      headers: {
        accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5',
        'user-agent': 'InspirationWriter/0.1 (+manual topic import)',
      },
    })
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location')
      if (!location) throw new Error('页面重定向地址缺失')
      current = await assertSafePublicUrl(new URL(location, current).toString())
      continue
    }
    break
  }
  if (!response || (response.status >= 300 && response.status < 400)) throw new Error('页面重定向次数过多')
  if (!response.ok) throw new Error(`页面返回 HTTP ${response.status}`)
  const contentType = response.headers.get('content-type')?.toLowerCase() ?? ''
  if (contentType && !contentType.includes('text/html') && !contentType.includes('application/xhtml+xml')) {
    throw new Error('这个链接不是 HTML 页面')
  }
  const html = await readLimitedText(response)
  const title = compact(metaContent(html, ['og:title', 'twitter:title']) ?? html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '', 200)
  if (!title) throw new Error('没有从页面读到标题')
  const summary = compact(
    metaContent(html, ['og:description', 'twitter:description', 'description']) ??
    html.match(/<meta\b[^>]*\bname=["']description["'][^>]*\bcontent=["']([^"']*)["']/i)?.[1] ??
    '',
    420,
  )
  const track = requestedTrack ?? classifyTopic(`${title} ${summary}`) ?? 'AI 应用'
  return {
    title,
    summary: summary || '手动导入的公开链接；未抓到页面摘要。',
    url: current.toString(),
    sourceId: 'manual',
    sourceLabel: current.hostname.replace(/^www\./, ''),
    track,
    kind: inferKind(html),
    author: undefined,
    publishedAt: undefined,
    signal: 1,
    signalDetail: '手动导入 · 未读取平台互动数',
    coverUrl: findCover(html, current.toString()),
  }
}
