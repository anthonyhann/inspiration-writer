import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Item } from '@iw/core'
import { cardSize, scatterLayout } from '../lib/canvasLayout.ts'
import { useCamera } from '../lib/useCamera.ts'
import { CoverArt } from './CoverArt.tsx'
import { Icon } from './Icon.tsx'

const CHANNEL_CLASS: Record<string, string> = {
  小红书: 'xhs', 抖音: 'douyin', B站: 'bili', 视频号: 'sph', 公众号: 'wx',
  知乎: 'zhihu', 掘金: 'juejin', X: 'x', 微博: 'weibo', 今日头条: 'toutiao',
}

const KIND_LABEL: Record<string, string> = {
  note: '文字', quote: '金句', link: '链接', image: '图片', video: '视频',
}

export interface CanvasCardProps {
  item: Item
  pos: { x: number; y: number; r: number }
  onOpen: (item: Item) => void
  onDraft: (item: Item) => void
  onPreview: (preview: { kind: 'image' | 'video'; src: string; title: string }) => void
}

function CanvasCard({ item, pos, onOpen, onDraft, onPreview }: CanvasCardProps) {
  const mediaSrc = item.url?.startsWith('/files/') ? item.url : ''
  const size = cardSize(item)
  return (
    <div
      className={`cv-node cv-node--${item.kind}`}
      data-node={item.id}
      style={{ left: pos.x, top: pos.y, width: size.w, height: size.h } as React.CSSProperties}
      role="button"
      tabIndex={0}
      aria-label={`${KIND_LABEL[item.kind] ?? item.kind}：${item.title}`}
      onKeyDown={event => {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        onOpen(item)
      }}
    >
      <div className="cv-pop" style={{ '--r': `${pos.r}deg` } as React.CSSProperties}>
      {mediaSrc ? (
        <button
          type="button"
          className="cv-art"
          aria-label={item.kind === 'video' ? `播放 ${item.title}` : `查看 ${item.title}`}
          onClick={() => onPreview({ kind: item.kind === 'video' ? 'video' : 'image', src: mediaSrc, title: item.title })}
        >
          {item.kind === 'video'
            ? <video src={mediaSrc} muted loop playsInline preload="metadata" />
            : <img src={mediaSrc} alt={item.title} loading="lazy" draggable={false} />}
          {item.kind === 'video' ? <span className="cv-play"><Icon name="play" size={13} /></span> : null}
        </button>
      ) : null}
      <div className="cv-body">
        <div className="cv-kicker">
          <span className="cv-dot" style={CHANNEL_CLASS[item.platform ?? '']
            ? ({ '--pc': `var(--p-${CHANNEL_CLASS[item.platform!]})` } as React.CSSProperties)
            : undefined} />
          <span>{KIND_LABEL[item.kind] ?? item.kind}</span>
          <span className="cv-sep">·</span>
          <span>{item.platform ?? '渠道未定'}</span>
        </div>
        <h3 draggable={false}>{item.title}</h3>
        {item.kind !== 'image' && item.kind !== 'video' ? (
          <p>{item.body?.slice(0, 96) || '还没有补充内容'}</p>
        ) : null}
      </div>
      <div className="cv-hover">
        <button type="button" aria-label="打开" onClick={() => onOpen(item)}><Icon name="eye" size={13} /></button>
        <button type="button" aria-label="一键成稿" onClick={() => onDraft(item)}><Icon name="pen" size={13} /></button>
      </div>
      </div>
    </div>
  )
}

export interface InspirationCanvasProps {
  items: Item[]
  visible: Item[]
  hero: React.ReactNode
  toolbar: React.ReactNode
  onMove: (id: string, pos: { x: number; y: number; r: number }) => void
  onOpen: (item: Item) => void
  onDraft: (item: Item) => void
  onPreview: (preview: { kind: 'image' | 'video'; src: string; title: string }) => void
  onDropFiles: (files: File[]) => void
  onDropText: (text: string) => void
}

/**
 * 无限画布：世界坐标 + 摄像机。
 * 拖空白处平移、⌘+滚轮缩放、拖卡片移动（松手后落库）、拖入文件或文字直接建卡。
 */
export function InspirationCanvas({
  items, visible, hero, toolbar, onMove, onOpen, onDraft, onPreview, onDropFiles, onDropText,
}: InspirationCanvasProps) {
  const stageRef = useRef<HTMLDivElement | null>(null)
  const worldRef = useRef<HTMLDivElement | null>(null)
  const dragPos = useRef<Record<string, { x: number; y: number; r: number }>>({})
  const suppressClick = useRef(false)
  const entered = useRef(new Set<string>())
  const zoomLabelRef = useRef<HTMLSpanElement | null>(null)
  const syncZoomLabel = useCallback((scale: number) => {
    if (zoomLabelRef.current) zoomLabelRef.current.textContent = `${Math.round(scale * 100)}%`
  }, [])
  const { cam, flyTo, halt, zoomAt } = useCamera(stageRef, worldRef, syncZoomLabel)

  // 布局只跟「全部卡片」有关，筛选不会让墙重新洗牌
  const layoutKey = items.map(item => `${item.id}:${item.pos ? `${item.pos.x},${item.pos.y}` : ''}`).join('|')
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const layout = useMemo(() => scatterLayout(items), [layoutKey])

  const posOf = useCallback((item: Item) => {
    if (dragPos.current[item.id]) return dragPos.current[item.id]
    if (item.pos) return { x: item.pos.x, y: item.pos.y, r: item.pos.r ?? 0 }
    return layout[item.id] ?? { x: 0, y: 0, r: 0 }
  }, [layout])

  const stageBox = useCallback(() => {
    const el = stageRef.current
    if (!el) return { w: 1000, h: 700 }
    const w = el.clientWidth
    const h = el.clientHeight
    // 布局未完成时回退到视口尺寸，避免定位到负坐标
    if (w < 50 || h < 50) {
      return { w: window.innerWidth || 1000, h: window.innerHeight || 700 }
    }
    return { w, h }
  }, [])

  const frameHome = useCallback(() => {
    const { w, h } = stageBox()
    // 世界原点 (0,0) 是 Hero 中心，卡片用 translate(-50%,-50%) 以中心定位
    return { x: w / 2, y: h / 2 + 8, s: w < 760 ? 0.66 : w < 1040 ? 0.8 : w < 1400 ? 0.92 : 1 }
  }, [stageBox])

  // 初始定位到世界原点（Hero 所在）；等舞台有真实尺寸后再定位一次
  // 初始定位到世界原点（Hero 所在）：用 layout effect 确保在绘制前完成
  useLayoutEffect(() => {
    // 首帧 worldRef 可能还没挂载，用 effect 在 ref 就绪后定位
    flyTo(frameHome(), { instant: true })
    const settle = () => flyTo(frameHome(), { instant: true })
    const timer = window.setTimeout(settle, 0)
    const timer2 = window.setTimeout(settle, 80)
    return () => {
      window.clearTimeout(timer)
      window.clearTimeout(timer2)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 窗口尺寸变化时保持中心不漂移
  useEffect(() => {
    const el = stageRef.current
    if (!el) return undefined
    let last = el.clientWidth
    const observer = new ResizeObserver(() => {
      const delta = el.clientWidth - last
      last = el.clientWidth
      if (!delta) return
      const state = cam.current
      flyTo({ x: state.tx + delta / 2, y: state.ty, s: state.ts }, { stiffness: 140, damping: 24 })
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [cam, flyTo])

  // 新卡片可能落在屏幕外：相机跟过去
  const known = useRef<Set<string> | null>(null)
  useEffect(() => {
    const previous = known.current
    known.current = new Set(items.map(item => item.id))
    // 首次挂载只记录基线，不跟焦；否则初始定位会被覆盖
    if (!previous) return
    const added = items.find(item => !previous.has(item.id))
    if (!added) return
    const p = posOf(added)
    const size = cardSize(added)
    const { w, h } = stageBox()
    const state = cam.current
    const margin = 90
    const left = state.tx + state.ts * (p.x - size.w / 2)
    const right = state.tx + state.ts * (p.x + size.w / 2)
    const top = state.ty + state.ts * (p.y - size.h / 2)
    const bottom = state.ty + state.ts * (p.y + size.h / 2)
    const dx = left < margin ? margin - left : right > w - margin ? w - margin - right : 0
    const dy = top < margin ? margin - top : bottom > h - margin ? h - margin - bottom : 0
    if (dx || dy) flyTo({ x: state.tx + dx, y: state.ty + dy, s: state.ts })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items])

  // 滚轮：⌘ 缩放，普通滚轮平移
  useEffect(() => {
    const el = stageRef.current
    if (!el) return undefined
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const rect = el.getBoundingClientRect()
      if (event.ctrlKey || event.metaKey) {
        zoomAt(Math.exp(-event.deltaY * 0.01), event.clientX - rect.left, event.clientY - rect.top)
      } else {
        const state = cam.current
        flyTo({ x: state.tx - event.deltaX, y: state.ty - event.deltaY, s: state.ts }, { instant: true })
      }
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [cam, flyTo, zoomAt])

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    const target = event.target as HTMLElement
    if (target.closest('input, textarea, button:not(.cv-art), .cv-hover, .cv-toolbar')) return
    const cardEl = target.closest('[data-node]') as HTMLElement | null
    const stageEl = event.currentTarget
    const startX = event.clientX
    const startY = event.clientY
    let moved = false
    suppressClick.current = false
    halt()
    stageEl.setPointerCapture(event.pointerId)

    if (cardEl) {
      const id = cardEl.dataset.node!
      const item = items.find(row => row.id === id)
      if (!item) {
        stageEl.releasePointerCapture(event.pointerId)
        return
      }
      const fallback = posOf(item)
      const inlineLeft = Number.parseFloat(cardEl.style.left)
      const inlineTop = Number.parseFloat(cardEl.style.top)
      const origin = {
        x: Number.isFinite(inlineLeft) ? inlineLeft : fallback.x,
        y: Number.isFinite(inlineTop) ? inlineTop : fallback.y,
        r: fallback.r,
      }
      const scale = cam.current.s
      let finished = false
      const handleCardMove = (moveEvent: PointerEvent) => {
        const dx = (moveEvent.clientX - startX) / scale
        const dy = (moveEvent.clientY - startY) / scale
        if (!moved && Math.hypot(dx, dy) < 4) return
        if (!moved) {
          moved = true
          cardEl.classList.add('is-dragging')
          suppressClick.current = true
        }
        const next = { x: origin.x + dx, y: origin.y + dy, r: origin.r }
        dragPos.current[id] = next
        cardEl.style.left = `${next.x}px`
        cardEl.style.top = `${next.y}px`
      }
      const finishCardDrag = (commit: boolean) => {
        if (finished) return
        finished = true
        window.removeEventListener('pointermove', handleCardMove)
        window.removeEventListener('pointerup', handleCardUp)
        window.removeEventListener('pointercancel', handleCardCancel)
        window.removeEventListener('blur', handleCardBlur)
        if (stageEl.hasPointerCapture(event.pointerId)) stageEl.releasePointerCapture(event.pointerId)
        cardEl.classList.remove('is-dragging')
        if (!moved) return
        const next = dragPos.current[id]
        delete dragPos.current[id]
        setTimeout(() => { suppressClick.current = false }, 0)
        if (!commit) {
          cardEl.style.left = `${origin.x}px`
          cardEl.style.top = `${origin.y}px`
        }
        if (commit && next) onMove(id, next)
      }
      const handleCardUp = () => finishCardDrag(true)
      const handleCardCancel = () => finishCardDrag(false)
      const handleCardBlur = () => finishCardDrag(true)
      window.addEventListener('pointermove', handleCardMove)
      window.addEventListener('pointerup', handleCardUp)
      window.addEventListener('pointercancel', handleCardCancel)
      window.addEventListener('blur', handleCardBlur)
      return
    }

    // 拖空白处：平移，带惯性
    const panState = cam.current
    const baseX = panState.x
    const baseY = panState.y
    let lastX = startX
    let lastY = startY
    let lastT = performance.now()
    let vx = 0
    let vy = 0
    stageRef.current?.classList.add('is-panning')
    let finished = false
    const handlePanMove = (moveEvent: PointerEvent) => {
      if (Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY) > 4) moved = true
      const now = performance.now()
      const dt = Math.max(now - lastT, 1)
      vx = (moveEvent.clientX - lastX) / dt
      vy = (moveEvent.clientY - lastY) / dt
      lastX = moveEvent.clientX
      lastY = moveEvent.clientY
      lastT = now
      flyTo({ x: baseX + moveEvent.clientX - startX, y: baseY + moveEvent.clientY - startY, s: panState.s }, { instant: true })
    }
    const finishPan = () => {
      if (finished) return
      finished = true
      window.removeEventListener('pointermove', handlePanMove)
      window.removeEventListener('pointerup', handlePanUp)
      window.removeEventListener('pointercancel', handlePanCancel)
      window.removeEventListener('blur', handlePanBlur)
      if (stageEl.hasPointerCapture(event.pointerId)) stageEl.releasePointerCapture(event.pointerId)
      stageRef.current?.classList.remove('is-panning')
      if (moved) flyTo({ x: cam.current.x + vx * 180, y: cam.current.y + vy * 180, s: cam.current.s }, { stiffness: 42, damping: 13 })
    }
    const handlePanUp = () => finishPan()
    const handlePanCancel = () => finishPan()
    const handlePanBlur = () => finishPan()
    window.addEventListener('pointermove', handlePanMove)
    window.addEventListener('pointerup', handlePanUp)
    window.addEventListener('pointercancel', handlePanCancel)
    window.addEventListener('blur', handlePanBlur)
  }

  return (
    <div
      className="cv-stage"
      ref={stageRef}
      onPointerDown={onPointerDown}
      onDragOver={event => event.preventDefault()}
      onDrop={event => {
        event.preventDefault()
        const files = [...(event.dataTransfer?.files ?? [])]
        if (files.length) {
          onDropFiles(files)
          return
        }
        const text = event.dataTransfer?.getData('text/plain')?.trim()
        if (text) onDropText(text)
      }}
    >
      <div className="cv-world" ref={worldRef}>
        <div className="cv-hero-anchor">{hero}</div>
        {visible.map(item => (
          <CanvasCard
            key={item.id}
            item={item}
            pos={posOf(item)}
            onOpen={target => { if (!suppressClick.current) onOpen(target) }}
            onDraft={onDraft}
            onPreview={preview => { if (!suppressClick.current) onPreview(preview) }}
          />
        ))}
      </div>
      <div className="cv-toolrow" onPointerDown={event => event.stopPropagation()}>
        <button type="button" aria-label="缩小" title="缩小" onClick={() => zoomAt(0.8, stageBox().w / 2, stageBox().h / 2, false)}>
          <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4"><path d="M3 8h10"/></svg>
        </button>
        <button type="button" aria-label="回到中心" title="回到中心" onClick={() => flyTo(frameHome())}>
          <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.2"><circle cx="8" cy="8" r="4.4"/><path d="M8 1.4v2M8 12.6v2M1.4 8h2M12.6 8h2"/></svg>
        </button>
        <button type="button" aria-label="放大" title="放大" onClick={() => zoomAt(1.25, stageBox().w / 2, stageBox().h / 2, false)}>
          <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4"><path d="M3 8h10M8 3v10"/></svg>
        </button>
        <span className="cv-zoom-value" ref={zoomLabelRef}>100%</span>
      </div>
      <div className="cv-toolbar">{toolbar}</div>
    </div>
  )
}
