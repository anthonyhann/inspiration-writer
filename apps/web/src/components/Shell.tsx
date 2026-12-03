import { useEffect, useMemo, useState } from 'react'
import type { AppSnapshot, User } from '@iw/shared'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { api } from '../api.ts'
import { applyPreferences } from '../preferences.ts'
import { Icon } from './Icon.tsx'
import { Onboarding } from './Onboarding.tsx'

const TOPBAR = [
  { id: 'inspiration', label: '灵感', href: '/' },
  { id: 'content', label: '内容', href: '/content' },
  { id: 'schedule', label: '排期', href: '/schedule' },
  { id: 'settings', label: '设置', href: '/settings' },
]

const PAGE_TITLE: Record<string, string> = {
  '/': '灵感',
  '/content': '内容',
  '/studio': '内容生产',
  '/schedule': '排期',
  '/settings': '设置',
}

function activeId(pathname: string): string {
  if (pathname.startsWith('/studio')) return 'content'
  if (pathname === '/') return 'inspiration'
  return TOPBAR.find(item => item.href !== '/' && pathname.startsWith(item.href))?.id ?? 'inspiration'
}

function pageTitle(pathname: string): string {
  return PAGE_TITLE[Object.keys(PAGE_TITLE).find(path => path !== '/' && pathname.startsWith(path)) ?? pathname] ?? '工作台'
}

export function Shell({ user }: { user: User }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [snapshot, setSnapshot] = useState<AppSnapshot | null>(null)
  const [theme, setTheme] = useState<'light' | 'dark'>(
    document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
  )
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [paletteQuery, setPaletteQuery] = useState('')
  const [timelineOpen, setTimelineOpen] = useState(false)
  const [dockOpen, setDockOpen] = useState(false)
  const [dockInput, setDockInput] = useState('')
  const [dockMessages, setDockMessages] = useState<string[]>([
    '我在。可以直接说改哪里，比如「标题更直接」「第 3 段压短」，或者让我把这条排到下周三。',
    '当前只是演示环境；W5 接入模型后，每句指令都会落进时间线，可单步回退。',
  ])
  const [accountOpen, setAccountOpen] = useState(false)

  const active = activeId(location.pathname)
  const title = pageTitle(location.pathname)
  const isFullBleed = location.pathname === '/' || location.pathname.startsWith('/studio')
  const emailInitial = user.email.slice(0, 1).toUpperCase()

  useEffect(() => {
    api.snapshot().then(setSnapshot).catch(() => undefined)
  }, [location.pathname])

  useEffect(() => {
    api.settings().then(result => applyPreferences(result.settings)).catch(() => undefined)
  }, [])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const meta = event.metaKey || event.ctrlKey
      if (meta && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setPaletteOpen(true)
      }
      if (meta && event.key.toLowerCase() === 'j') {
        event.preventDefault()
        setDockOpen(open => !open)
      }
      if (event.key === 'Escape') {
        setPaletteOpen(false)
        setTimelineOpen(false)
        setAccountOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    const openTimeline = () => setTimelineOpen(true)
    window.addEventListener('iw:open-timeline', openTimeline)
    return () => window.removeEventListener('iw:open-timeline', openTimeline)
  }, [])

  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    document.documentElement.dataset.theme = next
    localStorage.setItem('iw.theme', next)
  }

  function logout() {
    void api.logout().finally(() => window.location.reload())
  }

  function sendDock(text: string) {
    const value = text.trim()
    if (!value) return
    setDockMessages(messages => [
      ...messages,
      `你：${value}`,
      '收到。这句会走改稿链，结果以 diff 形式进时间线；W5 接入模型前，先只记录指令。',
    ])
    setDockInput('')
  }

  const paletteResults = useMemo(() => {
    const needle = paletteQuery.trim().toLowerCase()
    const pages = TOPBAR.filter(item => !needle || item.label.toLowerCase().includes(needle))
    const items = (snapshot?.state.items ?? []).filter(item =>
      !needle || `${item.title} ${item.body}`.toLowerCase().includes(needle),
    )
    return { pages, items }
  }, [paletteQuery, snapshot])

  return (
    <div className="app">
      <aside className="rail" id="rail" />
      <div className="main">
        <header className="topbar">
          <Link className="tn-brand" to="/" aria-label="灵感写手 · 回到灵感墙">
            灵感写手
          </Link>

          <nav className="tn-links" aria-label="主导航">
            <div className="tn-items">
              {TOPBAR.map(item => (
                <Link
                  key={item.id}
                  className="tn-link"
                  to={item.href}
                  aria-current={active === item.id ? 'page' : undefined}
                >
                  {item.label}
                </Link>
              ))}
            </div>
          </nav>

          <div className="tb-right">
            <span className="demo-chip" title="数据只存在这台电脑">本地数据</span>
            <button className="cmd-trigger cmd-trigger--nav" type="button" onClick={() => setPaletteOpen(true)}>
              <Icon name="search" size={13} />
              <span>搜索，或直接说</span>
              <span className="kbd">⌘K</span>
            </button>
            <button className="icon-btn" type="button" onClick={() => setTimelineOpen(true)} aria-label="最近操作与撤销" title="最近操作 ⌘H">
              <Icon name="clock" size={15} />
            </button>
            <button className="icon-btn" type="button" onClick={toggleTheme} aria-label="切换主题" title="切换主题">
              <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={15} />
            </button>
            {location.pathname === '/' ? (
              <button className="assist-trigger" type="button" onClick={() => setDockOpen(true)}>
                <Icon name="spark" size={12} />
                <span>助手</span>
              </button>
            ) : (
              <button className="icon-btn" type="button" onClick={() => setDockOpen(true)} aria-label="打开助手" title="助手 ⌘J">
                <Icon name="spark" size={15} />
              </button>
            )}
            <div className="acc">
              <button
                className="avatar"
                type="button"
                aria-haspopup="menu"
                aria-expanded={accountOpen}
                aria-label={`账号菜单：${user.email}`}
                onClick={() => setAccountOpen(open => !open)}
              >
                {emailInitial}
              </button>
              {accountOpen ? (
                <div className="acc-menu" role="menu">
                  <div className="acc-head">
                    <b>{user.email}</b>
                    <span>本机账号 · 数据留在这台电脑</span>
                  </div>
                  <button type="button" role="menuitem" onClick={() => { setAccountOpen(false); navigate('/settings') }}>
                    账号与安全
                  </button>
                  <div className="acc-sep" role="separator" />
                  <button type="button" role="menuitem" onClick={logout}>退出登录</button>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        <main className={isFullBleed ? 'page page--flush' : 'page'}>
          <Outlet />
        </main>
      </div>

      {paletteOpen ? (
        <div className="overlay-root">
          <div className="scrim" onClick={() => setPaletteOpen(false)} />
          <div className="palette" role="dialog" aria-modal="true" aria-label="搜索">
            <div className="palette-in">
              <Icon name="search" size={15} />
              <input
                autoFocus
                value={paletteQuery}
                onChange={event => setPaletteQuery(event.target.value)}
                placeholder="搜索页面或内容，或直接说…"
                aria-label="搜索"
              />
              <span className="kbd">esc</span>
            </div>
            <div className="palette-list">
              <div className="palette-group">页面</div>
              {paletteResults.pages.map(item => (
                <button
                  className="palette-item"
                  type="button"
                  key={item.id}
                  onClick={() => { setPaletteOpen(false); navigate(item.href) }}
                >
                  <Icon name="arrow" size={13} />
                  {item.label}
                  <span className="mono">打开</span>
                </button>
              ))}
              <div className="palette-group">内容</div>
              {paletteResults.items.slice(0, 7).map(item => (
                <button
                  className="palette-item"
                  type="button"
                  key={item.id}
                  onClick={() => { setPaletteOpen(false); navigate(`/studio/${item.id}`) }}
                >
                  <Icon name="folder" size={13} />
                  {item.title}
                  <span className="mono">写稿台</span>
                </button>
              ))}
              {!paletteResults.items.length ? <div className="hint pad-3">没有匹配的内容。</div> : null}
            </div>
            <div className="palette-ft"><span>↑↓ 选择</span><span>↵ 打开</span><span>esc 关闭</span></div>
          </div>
        </div>
      ) : null}

      {timelineOpen ? (
        <div className="overlay-root">
          <div className="scrim" onClick={() => setTimelineOpen(false)} />
          <aside className="drawer" role="dialog" aria-modal="true" aria-label="最近操作">
            <div className="drawer-hd">
              <div>
                <h2>最近操作</h2>
                <span className="mono" style={{ color: 'var(--ink-4)' }}>append-only · 回退只动自己那几行</span>
              </div>
              <div className="right">
                <button className="icon-btn" type="button" onClick={() => setTimelineOpen(false)} aria-label="关闭">
                  <Icon name="x" size={14} />
                </button>
              </div>
            </div>
            <div className="drawer-bd">
              <div className="tl-date">本机 · {(snapshot?.timeline ?? []).length} 步</div>
              <div className="tl-list">
                {(snapshot?.timeline ?? []).slice().reverse().map(entry => (
                  <div className={`tl-item tl-item--${entry.actor}`} key={entry.id}>
                    <div className="tl-top">
                      <span className="tl-seq">#{String(entry.seq).padStart(4, '0')}</span>
                      <em className="tl-actor">{entry.actor.toUpperCase()}</em>
                      <span className="tl-time">{new Date(entry.at).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                    <div className="tl-label">{entry.label}</div>
                    {entry.receipts[0]?.text ? <div className="tl-diff">{entry.receipts[0].text}</div> : null}
                  </div>
                ))}
                {!snapshot?.timeline.length ? <div className="hint pad-3">还没有操作记录。</div> : null}
              </div>
            </div>
          </aside>
        </div>
      ) : null}

      {dockOpen ? (
        <section className="dock" aria-label="助手">
          <div className="dock-hd">
            <Icon name="spark" size={15} />
            <div>
              <h2>助手</h2>
              <span className="dock-ctx">上下文 · {title}</span>
            </div>
            <div className="right">
              <button className="icon-btn" type="button" onClick={() => setDockOpen(false)} aria-label="收起助手">
                <Icon name="x" size={14} />
              </button>
            </div>
          </div>
          <div className="dock-bd">
            {dockMessages.map((message, index) => (
              <div className={message.startsWith('你：') ? 'msg msg--me' : 'msg msg--ai'} key={index}>
                {message.startsWith('你：') ? message.slice(2) : message}
              </div>
            ))}
          </div>
          <div className="dock-chips">
            {['标题更直接', '正文压到 800 字', '换封面大字', '排到下周三'].map(chip => (
              <button className="chip" type="button" key={chip} onClick={() => sendDock(chip)}>{chip}</button>
            ))}
          </div>
          <form
            className="dock-ft"
            onSubmit={event => {
              event.preventDefault()
              sendDock(dockInput)
            }}
          >
            <div className="dock-in">
              <textarea
                rows={1}
                value={dockInput}
                onChange={event => setDockInput(event.target.value)}
                placeholder="和助手说一句，慢慢改…"
                aria-label="给助手下指令"
              />
              <button className="icon-btn" type="submit" aria-label="发送">
                <Icon name="arrow" size={15} />
              </button>
            </div>
            <div className="dock-note"><Icon name="lock" size={10} /> W5 接入模型 · 现在只记录指令</div>
          </form>
        </section>
      ) : null}
      <Onboarding />
    </div>
  )
}
