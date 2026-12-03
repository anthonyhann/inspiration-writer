import type { ContentPatch, RejectedContentPatch } from './index.ts'

export interface AppliedContentPatch {
  text: string
  applied: ContentPatch[]
  rejected: RejectedContentPatch[]
}

/**
 * 把模型返回的“原文片段 → 替换片段”安全应用到草稿。
 * 只接受唯一命中的原文片段，拒绝重叠和整篇重写，未命中的部分保持原样。
 */
export function applyContentPatches(source: string, patches: ContentPatch[]): AppliedContentPatch {
  const normalized = source.replace(/\r\n/g, '\n')
  const accepted: { patch: ContentPatch; start: number; end: number }[] = []
  const rejected: RejectedContentPatch[] = []

  for (const patch of patches.slice(0, 12)) {
    const target = patch.target.replace(/\r\n/g, '\n')
    const replacement = patch.replacement.replace(/\r\n/g, '\n')
    if (target.trim().length < 6) {
      rejected.push({ patch, reason: 'target-too-short' })
      continue
    }
    if (target === replacement) {
      rejected.push({ patch, reason: 'no-change' })
      continue
    }
    if (target.length > 4000 || target.length > normalized.length * 0.55) {
      rejected.push({ patch, reason: 'target-too-large' })
      continue
    }
    if (replacement.length > Math.max(1600, target.length * 2.8)) {
      rejected.push({ patch, reason: 'replacement-expansion' })
      continue
    }
    const first = normalized.indexOf(target)
    if (first < 0) {
      rejected.push({ patch, reason: 'target-not-found' })
      continue
    }
    if (normalized.indexOf(target, first + 1) >= 0) {
      rejected.push({ patch, reason: 'target-not-unique' })
      continue
    }
    const end = first + target.length
    if (accepted.some(item => first < item.end && end > item.start)) {
      rejected.push({ patch, reason: 'overlap' })
      continue
    }
    accepted.push({ patch: { ...patch, target, replacement }, start: first, end })
  }

  accepted.sort((a, b) => a.start - b.start)
  let cursor = 0
  let text = ''
  for (const item of accepted) {
    text += normalized.slice(cursor, item.start)
    text += item.patch.replacement
    cursor = item.end
  }
  text += normalized.slice(cursor)
  return { text, applied: accepted.map(item => item.patch), rejected }
}
