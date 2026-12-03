import { useEffect, useMemo, useState, type CSSProperties, type DragEvent, type FormEvent } from 'react'
import { PLATFORMS, type Item, type Platform } from '@iw/core'
import { useNavigate } from 'react-router-dom'
import { api, ApiError } from '../api.ts'
import { Icon } from '../components/Icon.tsx'

const CHANNEL_CLASS: Record<string, string> = {
  小红书: 'xhs',
  抖音: 'douyin',
  B站: 'bili',
  视频号: 'sph',
  公众号: 'wx',
  知乎: 'zhihu',
  掘金: 'juejin',
  X: 'x',
  微博: 'weibo',
  今日头条: 'toutiao',
}

const STATUS_LABEL: Record<Item['status'], string> = {
  idea: '灵感',
  outline: '大纲',
  draft: '草稿',
  ready: '待发',
  published: '已发',
}

function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

function dateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function localDateTimeInput(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function timeOf(value?: string | null): string {
  if (!value) return '未排期'
  return new Intl.DateTimeFormat('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(value))
}

function weekOfYear(date: Date): number {
  const target = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
  const day = target.getUTCDay() || 7
  target.setUTCDate(target.getUTCDate() + 4 - day)
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1))
  return Math.ceil((((target.getTime() - yearStart.getTime()) / 86_400_000) + 1) / 7)
}

function channelOf(item: Item): string {
  return item.platform ?? '渠道未定'
}

export function Schedule() {
  const navigate = useNavigate()
  const [items, setItems] = useState<Item[]>([])
  const [platformFilter, setPlatformFilter] = useState('all')
  const [month, setMonth] = useState(() => {
    const now = new Date()
    return new Date(now.getFullYear(), now.getMonth(), 1)
  })
  const [modalOpen, setModalOpen] = useState(false)
  const [selectedItem, setSelectedItem] = useState('')
  const [dateInput, setDateInput] = useState(() => {
    const tomorrow = new Date()
    tomorrow.setDate(tomorrow.getDate() + 1)
    tomorrow.setHours(20, 0, 0, 0)
    return localDateTimeInput(tomorrow)
  })
  const [message, setMessage] = useState('')

  async function load() {
    try {
      const result = await api.snapshot()
      setItems(result.state.items)
    } catch (cause) {
      setMessage(cause instanceof ApiError ? cause.message : '加载失败')
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const today = new Date()
  const monthStart = new Date(month.getFullYear(), month.getMonth(), 1)
  const offset = (monthStart.getDay() + 6) % 7
  const gridStart = new Date(monthStart)
  gridStart.setDate(1 - offset)
  const days = Array.from({ length: 42 }, (_, index) => {
    const day = new Date(gridStart)
    day.setDate(gridStart.getDate() + index)
    return day
  })

  const visible = platformFilter === 'all' ? items : items.filter(item => channelOf(item) === platformFilter)
  const monthItems = visible.filter(item => item.scheduledAt
    && new Date(item.scheduledAt).getMonth() === month.getMonth()
    && new Date(item.scheduledAt).getFullYear() === month.getFullYear())
  const publishedThisMonth = visible.filter(item => item.status === 'published')
  const unscheduled = visible.filter(item => !item.scheduledAt)
  const nextItem = visible
    .filter(item => item.scheduledAt && item.status !== 'published')
    .sort((a, b) => Date.parse(a.scheduledAt!) - Date.parse(b.scheduledAt!))[0]
  const monthName = month.toLocaleString('en-US', { month: 'long' })
  const week = weekOfYear(today.getFullYear() === month.getFullYear() && today.getMonth() === month.getMonth() ? today : monthStart)

  async function scheduleItem(itemId: string, when: string) {
    try {
      const result = await api.ops('调整排期', [{
        op: 'schedule_item',
        id: itemId,
        scheduledAt: new Date(when).toISOString(),
      }], 'ui')
      setItems(result.state.items)
      setMessage('排期已更新')
    } catch (cause) {
      setMessage(cause instanceof ApiError ? cause.message : '排期失败')
    }
  }

  async function dropOn(day: Date, event: DragEvent) {
    event.preventDefault()
    const id = event.dataTransfer.getData('text/iw-item')
    if (!id) return
    const when = new Date(day)
    when.setHours(20, 0, 0, 0)
    await scheduleItem(id, when.toISOString())
  }

  async function submitNew(event: FormEvent) {
    event.preventDefault()
    if (!selectedItem) {
      setMessage('先选择一条要排期的内容')
      return
    }
    await scheduleItem(selectedItem, new Date(dateInput).toISOString())
    setModalOpen(false)
    setSelectedItem('')
  }

  const channelCounts = useMemo(() => {
    const counts: Record<string, number> = { all: items.length }
    for (const item of items) {
      const channel = channelOf(item)
      counts[channel] = (counts[channel] ?? 0) + 1
    }
    return counts
  }, [items])

  return (
    <div className="page-inner">
      <section className="mhead">
        <div>
          <div className="m-eyebrow">运营 · 排期 · {month.getFullYear()}</div>
          <h1 className="m-date"><span className="mnum">{String(month.getMonth() + 1).padStart(2, '0')}</span><span className="mword">{monthName}<span>W{week} · 本月 {monthItems.length} 条</span></span></h1>
        </div>
        <div className="mstats">
          <div className="mstat"><div className="k">待排期</div><div className="v">{unscheduled.length}<small>条</small></div></div>
          <div className="mstat"><div className="k">本月排期</div><div className="v">{monthItems.length}<small>条</small></div></div>
          <div className="mstat"><div className="k">已标记发布</div><div className="v">{publishedThisMonth.length}<small>条</small></div></div>
        </div>
        <div className="mactions">
          <button className="btn btn-ghost btn-sm" type="button" onClick={() => setMonth(new Date(today.getFullYear(), today.getMonth(), 1))}>今天</button>
          <div className="seg" role="group" aria-label="视图">
            <button type="button" aria-pressed="true">月</button>
            <button type="button" aria-pressed="false" onClick={() => setMessage('周视图下个版本接入')}>周</button>
          </div>
          <button className="btn btn-primary btn-sm" type="button" onClick={() => setModalOpen(true)}>新建排期</button>
        </div>
      </section>

      <div className="chan-legend">
        <span className="lg"><i style={{ background: 'var(--accent)' }} />排期 = 内容卡片</span>
        <span className="hint">本版本只做排期，不做自动发布</span>
        <span className="right row" style={{ gap: 5 }}>
          <span className="mono" style={{ color: 'var(--ink-4)' }}>渠道</span>
          <button className={`chip${platformFilter === 'all' ? ' is-on' : ''}`} type="button" onClick={() => setPlatformFilter('all')}>全部</button>
          {PLATFORMS.map(platform => (
            <button
              className={`chip${platformFilter === platform ? ' is-on' : ''}`}
              type="button"
              key={platform}
              onClick={() => setPlatformFilter(platform)}
            >
              {platform}<span className="filter-count">{channelCounts[platform] ?? 0}</span>
            </button>
          ))}
        </span>
      </div>

      <div className="sched">
        <section className="cal">
          <div className="cal-hd">
            <button className="icon-btn" type="button" aria-label="上个月" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><Icon name="chevron-left" size={13} /></button>
            <button className="icon-btn" type="button" aria-label="下个月" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><Icon name="chevron-right" size={13} /></button>
            <h2>{month.getFullYear()} 年 {month.getMonth() + 1} 月</h2>
            <span className="mono">W{week} · 本月 {monthItems.length} 条</span>
            <span className="right hint" style={{ fontSize: 9.5 }}>拖拽卡片可改期 · 点开进入内容生产</span>
          </div>
          <div className="dow"><span>MON</span><span>TUE</span><span>WED</span><span>THU</span><span>FRI</span><span>SAT</span><span>SUN</span></div>
          <div className="month">
            {days.map(day => {
              const dayItems = visible.filter(item => item.scheduledAt && sameDay(new Date(item.scheduledAt), day))
              return (
                <div
                  className={`day${day.getMonth() !== month.getMonth() ? ' is-out' : ''}${sameDay(day, today) ? ' is-today' : ''}`}
                  key={dateKey(day)}
                  data-day={dateKey(day)}
                  onDragOver={event => event.preventDefault()}
                  onDrop={event => void dropOn(day, event)}
                >
                  <div className="dnum">{day.getDate()}</div>
                  {dayItems.map(item => (
                    <div
                      className={`ev${item.status === 'published' ? ' ev--published' : item.status === 'ready' ? ' ev--review' : ''}`}
                      key={item.id}
                      draggable
                      onDragStart={event => event.dataTransfer.setData('text/iw-item', item.id)}
                      onClick={() => navigate(`/studio/${item.id}`)}
                      title={item.title}
                      style={{ '--pc': `var(--p-${CHANNEL_CLASS[channelOf(item)] ?? 'wechat'})` } as CSSProperties}
                    >
                      <span className="dot" />
                      <div>
                        <div className="t">{timeOf(item.scheduledAt)} · {channelOf(item)}</div>
                        <div className="n">{item.title}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )
            })}
          </div>
          <div className="cal-ft"><span className="hint">拖拽改期只改时间；状态仍在内容生产里推进。</span></div>
        </section>

        <aside className="sched-side">
          <section className="card side-card side-card--next">
            <div className="sc-hd"><b>下一条要发</b><span className="mono">NEXT</span></div>
            {nextItem ? (
              <div className="next">
                <div className="tm">{timeOf(nextItem.scheduledAt)}</div>
                <h3>{nextItem.title}</h3>
                <p className="hint">{channelOf(nextItem)} · {STATUS_LABEL[nextItem.status]}</p>
                <button className="btn btn-secondary btn-sm" type="button" onClick={() => navigate(`/studio/${nextItem.id}`)}>打开内容</button>
              </div>
            ) : <div className="hint" style={{ padding: 10 }}>还没有排期。先在内容里挑一条，点「新建排期」。</div>}
          </section>

          <section className="card side-card">
            <div className="sc-hd"><b>待排期</b><span className="mono">{unscheduled.length} 条</span></div>
            {unscheduled.slice(0, 8).map(item => (
              <div className="sched-job-row" key={item.id}>
                <div style={{ minWidth: 0 }}>
                  <div className="t">{item.title}</div>
                  <div className="mono">{channelOf(item)} · {STATUS_LABEL[item.status]}</div>
                </div>
                <button className="btn btn-ghost btn-sm" type="button" onClick={() => { setSelectedItem(item.id); setModalOpen(true) }}>排期</button>
              </div>
            ))}
            {!unscheduled.length ? <div className="hint" style={{ padding: 10 }}>没有待排期内容。</div> : null}
          </section>
        </aside>
      </div>

      {message ? <div className="toast-wrap"><div className="toast" role="status"><Icon name="check" size={13} /><span>{message}</span></div></div> : null}

      {modalOpen ? (
        <div className="overlay-root">
          <div className="scrim" onClick={() => setModalOpen(false)} />
          <form className="modal" onSubmit={submitNew}>
            <h2>新建排期</h2>
            <p>选一条内容，给它一个计划发布的时间。</p>
            <label className="field mt-3"><span>内容</span>
              <select className="select" value={selectedItem} onChange={event => setSelectedItem(event.target.value)}>
                <option value="">选择内容</option>
                {unscheduled.map(item => <option key={item.id} value={item.id}>{channelOf(item)} · {item.title}</option>)}
              </select>
            </label>
            <label className="field mt-2"><span>时间</span>
              <input className="input" type="datetime-local" value={dateInput} onChange={event => setDateInput(event.target.value)} />
            </label>
            <div className="modal-ft"><button className="btn btn-secondary" type="button" onClick={() => setModalOpen(false)}>取消</button><button className="btn btn-primary" type="submit" disabled={!selectedItem}>排期</button></div>
          </form>
        </div>
      ) : null}
    </div>
  )
}
