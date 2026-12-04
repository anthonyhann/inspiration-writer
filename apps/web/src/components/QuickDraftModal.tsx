import { useEffect, useState } from 'react'
import type { DraftFormat, Item } from '@iw/core'
import { api, ApiError } from '../api.ts'
import { Icon } from './Icon.tsx'

interface QuickDraftModalProps {
  item: Item
  format: DraftFormat
  styleId: string
  onClose: () => void
  onStarted: (itemId: string, jobId: string, mock: boolean) => void
}

function dayLabel(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '今天'
  return `${date.getMonth() + 1}月${date.getDate()}日`
}

export function QuickDraftModal({ item, format, styleId, onClose, onStarted }: QuickDraftModalProps) {
  const [withTitle, setWithTitle] = useState(true)
  const [withScript, setWithScript] = useState(true)
  const [withStoryboard, setWithStoryboard] = useState(true)
  const [withImages, setWithImages] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) onClose()
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [busy, onClose])

  async function start() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const started = await api.produce(item.id, {
        format,
        styleId,
        imageCount: withImages ? 3 : 0,
        shotCount: withStoryboard ? 6 : 0,
        withScript,
        withTitle,
      })
      onStarted(item.id, started.jobId, started.mock)
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : '成稿启动失败')
      setBusy(false)
    }
  }

  return (
    <>
      <button className="scrim qd-scrim" type="button" aria-label="关闭成稿选项" onClick={() => { if (!busy) onClose() }} />
      <section className="modal qd-modal" role="dialog" aria-modal="true" aria-labelledby="quick-draft-title">
        <header className="qd-top">
          <div className="qd-eyebrow">灵感 · {dayLabel(item.createdAt)}</div>
          <h2 id="quick-draft-title" className="qd-title">{item.title}</h2>
          <p className="qd-copy">{item.body || '这条灵感还没有补充正文，先按标题成稿。'}</p>
        </header>

        <div className="qd-options" role="group" aria-label="成稿内容">
          <button className="qd-option" type="button" aria-pressed={withTitle} onClick={() => setWithTitle(value => !value)} disabled={busy}>
            <span className="qd-check">{withTitle ? <Icon name="check" size={11} /> : null}</span>
            <span className="qd-label">标题和封面字</span>
            <span className="qd-meta">策划案</span>
          </button>
          <button className="qd-option" type="button" aria-pressed={withScript} onClick={() => setWithScript(value => !value)} disabled={busy}>
            <span className="qd-check">{withScript ? <Icon name="check" size={11} /> : null}</span>
            <span className="qd-label">{format === 'script' ? '口播脚本' : '正文文章'}</span>
            <span className="qd-meta">{withScript ? (format === 'script' ? '直接可拍' : '直接可发') : '只出策划'}</span>
          </button>
          <button className="qd-option" type="button" aria-pressed={withImages} onClick={() => setWithImages(value => !value)} disabled={busy} title="成稿后按配图规划调用 AI 图片模型">
            <span className="qd-check">{withImages ? <Icon name="check" size={11} /> : null}</span>
            <span className="qd-label">封面和配图</span>
            <span className="qd-meta">{withImages ? '3 张 · 成稿后可 AI 生图' : '这次不规划'}</span>
          </button>
          <button className="qd-option" type="button" aria-pressed={withStoryboard} onClick={() => setWithStoryboard(value => !value)} disabled={busy}>
            <span className="qd-check">{withStoryboard ? <Icon name="check" size={11} /> : null}</span>
            <span className="qd-label">分镜</span>
            <span className="qd-meta">{withStoryboard ? '0/6 · 和正文同步' : '这次不生成'}</span>
          </button>
        </div>

        {error ? <div className="qd-error" role="alert">{error}</div> : null}

        <footer className="qd-footer">
          <button className="btn btn-ghost" type="button" onClick={onClose} disabled={busy}>取消</button>
          <button className="btn btn-primary" type="button" onClick={() => void start()} disabled={busy || (!withTitle && !withScript && !withStoryboard)}>
            {busy ? '正在开始…' : '开始成稿'}
          </button>
        </footer>
      </section>
    </>
  )
}
