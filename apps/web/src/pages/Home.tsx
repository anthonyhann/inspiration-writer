import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { AppSnapshot } from '@iw/shared'
import type { Item, Op, Platform } from '@iw/core'
import { PLATFORMS } from '@iw/core'
import { useNavigate } from 'react-router-dom'
import { api, ApiError } from '../api.ts'
import { CoverArt } from '../components/CoverArt.tsx'
import { HomeRail } from '../components/HomeRail.tsx'
import { InspirationCanvas } from '../components/InspirationCanvas.tsx'
import { Icon } from '../components/Icon.tsx'
import { QuickDraftModal } from '../components/QuickDraftModal.tsx'

const STATUS_LABEL: Record<string, string> = {
  idea: '灵感',
  outline: '大纲',
  draft: '草稿',
  ready: '待发',
  published: '已发',
}

const TYPE_LABEL: Record<string, string> = {
  note: '文字',
  quote: '金句',
  link: '链接',
  image: '图片',
  video: '视频',
}

const ART: Record<string, string> = {
  note: 'mesh',
  quote: 'type',
  link: 'contour',
  image: 'grid',
  video: 'dusk',
}

const CHANNEL_CLASS: Record<string, string> = {
  小红书: 'xhs',
  抖音: 'douyin',
  B站: 'bili',
  视频号: 'sph',
  微博: 'weibo',
  公众号: 'wx',
  知乎: 'zhihu',
  掘金: 'juejin',
  X: 'x',
  今日头条: 'toutiao',
}

const TYPE_TABS: { key: 'all' | Item['kind']; label: string }[] = [
  { key: 'all', label: '全部类型' },
  { key: 'note', label: '文字' },
  { key: 'quote', label: '金句' },
  { key: 'link', label: '链接' },
  { key: 'image', label: '图片' },
  { key: 'video', label: '视频' },
]

const COMPOSER_TABS: { key: Item['kind']; label: string; icon: string }[] = [
  { key: 'note', label: '文字', icon: 'text' },
  { key: 'quote', label: '金句', icon: 'quote' },
  { key: 'link', label: '链接', icon: 'link' },
  { key: 'image', label: '图片', icon: 'image' },
  { key: 'video', label: '视频', icon: 'video' },
]

function channelOf(item: Item): string {
  return item.platform ?? '渠道未定'
}

function timeText(value: string): string {
  const timestamp = Date.parse(value)
  if (!Number.isFinite(timestamp)) return value
  const days = Math.floor((Date.now() - timestamp) / 86_400_000)
  if (days <= 0) return '今天'
  if (days === 1) return '昨天'
  if (days < 8) return `${days} 天前`
  const date = new Date(timestamp)
  return `${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function coverClass(item: Item): string {
  if (item.kind === 'video') return 'cover--16x9'
  if (item.kind === 'image') return 'cover--1x1'
  return 'cover--4x3'
}

function statusRank(status: string): number {
  return ['idea', 'outline', 'draft', 'ready', 'published'].indexOf(status)
}

function HomeCard({
  item,
  onOpen,
  onDraft,
  onPreviewMedia,
}: {
  item: Item
  onOpen: () => void
  onDraft: () => void
  onPreviewMedia: (preview: { kind: 'image' | 'video'; src: string; title: string }) => void
}) {
  const status = STATUS_LABEL[item.status] ?? item.status
  const type = TYPE_LABEL[item.kind] ?? item.kind
  const channel = channelOf(item)
  const quote = item.kind === 'quote'
  const channelClass = channel === '渠道未定' ? '' : (CHANNEL_CLASS[channel] ?? '')
  const channelStyle = channelClass ? ({ '--pc': `var(--p-${channelClass})` } as CSSProperties) : undefined
  const relative = timeText(item.createdAt)
  const words = item.body ? `${item.body.replace(/\s+/g, '').length} 字` : '未写正文'
  const mediaSrc = item.url?.startsWith('/files/') ? item.url : ''

  return (
    <article className={`wall-card${quote ? ' wall-card--quote' : ''}`} onClick={onOpen}>
      {!quote ? (
        mediaSrc ? (
          <button
            className={`wc-art wc-art--media ${coverClass(item)}`}
            type="button"
            aria-label={item.kind === 'video' ? `播放 ${item.title}` : `查看 ${item.title}`}
            onClick={event => {
              event.stopPropagation()
              onPreviewMedia({ kind: item.kind === 'video' ? 'video' : 'image', src: mediaSrc, title: item.title })
            }}
          >
            {item.kind === 'video'
              ? <video src={mediaSrc} muted loop playsInline preload="metadata" />
              : <img src={mediaSrc} alt={item.title} loading="lazy" />}
            {item.kind === 'video' ? <span className="wc-media-play"><Icon name="play" size={14} /></span> : null}
          </button>
        ) : <CoverArt kind={ART[item.kind]} className={`wc-art ${coverClass(item)}`} />
      ) : null}
      <div className="wc-bd">
        <div className="wc-kicker">
          <span className="st-dot" data-s={status} />
          <span className="wc-kind">{status} · {type}</span>
          <span className={`wc-chan-tag${channel === '渠道未定' ? ' is-unset' : ''}`} title={`渠道：${channel}`}>
            <span className="ch-dot" style={channelStyle} />
            {channel === '渠道未定' ? '未定' : channel}
          </span>
        </div>
        <h3>{item.title}</h3>
        {quote ? (
          <div className="wc-meta"><span>{item.body || '还没有补充'}</span><span className="dot" /><span>{relative}</span></div>
        ) : (
          <p>{item.body && item.body.trim() !== item.title.trim()
            ? item.body
            : mediaSrc ? '素材已保存，点开继续补充角度或直接成稿。' : item.body || '还没有补充。点开写一句，或者交给助手展开。'}</p>
        )}
        {!quote ? (
          <div className="wc-foot">
            <span className="wc-rel">{words} · {item.status === 'idea' ? '未推进' : status}</span>
            <span className="wc-go">打开 <Icon name="arrow" size={11} /></span>
          </div>
        ) : null}
        <div className="wc-sub"><span className="wc-chan">{channel}</span><span className="wc-time">编辑 · {relative}</span></div>
      </div>
      <div className="wc-hover">
        <button type="button" aria-label="打开" onClick={event => { event.stopPropagation(); onOpen() }}>
          <Icon name="eye" size={13} />
        </button>
        <button type="button" aria-label="一键成稿" onClick={event => { event.stopPropagation(); onDraft() }}>
          <Icon name="pen" size={13} />
        </button>
      </div>
    </article>
  )
}

export function Home() {
  const navigate = useNavigate()
  const [snapshot, setSnapshot] = useState<AppSnapshot | null>(null)
  const [composerKind, setComposerKind] = useState<Item['kind']>('note')
  const [composerText, setComposerText] = useState('')
  const [heroText, setHeroText] = useState('')
  const [heroBusy, setHeroBusy] = useState(false)
  const [composerChannel, setComposerChannel] = useState('')
  const [typeFilter, setTypeFilter] = useState<'all' | Item['kind']>('all')
  const [channelFilter, setChannelFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [sortOpen, setSortOpen] = useState(false)
  const [sortMode, setSortMode] = useState<'recent' | 'old' | 'status'>('recent')
  const [view, setView] = useState<'canvas' | 'tile' | 'list'>('canvas')
  const [canvasImport, setCanvasImport] = useState<null | 'image' | 'video' | 'link' | 'quote' | 'note'>(null)
  const [importText, setImportText] = useState('')
  const [importFiles, setImportFiles] = useState<File[]>([])
  const [importBusy, setImportBusy] = useState(false)
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState('')
  const [quickItem, setQuickItem] = useState<Item | null>(null)
  const moveQueue = useRef<Promise<void>>(Promise.resolve())
  const inboxInput = useRef<HTMLInputElement | null>(null)
  const [inboxFile, setInboxFile] = useState<File | null>(null)
  const [inboxNote, setInboxNote] = useState('')
  const [inboxPreview, setInboxPreview] = useState('')
  const [inboxBusy, setInboxBusy] = useState(false)
  const [inboxDragging, setInboxDragging] = useState(false)
  const [mediaPreview, setMediaPreview] = useState<{ kind: 'image' | 'video'; src: string; title: string } | null>(null)

  async function load() {
    try {
      setSnapshot(await api.snapshot())
    } catch (cause) {
      setToast(cause instanceof ApiError ? cause.message : '加载失败')
    }
  }

  useEffect(() => {
    void load()
  }, [])

  useEffect(() => {
    if (!inboxFile) {
      setInboxPreview('')
      return
    }
    const url = URL.createObjectURL(inboxFile)
    setInboxPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [inboxFile])

  const items = snapshot?.state.items ?? []

  const counts = useMemo(() => {
    const result: Record<string, number> = { all: items.length }
    for (const tab of TYPE_TABS.slice(1)) result[tab.key] = items.filter(item => item.kind === tab.key).length
    return result
  }, [items])

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase()
    const list = items.filter(item => {
      if (typeFilter !== 'all' && item.kind !== typeFilter) return false
      if (view === 'list' && channelFilter !== 'all' && channelOf(item) !== channelFilter) return false
      if (!needle) return true
      return `${item.title} ${item.body} ${channelOf(item)}`.toLowerCase().includes(needle)
    })
    return list.sort((a, b) => {
      if (sortMode === 'old') return Date.parse(a.createdAt) - Date.parse(b.createdAt)
      if (sortMode === 'status') return statusRank(a.status) - statusRank(b.status) || Date.parse(b.createdAt) - Date.parse(a.createdAt)
      return Date.parse(b.createdAt) - Date.parse(a.createdAt)
    })
  }, [items, typeFilter, channelFilter, search, sortMode, view])

  const ideaCount = items.filter(item => item.status === 'idea').length
  const draftCount = items.filter(item => item.status === 'draft' || item.status === 'outline').length
  const scheduledCount = items.filter(item => Boolean(item.scheduledAt)).length
  const upcoming = items
    .filter(item => item.scheduledAt && Date.parse(item.scheduledAt) > Date.now() - 86_400_000)
    .sort((a, b) => Date.parse(a.scheduledAt!) - Date.parse(b.scheduledAt!))[0]
  const nextText = upcoming?.scheduledAt
    ? new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(upcoming.scheduledAt))
    : '本周排期还空着'
  const today = new Date()
  const week = '日一二三四五六'[today.getDay()]
  const days = new Set(items.map(item => item.createdAt.slice(0, 10))).size
  const streak = Math.max(1, Math.min(14, days))
  const recent = items.slice(0, 7)
  const groups = useMemo(() => {
    const map = new Map<string, Item[]>()
    for (const item of visible) {
      const channel = channelOf(item)
      if (!map.has(channel)) map.set(channel, [])
      map.get(channel)!.push(item)
    }
    return [...map.entries()]
  }, [visible])

  function flash(text: string) {
    setToast(text)
    window.setTimeout(() => setToast(''), 2600)
  }

  function moveCanvasItem(id: string, pos: { x: number; y: number; r: number }) {
    setSnapshot(current => current
      ? {
          ...current,
          state: {
            ...current.state,
            items: current.state.items.map(item => item.id === id ? { ...item, pos } : item),
          },
        }
      : current)

    moveQueue.current = moveQueue.current
      .then(async () => {
        const result = await api.ops('移动卡片', [{ op: 'update_item', id, pos }], 'ui')
        if (result.result.errors.length) throw new ApiError(400, 'MOVE_FAILED', result.result.errors[0])
        const saved = result.state.items.find(item => item.id === id)?.pos
        setSnapshot(current => current
          ? {
              ...current,
              state: {
                ...current.state,
                items: current.state.items.map(item => item.id === id ? { ...item, pos: saved } : item),
              },
              timeline: current.timeline.some(entry => entry.id === result.entry.id)
                ? current.timeline
                : [...current.timeline, result.entry],
              canUndo: result.canUndo,
            }
          : current)
      })
      .catch(async () => {
        await load()
      })
  }

  async function submitHero(event: React.FormEvent) {
    event.preventDefault()
    const text = heroText.trim()
    if (!text || heroBusy) return
    setHeroBusy(true)
    const link = text.match(/^https?:\/\/\S+/)?.[0]
    const kind = link ? 'link' : 'note'
    try {
      const result = await api.ops(link ? '收进网页' : '记灵感', [{
        op: 'add_item',
        kind,
        title: (link ? text.split('\n')[0].replace(link, '').trim() || link : text.split('\n')[0]).slice(0, 120) || '未命名灵感',
        body: text,
        tags: [],
        ...(link ? { url: link } : {}),
      }], 'ui')
      const target = result.result.receipts[0]?.target as string | undefined
      setHeroText('')
      flash(result.result.errors[0] ?? result.result.receipts[0]?.text ?? '已记下')
      if (target) await api.ops('恢复自动布局', [{ op: 'update_item', id: target, pos: null }], 'ui').catch(() => undefined)
      await load()
    } catch (cause) {
      flash(cause instanceof ApiError ? cause.message : '保存失败')
    } finally {
      setHeroBusy(false)
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    const text = composerText.trim()
    if (!text) return
    setBusy(true)
    const op: Op = {
      op: 'add_item',
      kind: composerKind,
      title: text.split('\n')[0].slice(0, 120) || '未命名灵感',
      body: text,
      tags: [],
      ...(composerChannel ? { platform: composerChannel as Platform } : {}),
    }
    try {
      const result = await api.ops('记灵感', [op], 'ui')
      setComposerText('')
      flash(result.result.errors[0] ?? result.result.receipts[0]?.text ?? '已记下')
      await load()
    } catch (cause) {
      flash(cause instanceof ApiError ? cause.message : '保存失败')
    } finally {
      setBusy(false)
    }
  }

  function chooseInboxFile(file: File | undefined) {
    if (!file) return
    if (!file.type.startsWith('image/') && !file.type.startsWith('video/')) {
      flash('收集箱目前支持图片和视频')
      return
    }
    setInboxFile(file)
  }

  async function uploadInbox() {
    if (!inboxFile || inboxBusy) return
    setInboxBusy(true)
    try {
      const result = await api.uploadMedia(inboxFile, inboxNote.trim())
      setSnapshot(current => current
        ? { ...current, state: result.state, timeline: result.timeline, canUndo: result.canUndo }
        : current)
      setInboxFile(null)
      setInboxNote('')
      flash(result.result?.errors[0] ?? result.result?.receipts[0]?.text ?? '已收进灵感箱')
    } catch (cause) {
      flash(cause instanceof ApiError ? cause.message : '素材上传失败')
    } finally {
      setInboxBusy(false)
    }
  }

  function openImport(kind: 'image' | 'video' | 'link' | 'quote' | 'note') {
    if (kind !== canvasImport) {
      setImportText('')
      setImportFiles([])
    }
    setCanvasImport(kind)
    setTypeFilter(kind)
  }

  async function dropFilesIntoCanvas(files: File[]) {
    const accepted = files.filter(file => file.type.startsWith('image/') || file.type.startsWith('video/'))
    if (!accepted.length) {
      flash('只支持图片和视频')
      return
    }
    setImportBusy(true)
    try {
      for (const file of accepted) {
        const result = await api.uploadMedia(file, '')
        setSnapshot(current => current
          ? { ...current, state: result.state, timeline: result.timeline, canUndo: result.canUndo }
          : current)
      }
      flash(`已导入 ${accepted.length} 个素材`)
      await load()
    } catch (cause) {
      flash(cause instanceof ApiError ? cause.message : '素材导入失败')
    } finally {
      setImportBusy(false)
    }
  }

  async function dropTextIntoCanvas(text: string) {
    const value = text.trim()
    if (!value) return
    const link = value.match(/^https?:\/\/\S+/)?.[0]
    const kind = link ? 'link' : 'note'
    try {
      const result = await api.ops(link ? '收进网页' : '记笔记', [{
        op: 'add_item',
        kind,
        title: (link ? value.split('\n')[0].replace(link, '').trim() || link : value.split('\n')[0]).slice(0, 120) || '未命名灵感',
        body: value,
        tags: [],
        ...(link ? { url: link } : {}),
      }], 'ui')
      flash(result.result.receipts[0]?.text ?? '已放进画布')
      await load()
    } catch (cause) {
      flash(cause instanceof ApiError ? cause.message : '导入失败')
    }
  }

  async function submitCanvasImport(event: React.FormEvent) {
    event.preventDefault()
    if (!canvasImport || importBusy) return
    setImportBusy(true)
    try {
      if (canvasImport === 'image' || canvasImport === 'video') {
        for (const file of importFiles) {
          const result = await api.uploadMedia(file, '')
          setSnapshot(current => current
            ? { ...current, state: result.state, timeline: result.timeline, canUndo: result.canUndo }
            : current)
        }
        flash(importFiles.length > 1 ? `已导入 ${importFiles.length} 个素材` : '素材已放进画布')
      } else {
        const text = importText.trim()
        if (!text) return
        const kind = canvasImport === 'link' ? 'link' : canvasImport === 'quote' ? 'quote' : 'note'
        const link = text.match(/^https?:\/\/\S+/)?.[0]
        const firstLine = text.split('\n')[0].trim()
        const linkTitle = firstLine.replace(link ?? '', '').trim()
        const title = kind === 'link'
          ? (linkTitle || link || text).slice(0, 120)
          : firstLine.slice(0, 120) || '未命名灵感'
        const result = await api.ops(
          canvasImport === 'link' ? '收进网页' : canvasImport === 'quote' ? '记下金句' : '记笔记',
          [{
            op: 'add_item',
            kind,
            title,
            body: text,
            tags: [],
            ...(kind === 'link' && link ? { url: link } : {}),
          }],
          'ui',
        )
        flash(result.result.errors[0] ?? result.result.receipts[0]?.text ?? '已放进画布')
      }
      setCanvasImport(null)
      setImportText('')
      setImportFiles([])
      await load()
    } catch (cause) {
      flash(cause instanceof ApiError ? cause.message : '导入失败')
    } finally {
      setImportBusy(false)
    }
  }

  return (
    <div className="home-layout">
      <div className="home-wrap">
        {view !== 'canvas' ? (
          <header className="home-hero">
            <div className="hero-date"><span className="pulse" />{today.getFullYear()} · {today.getMonth() + 1} 月 {today.getDate()} 日 · 周{week} · 连续记录 {streak} 天</div>
            <h1 className="hero-say">
              还有 <span className="hero-thumb"><CoverArt kind="mesh" /></span><span className="num">{ideaCount}</span> 个灵感等你成稿，<br />
              <span className="hero-thumb"><CoverArt kind="dusk" /></span><span className="num">{scheduledCount}</span> 条内容排在本周，<span className="soft">慢慢来。</span>
            </h1>
            <p className="hero-sub">先记下来，剩下的交给工作台。<b>今天有 {draftCount} 条</b>正在推进，<b>{nextText}</b>。</p>
          </header>
        ) : null}

        {view !== 'canvas' ? (
        <section className="composer" aria-label="记一条灵感">
          <div className="comp-top" role="tablist" aria-label="记录类型">
            {COMPOSER_TABS.map(tab => (
              <button
                className="comp-tab"
                type="button"
                role="tab"
                key={tab.key}
                aria-selected={composerKind === tab.key}
                onClick={() => setComposerKind(tab.key)}
              >
                <Icon name={tab.icon} size={13} />
                {tab.label}
              </button>
            ))}
            <span className="comp-hint" style={{ marginLeft: 'auto' }}>⌘ N</span>
          </div>
          <form onSubmit={submit}>
            <div className="comp-row">
              <textarea
                rows={1}
                value={composerText}
                onChange={event => setComposerText(event.target.value)}
                placeholder={
                  composerKind === 'quote'
                    ? '把原句贴进来，标好出处；改写留给后面'
                    : composerKind === 'link'
                      ? '粘贴链接，自动抓标题、摘要与封面'
                      : composerKind === 'image' || composerKind === 'video'
                        ? '先记一句它为什么有用，素材可以稍后拖进收集箱'
                        : '记下一个灵感，或贴一个链接'
                }
                aria-label="灵感内容"
              />
              <button className="comp-send" type="submit" aria-label="记下" disabled={busy || !composerText.trim()}>
                <Icon name="arrow" size={17} />
              </button>
            </div>
            <div className="comp-foot">
              <span className="comp-hint">本地保存</span>
              <label className="comp-channel">
                <span className="comp-hint">渠道</span>
                <select className="select select--sm" value={composerChannel} onChange={event => setComposerChannel(event.target.value)} aria-label="给新灵感指定渠道">
                  <option value="">未指定</option>
                  {PLATFORMS.map(platform => <option key={platform} value={platform}>{platform}</option>)}
                </select>
              </label>
              <span className="comp-hint" style={{ marginLeft: 'auto' }}><kbd>⌘</kbd><kbd>⏎</kbd> 记下</span>
            </div>
          </form>
        </section>
        ) : null}

        {view !== 'canvas' ? (
        <div className="memory" aria-label="最近记下的封面">
          <span className="memory-label">最近记下</span>
          <div className="mem-strip">
            {recent.map(item => (
              <button className="mem-thumb" type="button" key={item.id} onClick={() => navigate(`/studio/${item.id}`)} title={item.title}>
                <CoverArt kind={ART[item.kind]} />
              </button>
            ))}
            {!recent.length ? <span className="comp-hint">还没有记录</span> : null}
          </div>
          <button className="mem-more" type="button" aria-label="查看全部" onClick={() => navigate('/content')}>
            <Icon name="arrow" size={13} />
          </button>
        </div>
        ) : null}

        {view !== 'canvas' ? (
        <div className="type-tools">
          <span className="type-label">类型</span>
          <div className="chip-row" role="group" aria-label="按内容类型筛选">
            {TYPE_TABS.map(tab => (
              <button
                className={`chip${typeFilter === tab.key ? ' is-on' : ''}`}
                type="button"
                key={tab.key}
                onClick={() => setTypeFilter(tab.key)}
              >
                {tab.label}<span className="filter-count">{counts[tab.key] ?? 0}</span>
              </button>
            ))}
          </div>
          <span className="type-note">类型是记录形态，不改状态</span>
          {view === 'list' ? (
            <label className="channel-filter">
              <span className="type-label">渠道</span>
              <select className="select select--sm" value={channelFilter} onChange={event => setChannelFilter(event.target.value)} aria-label="按渠道筛选">
                <option value="all">全部渠道</option>
                {PLATFORMS.map(platform => <option key={platform} value={platform}>{platform}</option>)}
                <option value="渠道未定">渠道未定</option>
              </select>
            </label>
          ) : null}
          <div className="tool-cluster">
            <div className="tool-wrap">
              <button className={`tool-btn${search ? ' has-value' : ''}`} type="button" aria-label="搜索灵感" aria-expanded={searchOpen} onClick={() => setSearchOpen(open => !open)}>
                <Icon name="search" size={13} />
              </button>
              {searchOpen ? (
                <div className="tool-pop search-pop">
                  <Icon name="search" size={13} />
                  <input autoFocus value={search} onChange={event => setSearch(event.target.value)} placeholder="搜索标题或正文" aria-label="搜索灵感" onKeyDown={event => { if (event.key === 'Escape') setSearchOpen(false) }} />
                  <kbd>esc</kbd>
                </div>
              ) : null}
            </div>
            <div className="tool-wrap">
              <button className="tool-btn" type="button" aria-label="排序" aria-expanded={sortOpen} onClick={() => setSortOpen(open => !open)}>
                <Icon name="sort" size={13} />
              </button>
              {sortOpen ? (
                <div className="tool-pop sort-pop" role="menu" aria-label="排序方式">
                  {([['recent', '最近编辑'], ['old', '最早记录'], ['status', '按状态']] as const).map(([key, label]) => (
                    <button className="sort-opt" type="button" role="menuitemradio" aria-checked={sortMode === key} key={key} onClick={() => { setSortMode(key); setSortOpen(false) }}>
                      {label}<Icon name="check" size={11} />
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
          <div className="view-switch" role="group" aria-label="切换视图">
            <button type="button" onClick={() => setView('canvas')}><Icon name="layout" size={11} /><span>画布</span></button>
            <button type="button" aria-pressed={view === 'tile'} onClick={() => setView('tile')}><Icon name="grid" size={11} /><span>平铺</span></button>
            <button type="button" aria-pressed={view === 'list'} onClick={() => setView('list')}><Icon name="list" size={11} /><span>列表</span></button>
          </div>
        </div>
        ) : null}

        {view === 'list' ? (
          <div className="list-bar">
            <span className="lb-label">按渠道分组</span>
            <span className="lb-count">{groups.length} 个渠道 · {visible.length} 条</span>
            <div className="lb-actions">
              <button className="btn btn-ghost btn-sm" type="button">全部展开</button>
              <button className="btn btn-ghost btn-sm" type="button">全部收起</button>
            </div>
          </div>
        ) : null}

        {view === 'canvas' ? (
          <InspirationCanvas
            items={items}
            visible={visible}
            hero={(
              <header className="home-hero">
                <div className="hero-date"><span className="pulse" />{today.getFullYear()} · {today.getMonth() + 1} 月 {today.getDate()} 日 · 周{week} · 连续记录 {streak} 天</div>
                <h1 className="hero-say">
                  还有 <span className="hero-thumb"><CoverArt kind="mesh" /></span><span className="num">{ideaCount}</span> 个灵感等你成稿，<br />
                  <span className="hero-thumb"><CoverArt kind="dusk" /></span><span className="num">{scheduledCount}</span> 条内容排在本周，<span className="soft">慢慢来。</span>
                </h1>
                <p className="hero-sub">先记下来，剩下的交给工作台。<b>今天有 {draftCount} 条</b>正在推进，<b>{nextText}</b>。</p>
                <form className="cv-hero-input" onSubmit={event => void submitHero(event)}>
                  <Icon name="spark" size={16} />
                  <input
                    value={heroText}
                    onChange={event => setHeroText(event.target.value)}
                    placeholder="记下一个灵感，或贴一个链接"
                    aria-label="记下灵感"
                  />
                  <button className="cv-hero-send" type="submit" aria-label="记下" disabled={!heroText.trim() || heroBusy}>
                    <Icon name="arrow" size={15} />
                  </button>
                </form>
                <p className="cv-hero-hint">写一句话、贴一个链接，或者把图片和视频直接拖进画布。</p>
              </header>
            )}
            toolbar={(
              <>
                <div className="insp-dock-views">
                  <button type="button" aria-pressed={true} title="画布"><Icon name="layout" size={15} /></button>
                  <button type="button" aria-pressed={false} title="平铺" onClick={() => setView('tile')}><Icon name="grid" size={14} /></button>
                </div>
                <div className="insp-dock-types" role="group" aria-label="按类型筛选">
                  <button type="button" className={typeFilter === 'all' ? 'is-on' : ''} onClick={() => setTypeFilter('all')}>全部</button>
                  {TYPE_TABS.slice(1).map(tab => (
                    <button type="button" key={tab.key} className={typeFilter === tab.key ? 'is-on' : ''} onClick={() => setTypeFilter(tab.key)}>
                      {tab.label}
                    </button>
                  ))}
                </div>
                <button
                  className="insp-dock-add"
                  type="button"
                  aria-label="导入素材"
                  onClick={() => openImport(typeFilter === 'all' ? 'image' : typeFilter)}
                >
                  <Icon name="plus" size={17} />
                </button>
              </>
            )}
            onMove={moveCanvasItem}
            onOpen={item => navigate(`/studio/${item.id}`)}
            onDraft={item => setQuickItem(item)}
            onPreview={setMediaPreview}
            onDropFiles={files => void dropFilesIntoCanvas(files)}
            onDropText={text => void dropTextIntoCanvas(text)}
          />
        ) : null}




        {view === 'list' ? (
          <div className="list-bar">
            <span className="lb-label">按渠道分组</span>
            <span className="lb-count">{groups.length} 个渠道 · {visible.length} 条</span>
            <div className="lb-actions">
              <button className="btn btn-ghost btn-sm" type="button">全部展开</button>
              <button className="btn btn-ghost btn-sm" type="button">全部收起</button>
            </div>
          </div>
        ) : null}

        {view !== 'canvas' ? (
          <div className="wall-layout">
            <div className="wall-col">
              {visible.length ? (
                view === 'list' ? (
                  <div className="wall is-list">
                    {groups.map(([channel, list]) => (
                      <section className="wall-group" key={channel}>
                        <button className="wg-hd" type="button" aria-expanded="true">
                          <span className="wg-dot" style={CHANNEL_CLASS[channel] ? ({ '--pc': `var(--p-${CHANNEL_CLASS[channel]})` } as CSSProperties) : undefined} />
                          <span className="wg-name">{channel}</span>
                          <span className="wg-count">{list.length} 条</span>
                          <span className="wg-chev"><Icon name="chevron-down" size={11} /></span>
                        </button>
                        <div className="wg-body">
                          {list.map(item => <HomeCard key={item.id} item={item} onOpen={() => navigate(`/studio/${item.id}`)} onDraft={() => setQuickItem(item)} onPreviewMedia={setMediaPreview} />)}
                        </div>
                      </section>
                    ))}
                  </div>
                ) : (
                  <div className="wall">
                    {visible.map(item => <HomeCard key={item.id} item={item} onOpen={() => navigate(`/studio/${item.id}`)} onDraft={() => setQuickItem(item)} onPreviewMedia={setMediaPreview} />)}
                  </div>
                )
              ) : (
                <div className="empty-wrap">
                  <div className="empty">
                    <div className="mono" style={{ letterSpacing: '.14em', color: 'var(--ink-4)' }}>EMPTY</div>
                    <p style={{ marginTop: 6 }}>没有符合条件的灵感。按 ⌘N 记一条，或换个类型。</p>
                  </div>
                </div>
              )}
            </div>

            <HomeRail
              items={items}
              scheduledCount={scheduledCount}
              inboxInput={inboxInput}
              inboxFile={inboxFile}
              inboxPreview={inboxPreview}
              inboxDragging={inboxDragging}
              inboxNote={inboxNote}
              inboxBusy={inboxBusy}
              onChooseInboxFile={chooseInboxFile}
              onInboxDragging={setInboxDragging}
              onInboxNote={setInboxNote}
              onUploadInbox={() => void uploadInbox()}
            />
          </div>
        ) : null}

        {view !== 'canvas' ? (
        <section className="home-bottom" aria-label="今天继续">
          <section className="card hb-card">
            <div className="hb-head"><b>今天继续</b><span className="mono">停在同一步</span></div>
            {items.filter(item => item.status === 'draft' || item.status === 'outline').slice(0, 4).map(item => (
              <button className="cont-row" type="button" key={item.id} onClick={() => navigate(`/studio/${item.id}`)}>
                <span className="st-dot" data-s={STATUS_LABEL[item.status]} />
                <div className="grow"><div className="t">{item.title}</div><div className="mono">{STATUS_LABEL[item.status]} · {item.body ? `${item.body.replace(/\s+/g, '').length} 字` : '未写正文'}</div></div>
                <Icon name="chevron-right" size={13} />
              </button>
            ))}
            {!items.some(item => item.status === 'draft' || item.status === 'outline') ? <div className="hint" style={{ padding: '10px 0' }}>还没有正在写的内容。先记一条灵感。</div> : null}
          </section>
        </section>
        ) : null}
      </div>

      {toast ? (
        <div className="toast-wrap">
          <div className="toast" role="status"><Icon name="check" size={13} /><span>{toast}</span></div>
        </div>
      ) : null}
      {mediaPreview ? (
        <div className="overlay-root">
          <div className="scrim" onClick={() => setMediaPreview(null)} />
          <div className="media-viewer" role="dialog" aria-modal="true" aria-label="素材预览">
            <header>
              <div>
                <span className="mono">{mediaPreview.kind === 'video' ? '视频素材' : '图片素材'}</span>
                <h2>{mediaPreview.title}</h2>
              </div>
              <button className="icon-btn" type="button" aria-label="关闭素材预览" onClick={() => setMediaPreview(null)}>
                <Icon name="x" size={14} />
              </button>
            </header>
            <div className="media-viewer-body">
              {mediaPreview.kind === 'video'
                ? <video src={mediaPreview.src} controls autoPlay playsInline />
                : <img src={mediaPreview.src} alt={mediaPreview.title} />}
            </div>
          </div>
        </div>
      ) : null}
      {canvasImport ? (
        <div className="overlay-root">
          <div className="scrim" onClick={() => !importBusy && setCanvasImport(null)} />
          <form className="modal insp-import" onSubmit={event => void submitCanvasImport(event)}>
            <div className="modal-hd">
              <h2>导入到画布</h2>
              <button className="icon-btn" type="button" onClick={() => setCanvasImport(null)} aria-label="关闭导入" disabled={importBusy}><Icon name="x" size={14} /></button>
            </div>
            <div className="modal-bd">
              <div className="insp-import-types" role="tablist" aria-label="素材类型">
                {([
                  ['image', '图片', 'image'],
                  ['video', '视频', 'video'],
                  ['link', '网页', 'link'],
                  ['quote', '金句', 'quote'],
                  ['note', '笔记', 'text'],
                ] as const).map(([key, label, icon]) => (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={canvasImport === key}
                    className={canvasImport === key ? 'is-on' : ''}
                    key={key}
                    onClick={() => openImport(key)}
                  >
                    <Icon name={icon} size={14} />
                    {label}
                  </button>
                ))}
              </div>

              {canvasImport === 'image' || canvasImport === 'video' ? (
                <label className={`insp-drop${importFiles.length ? ' has-files' : ''}`}>
                  <input
                    type="file"
                    hidden
                    multiple
                    accept={canvasImport === 'video' ? 'video/mp4,video/quicktime,video/webm' : 'image/jpeg,image/png,image/webp,image/gif'}
                    onChange={event => setImportFiles([...event.target.files ?? []])}
                  />
                  <Icon name="upload" size={18} />
                  <b>{importFiles.length ? `已选择 ${importFiles.length} 个文件` : `点击选择${canvasImport === 'video' ? '视频' : '图片'}`}</b>
                  <span>也可以直接把文件拖到画布上</span>
                </label>
              ) : (
                <textarea
                  className="textarea"
                  rows={5}
                  autoFocus
                  value={importText}
                  onChange={event => setImportText(event.target.value)}
                  placeholder={
                    canvasImport === 'link'
                      ? '粘贴网页链接，例如 https://example.com/article'
                      : canvasImport === 'quote'
                        ? '粘贴原句，标好出处；改写留给后面'
                        : '记一段笔记、一个想法，或粘贴一段文字'
                  }
                  aria-label="导入内容"
                />
              )}
            </div>
            <div className="modal-ft">
              <button className="btn btn-ghost btn-sm" type="button" onClick={() => setCanvasImport(null)} disabled={importBusy}>取消</button>
              <button
                className="btn btn-primary btn-sm"
                type="submit"
                disabled={importBusy || (canvasImport === 'image' || canvasImport === 'video' ? !importFiles.length : !importText.trim())}
              >
                {importBusy ? '导入中…' : '放进画布'}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {quickItem ? (
        <QuickDraftModal
          item={quickItem}
          format={snapshot?.state.draftFormat ?? 'article'}
          styleId={snapshot?.state.activeStyleId ?? 'ai-tech'}
          onClose={() => setQuickItem(null)}
          onStarted={(itemId, jobId, mock) => {
            setQuickItem(null)
            navigate(`/studio/${itemId}`, { state: { jobId, mock } })
          }}
        />
      ) : null}
    </div>
  )
}
