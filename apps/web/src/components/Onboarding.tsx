import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api.ts'
import { Icon } from './Icon.tsx'

const STEPS = [
  { n: '01', title: '接上你的模型', detail: '设置 → 模型连接：本机已登录的 CLI 自动扫描，远程 API 可存多套。', icon: 'terminal' },
  { n: '02', title: '记下第一条灵感', detail: '首页输入台一句话就够，渠道可以先不选。', icon: 'spark' },
  { n: '03', title: '选 Skill 生成成稿', detail: '写稿台按体裁挑写作 Skill，先策划结构，再写成可直接发布的稿子。', icon: 'pen' },
  { n: '04', title: '排期', detail: '给成稿一个发布时间，拖拽改期；本版本专注内容生产，不做自动发布。', icon: 'calendar' },
]

export function Onboarding() {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [ready, setReady] = useState(false)

  // 桌面版每次启动端口会变，localStorage 按源隔离会丢标记；
  // 以本机 SQLite 设置为准，localStorage 只作首屏兜底。
  useEffect(() => {
    api.settings()
      .then(result => {
        if (!result.settings.onboarded) {
          let localSeen = false
          try {
            localSeen = localStorage.getItem('iw.onboarded') === '1'
          } catch {
            localSeen = false
          }
          if (!localSeen) setOpen(true)
        }
      })
      .catch(() => undefined)
      .finally(() => {
        setReady(true)
      })
  }, [])

  function close() {
    try {
      localStorage.setItem('iw.onboarded', '1')
    } catch {
      // Ignore storage failures in private contexts.
    }
    setOpen(false)
    void api.updateSettings({ onboarded: true }).catch(() => undefined)
  }

  if (!ready || !open) return null

  return (
    <div className="overlay-root">
      <div className="scrim" onClick={close} />
      <div className="modal" role="dialog" aria-modal="true" aria-label="开始使用" style={{ width: 'min(520px, calc(100vw - 32px))' }}>
        <div className="row" style={{ gap: 9 }}>
          <span className="badge badge--accent badge--mono">WELCOME</span>
          <span className="mono" style={{ color: 'var(--ink-4)' }}>本机优先 · 数据不上云</span>
        </div>
        <h2 style={{ marginTop: 12, fontSize: 24 }}>先把一条灵感，走完整条产线。</h2>
        <p>不用先学完全部功能。按这四步走一遍，你就知道这个工作台怎么用。</p>
        <div className="stack mt-3" style={{ gap: 0 }}>
          {STEPS.map(step => (
            <div className="row" key={step.n} style={{ alignItems: 'flex-start', gap: 10, padding: '11px 0', borderTop: '1px solid var(--line-soft)' }}>
              <span className="mono" style={{ width: 22, paddingTop: 2, color: 'var(--ink-4)' }}>{step.n}</span>
              <Icon name={step.icon} size={14} />
              <div style={{ flex: 1 }}>
                <b style={{ fontSize: 12 }}>{step.title}</b>
                <div className="hint" style={{ marginTop: 3, lineHeight: 1.6 }}>{step.detail}</div>
              </div>
            </div>
          ))}
        </div>
        <div className="modal-ft">
          <button className="btn btn-ghost" type="button" onClick={close}>先随便看看</button>
          <button className="btn btn-secondary" type="button" onClick={() => { close(); navigate('/settings') }}>去配模型</button>
          <button className="btn btn-primary" type="button" onClick={() => { close(); navigate('/') }}>开始记灵感<Icon name="arrow" size={14} /></button>
        </div>
      </div>
    </div>
  )
}
