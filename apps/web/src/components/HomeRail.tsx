import type { Item } from '@iw/core'
import { Icon } from './Icon.tsx'

export interface HomeRailProps {
  items: Item[]
  scheduledCount: number
  inboxInput: React.RefObject<HTMLInputElement | null>
  inboxFile: File | null
  inboxPreview: string
  inboxDragging: boolean
  inboxNote: string
  inboxBusy: boolean
  onChooseInboxFile: (file: File | undefined) => void
  onInboxDragging: (dragging: boolean) => void
  onInboxNote: (note: string) => void
  onUploadInbox: () => void
}

/** 首页右栏：收集箱 + 本周节奏。 */
export function HomeRail({
  items, scheduledCount, inboxInput, inboxFile, inboxPreview, inboxDragging,
  inboxNote, inboxBusy, onChooseInboxFile, onInboxDragging, onInboxNote, onUploadInbox,
}: HomeRailProps) {
  return (
    <aside className="home-rail" aria-label="收集箱与本周节奏">
      <section className="card hb-card">
        <div className="hb-head"><b>收集箱</b><span className="mono">待整理</span></div>
        <input
          ref={inboxInput}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime,video/webm"
          hidden
          onChange={event => {
            onChooseInboxFile(event.target.files?.[0])
            event.target.value = ''
          }}
        />
        {!inboxFile ? (
          <div
            className={`drop inbox-drop${inboxDragging ? ' is-over' : ''}`}
            role="button"
            tabIndex={0}
            onClick={() => inboxInput.current?.click()}
            onKeyDown={event => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                inboxInput.current?.click()
              }
            }}
            onDragOver={event => {
              event.preventDefault()
              onInboxDragging(true)
            }}
            onDragLeave={() => onInboxDragging(false)}
            onDrop={event => {
              event.preventDefault()
              onInboxDragging(false)
              onChooseInboxFile(event.dataTransfer.files[0])
            }}
          >
            <Icon name="upload" size={17} />
            <b>把图片或视频拖进来</b>
            <span>也可以点击选择 · 支持常见图片与视频格式</span>
          </div>
        ) : (
          <div
            className="inbox-upload"
            onDragOver={event => {
              event.preventDefault()
              onInboxDragging(true)
            }}
            onDragLeave={() => onInboxDragging(false)}
            onDrop={event => {
              event.preventDefault()
              onInboxDragging(false)
              onChooseInboxFile(event.dataTransfer.files[0])
            }}
          >
            <div className="inbox-file">
              <div className="inbox-file-art">
                {inboxFile.type.startsWith('video/')
                  ? <video src={inboxPreview} muted playsInline preload="metadata" />
                  : <img src={inboxPreview} alt="" />}
              </div>
              <div className="grow">
                <b title={inboxFile.name}>{inboxFile.name}</b>
                <span>{(inboxFile.size / 1024 / 1024).toFixed(1)} MB · {inboxFile.type.startsWith('video/') ? '视频' : '图片'}</span>
              </div>
              <button className="icon-btn" type="button" aria-label="移除素材" onClick={() => onChooseInboxFile(undefined)}>
                <Icon name="x" size={12} />
              </button>
            </div>
            <textarea
              className="textarea inbox-note"
              rows={3}
              value={inboxNote}
              onChange={event => onInboxNote(event.target.value)}
              maxLength={2000}
              placeholder="一句话写下这条素材为什么值得留：拍到了什么、想讲什么、能用在哪儿。"
              aria-label="素材灵感"
            />
            <button className="btn btn-primary btn-sm inbox-submit" type="button" onClick={onUploadInbox} disabled={inboxBusy}>
              <Icon name="upload" size={12} />{inboxBusy ? '正在收进灵感箱…' : '收进灵感箱'}
            </button>
          </div>
        )}
        <div className="mt-2"><div className="hint">图片、视频与一句话会保存在本机，并生成一张待整理灵感卡。</div></div>
      </section>
      <section className="card hb-card">
        <div className="hb-head"><b>本周节奏</b><span className="mono">{scheduledCount} 条已排期</span></div>
        <div className="rhythm" aria-label="本周七天发布节奏">
          {Array.from({ length: 7 }, (_, index) => {
            const day = new Date()
            day.setHours(0, 0, 0, 0)
            day.setDate(day.getDate() - (6 - index))
            const next = new Date(day)
            next.setDate(day.getDate() + 1)
            const done = items.filter(item => {
              const at = item.scheduledAt ? Date.parse(item.scheduledAt) : 0
              return at >= day.getTime() && at < next.getTime()
            }).length
            return <div className="rb" key={index}><i className={done ? 'done' : ''} style={{ height: `${Math.max(8, Math.min(100, done * 32 + 8))}%` }} /></div>
          })}
        </div>
        <div className="rb-days"><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span><span>日</span></div>
        <div className="rhythm-legend"><span><i style={{ background: 'var(--ink)' }} />已排期</span><span><i style={{ background: 'color-mix(in oklab,var(--ink) 13%,var(--panel))' }} />空档</span><a className="link-quiet" href="/schedule" style={{ marginLeft: 'auto' }}>打开排期 →</a></div>
      </section>
    </aside>
  )
}
