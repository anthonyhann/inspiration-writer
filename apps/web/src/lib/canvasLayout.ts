import type { Item } from '@iw/core'

/** Hero 文案块占位，卡片不会压在这上面。 */
export const HERO = { w: 540, h: 372 }

/** 稳定的伪随机：同一个 id 每次算出同一个值，卡片位置不会抖。 */
export function seeded(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 0xffffffff
  }
}

export function hashId(id: string): number {
  let hash = 0
  for (let index = 0; index < id.length; index += 1) {
    hash = (hash * 31 + id.charCodeAt(index)) | 0
  }
  return Math.abs(hash)
}

export interface CanvasNode {
  id: string
  x: number
  y: number
  w: number
  h: number
  r: number
  fixed: boolean
}

/** 按内容类型给卡片尺寸：媒体卡更宽，金句卡更方。 */
export function cardSize(item: Item): { w: number; h: number } {
  const hash = hashId(item.id)
  if (item.kind === 'image' || item.kind === 'video') {
    const width = 176 + (hash % 5) * 20
    return { w: width, h: width * 0.72 + 64 }
  }
  if (item.kind === 'quote') return { w: 220 + (hash % 3) * 20, h: 182 }
  if (item.kind === 'link') return { w: 236, h: 168 }
  return { w: 232, h: 176 }
}

/**
 * 螺旋撒点，再迭代推开重叠。
 * 始终基于全部卡片计算，筛选不会让整面墙重新洗牌；
 * 手动拖过的卡片（item.pos）保持不动。
 */
export function scatterLayout(items: Item[]): Record<string, { x: number; y: number; r: number }> {
  const ordered = [...items].sort((a, b) =>
    Date.parse(b.createdAt) - Date.parse(a.createdAt) || a.id.localeCompare(b.id))
  const rand = seeded(7919)
  const nodes: CanvasNode[] = ordered.map((item, index) => {
    const angle = index * 2.39996 + rand() * 0.5
    const radius = 210 + 112 * Math.sqrt(index + 1)
    const size = cardSize(item)
    return {
      id: item.id,
      x: Math.cos(angle) * radius * 1.34,
      y: Math.sin(angle) * radius * 0.86,
      w: size.w,
      h: size.h,
      r: (rand() - 0.5) * 7,
      fixed: false,
    }
  })

  for (const node of nodes) {
    const pos = items.find(item => item.id === node.id)?.pos
    if (!pos) continue
    node.x = pos.x
    node.y = pos.y
    node.r = pos.r ?? 0
    node.fixed = true
  }

  const gap = 20
  for (let step = 0; step < 240; step += 1) {
    let moved = false
    for (let i = 0; i < nodes.length; i += 1) {
      const a = nodes[i]
      // 与 Hero 区域重叠时往外推
      const hx = (a.w + HERO.w) / 2 + gap - Math.abs(a.x)
      const hy = (a.h + HERO.h) / 2 + gap - Math.abs(a.y)
      if (hx > 0 && hy > 0 && !a.fixed) {
        if (hx < hy) a.x += Math.sign(a.x || 1) * hx
        else a.y += Math.sign(a.y || 1) * hy
        moved = true
      }
      for (let j = i + 1; j < nodes.length; j += 1) {
        const b = nodes[j]
        if (a.fixed && b.fixed) continue
        const ox = (a.w + b.w) / 2 + gap - Math.abs(a.x - b.x)
        const oy = (a.h + b.h) / 2 + gap - Math.abs(a.y - b.y)
        if (ox <= 0 || oy <= 0) continue
        moved = true
        const horizontal = ox < oy
        const push = (horizontal ? ox : oy) / 2
        const dir = horizontal ? Math.sign(a.x - b.x || 1) : Math.sign(a.y - b.y || 1)
        const shareA = b.fixed ? 2 : a.fixed ? 0 : 1
        const shareB = a.fixed ? 2 : b.fixed ? 0 : 1
        if (horizontal) {
          a.x += dir * push * shareA
          b.x -= dir * push * shareB
        } else {
          a.y += dir * push * shareA
          b.y -= dir * push * shareB
        }
      }
    }
    if (!moved) break
  }

  return Object.fromEntries(nodes.map(node => [
    node.id,
    { x: Math.round(node.x), y: Math.round(node.y), r: Math.round(node.r * 10) / 10 },
  ]))
}
