import { useEffect, useMemo, useState } from 'react'
import type { AppSnapshot } from '@iw/shared'
import type { Item, Status } from '@iw/core'
import { useNavigate } from 'react-router-dom'
import { api, ApiError } from '../api.ts'
import { CoverArt } from '../components/CoverArt.tsx'
import { Icon } from '../components/Icon.tsx'
import { formatDay } from '../lib.ts'

const COLUMNS: { key: Status; label: string }[] = [
  { key: 'idea', label: '灵感' },
  { key: 'outline', label: '大纲' },
  { key: 'draft', label: '草稿' },
  { key: 'ready', label: '待发布' },
  { key: 'published', label: '已发布' },
]

const FILTERS: { key: 'all' | Status; label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'idea', label: '灵感' },
  { key: 'outline', label: '大纲' },
  { key: 'draft', label: '草稿' },
  { key: 'ready', label: '待发' },
  { key: 'published', label: '已发' },
]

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

const PLATFORM_CLASS: Record<string, string> = {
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

function platform(item: Item): string {
  return item.platform ?? ''
}

function when(item: Item): string {
  if (!item.scheduledAt) return '—'
  return new Intl.DateTimeFormat('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(item.scheduledAt))
}

function source(item: Item): string {
  return item.tags[0] ?? '本机'
}

function Card({ item, onOpen, onDragStart }: { item: Item; onOpen: () => void; onDragStart: () => void }) {
  const plat = platform(item)
  return (
    <article
      className="bcard"
      draggable
      onDragStart={event => {
        event.dataTransfer.effectAllowed = 'move'
        onDragStart()
      }}
      onClick={onOpen}
    >
      {item.kind === 'quote' ? (
        <div className="b-art cover cover--16x9"><span className="mono" style={{ display: 'grid', placeItems: 'center', height: '100%', fontSize: 8, color: 'var(--ink-4)' }}>QUOTE</span></div>
      ) : (
        <CoverArt kind={ART[item.kind]} className="b-art cover--16x9" />
      )}
      <div className="b-body">
        <h3>{item.title}</h3>
        <div className="b-meta">
          {plat ? <><span className={`platform platform--${PLATFORM_CLASS[plat] ?? 'wx'}`}>{plat}</span><span className="dot" /></> : null}
          <span>{when(item)}</span>
        </div>
        <div className="b-foot"><span className="mono">{TYPE_LABEL[item.kind]} · {source(item)}</span><span className="b-open">打开</span></div>
      </div>
    </article>
  )
}

export function Content() {
  const navigate = useNavigate()
  const [snapshot, setSnapshot] = useState<AppSnapshot | null>(null)
  const [filter, setFilter] = useState<'all' | Status>('all')
  const [view, setView] = useState<'board' | 'table'>('board')
  const [query, setQuery] = useState('')
  const [toast, setToast] = useState('')
  const [dragged, setDragged] = useState<string | null>(null)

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

  const items = snapshot?.state.items ?? []
  const counts = useMemo(() => {
    const result: Record<string, number> = { all: items.length }
    for (const column of COLUMNS) result[column.key] = items.filter(item => item.status === column.key).length
    return result
  }, [items])

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return items.filter(item => {
      if (filter !== 'all' && item.status !== filter) return false
      if (!needle) return true
      return `${item.title} ${item.body} ${source(item)} ${TYPE_LABEL[item.kind]} ${platform(item)}`.toLowerCase().includes(needle)
    })
  }, [items, filter, query])

  async function moveTo(status: Status) {
    if (!dragged) return
    const item = items.find(row => row.id === dragged)
    setDragged(null)
    if (!item || item.status === status) return
    try {
      await api.ops('拖拽改状态', [{ op: 'set_status', id: item.id, status }], 'ui')
      setToast(`《${item.title}》已移到「${STATUS_LABEL[status]}」`)
      await load()
    } catch (cause) {
      setToast(cause instanceof ApiError ? cause.message : '改状态失败')
    }
  }

  return (
    <div className="content-wrap">
      <header className="c-head">
        <div>
          <div className="eyebrow">创作 · 内容库</div>
          <h1>内容</h1>
          <p className="sub">共 <b>{items.length}</b> 条 · <b>{counts.idea ?? 0}</b> 个灵感待推进 · <b>{counts.draft ?? 0}</b> 篇正在写 · <b>{counts.published ?? 0}</b> 篇已发布</p>
        </div>
        <div className="c-actions">
          <label className="search" aria-label="搜索内容">
            <Icon name="search" size={13} />
            <input value={query} onChange={event => setQuery(event.target.value)} placeholder="搜索标题、标签、平台" />
          </label>
          <div className="view-switch" role="group" aria-label="视图">
            <button type="button" aria-pressed={view === 'board'} onClick={() => setView('board')}><Icon name="grid" size={12} />看板</button>
            <button type="button" aria-pressed={view === 'table'} onClick={() => setView('table')}><Icon name="list" size={12} />表格</button>
          </div>
          <button className="btn btn-primary btn-sm" type="button" onClick={() => navigate('/')}>记一条灵感</button>
        </div>
      </header>

      <section className="c-stats" aria-label="内容概览">
        <div className="c-stat"><div className="k">ALL ITEMS</div><div className="v">{items.length}<small>条</small></div></div>
        <div className="c-stat"><div className="k">待推进</div><div className="v">{counts.idea ?? 0}<small>个灵感</small></div></div>
        <div className="c-stat"><div className="k">本周要发</div><div className="v">{(counts.draft ?? 0) + (counts.ready ?? 0)}<small>条</small></div></div>
        <div className="c-stat"><div className="k">已发布</div><div className="v">{counts.published ?? 0}<small>篇</small></div></div>
      </section>

      <div className="c-toolbar">
        <div className="chip-row" role="group" aria-label="按状态筛选">
          {FILTERS.map(item => (
            <button className={`chip${filter === item.key ? ' is-on' : ''}`} type="button" key={item.key} onClick={() => setFilter(item.key)}>
              {item.label}<span className="filter-count">{item.key === 'all' ? items.length : counts[item.key] ?? 0}</span>
            </button>
          ))}
        </div>
        <span className="mono" style={{ marginLeft: 'auto', color: 'var(--ink-4)', fontSize: 9 }}>拖拽卡片可改状态 · 本机数据</span>
      </div>

      {view === 'board' ? (
        <div className="board">
          {COLUMNS.map(column => {
            const list = visible.filter(item => item.status === column.key)
            return (
              <section
                className="bcol"
                key={column.key}
                aria-label={column.label}
                onDragOver={event => { event.preventDefault(); event.currentTarget.classList.add('is-over') }}
                onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node)) event.currentTarget.classList.remove('is-over') }}
                onDrop={event => { event.preventDefault(); event.currentTarget.classList.remove('is-over'); void moveTo(column.key) }}
              >
                <div className="bcol-hd">
                  <span className="st-dot" data-s={STATUS_LABEL[column.key]} />
                  <span className="lbl">{column.label}</span>
                  <span className="n">{list.length}</span>
                  <button className="plus" type="button" aria-label="记一条新内容" onClick={() => navigate('/')}><Icon name="plus" size={11} /></button>
                </div>
                <div className="bcards">
                  {list.map(item => (
                    <Card
                      key={item.id}
                      item={item}
                      onOpen={() => navigate(`/studio/${item.id}`)}
                      onDragStart={() => setDragged(item.id)}
                    />
                  ))}
                  {!list.length ? <div className="hint" style={{ padding: '10px 6px', fontSize: 10 }}>拖到这里</div> : null}
                </div>
              </section>
            )
          })}
        </div>
      ) : (
        <div className="c-table">
          <table>
            <thead><tr><th style={{ width: 36 }} /><th>内容</th><th style={{ width: 88 }}>状态</th><th style={{ width: 84 }}>平台</th><th style={{ width: 148 }}>排期</th><th style={{ width: 88 }}>记录于</th></tr></thead>
            <tbody>
              {visible.map(item => (
                <tr key={item.id} onClick={() => navigate(`/studio/${item.id}`)}>
                  <td><div className="tthumb">{item.kind === 'quote' ? <span className="mono">文</span> : <CoverArt kind={ART[item.kind]} />}</div></td>
                  <td><div className="tt"><b>{item.title}</b><span>{TYPE_LABEL[item.kind]} · {source(item)}</span></div></td>
                  <td><span className="status-pill"><span className="st-dot" data-s={STATUS_LABEL[item.status]} />{STATUS_LABEL[item.status]}</span></td>
                  <td className="nowrap">{platform(item) ? <span className={`platform platform--${PLATFORM_CLASS[platform(item)] ?? 'wx'}`}>{platform(item)}</span> : '—'}</td>
                  <td className="nowrap mono" style={{ fontSize: 10, color: 'var(--ink-3)' }}>{formatDay(item.scheduledAt)}</td>
                  <td className="nowrap" style={{ color: 'var(--ink-4)', fontSize: 11 }}>{when(item)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {toast ? (
        <div className="toast-wrap">
          <div className="toast" role="status"><Icon name="check" size={13} /><span>{toast}</span></div>
        </div>
      ) : null}
    </div>
  )
}
