import { useCallback, useEffect, useRef } from 'react'

export interface CameraTarget {
  x: number
  y: number
  s: number
}

interface CameraState extends CameraTarget {
  vx: number
  vy: number
  vs: number
  tx: number
  ty: number
  ts: number
  raf: number
  stiffness: number
  damping: number
}

const MIN_SCALE = 0.3
const MAX_SCALE = 2.2

/**
 * 画布摄像机：用弹簧插值驱动 world 的 translate3d + scale。
 * 所有坐标都是「世界原点相对舞台左上角」的偏移，卡片用绝对坐标摆在 world 里。
 */
export function useCamera(
  stageRef: React.RefObject<HTMLDivElement | null>,
  worldRef: React.RefObject<HTMLDivElement | null>,
  onScaleChange?: (scale: number) => void,
) {
  const cam = useRef<CameraState>({
    x: 0, y: 0, s: 1, vx: 0, vy: 0, vs: 0,
    tx: 0, ty: 0, ts: 1, raf: 0, stiffness: 90, damping: 17,
  })

  const apply = useCallback(() => {
    const state = cam.current
    const world = worldRef.current
    const stage = stageRef.current
    if (!world || !stage) return
    world.style.transform = `translate3d(${state.x}px, ${state.y}px, 0) scale(${state.s})`
    stage.style.setProperty('--grid-size', `${28 * state.s}px`)
    stage.style.setProperty('--grid-x', `${state.x}px`)
    stage.style.setProperty('--grid-y', `${state.y}px`)
    onScaleChange?.(state.s)
  }, [onScaleChange, stageRef, worldRef])

  const tick = useCallback(() => {
    const state = cam.current
    const k = state.stiffness
    const d = state.damping
    const dt = 1 / 60
    state.vx += (k * (state.tx - state.x) - d * state.vx) * dt
    state.vy += (k * (state.ty - state.y) - d * state.vy) * dt
    state.vs += (k * (state.ts - state.s) - d * state.vs) * dt
    state.x += state.vx * dt
    state.y += state.vy * dt
    state.s += state.vs * dt
    apply()
    const idle = Math.abs(state.tx - state.x) < 0.2
      && Math.abs(state.ty - state.y) < 0.2
      && Math.abs(state.ts - state.s) < 0.0005
      && Math.abs(state.vx) + Math.abs(state.vy) < 0.5
    if (idle) {
      Object.assign(state, { x: state.tx, y: state.ty, s: state.ts, vx: 0, vy: 0, vs: 0, raf: 0 })
      apply()
      onScaleChange?.(state.ts)
      return
    }
    state.raf = requestAnimationFrame(tick)
  }, [apply, onScaleChange])

  const flyTo = useCallback((target: CameraTarget, options: { instant?: boolean; stiffness?: number; damping?: number } = {}) => {
    const state = cam.current
    state.tx = target.x
    state.ty = target.y
    state.ts = Math.max(MIN_SCALE, Math.min(MAX_SCALE, target.s))
    state.stiffness = options.stiffness ?? 90
    state.damping = options.damping ?? 17
    if (options.instant) {
      cancelAnimationFrame(state.raf)
      Object.assign(state, { x: state.tx, y: state.ty, s: state.ts, vx: 0, vy: 0, vs: 0, raf: 0 })
      apply()
      return
    }
    if (!state.raf) state.raf = requestAnimationFrame(tick)
  }, [apply, tick])

  /** 立刻停在当前位置，用于拖拽开始时打断惯性。 */
  const halt = useCallback(() => {
    const state = cam.current
    cancelAnimationFrame(state.raf)
    Object.assign(state, { raf: 0, vx: 0, vy: 0, vs: 0, tx: state.x, ty: state.y, ts: state.s })
  }, [])

  /** 以舞台上的某一点为中心缩放。 */
  const zoomAt = useCallback((factor: number, cx: number, cy: number, instant = true) => {
    const state = cam.current
    const s = Math.max(MIN_SCALE, Math.min(MAX_SCALE, state.ts * factor))
    const k = s / state.ts
    flyTo({ x: cx - (cx - state.tx) * k, y: cy - (cy - state.ty) * k, s }, { instant, stiffness: 160, damping: 24 })
  }, [flyTo])

  useEffect(() => () => cancelAnimationFrame(cam.current.raf), [])

  return { cam, flyTo, halt, zoomAt }
}
