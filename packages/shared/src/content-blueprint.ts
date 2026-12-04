import type {
  BlueprintSection,
  BlueprintSectionRole,
  ContentBlueprint,
  ContentCandidate,
  ContentClaim,
  ContentStrategy,
} from './index.ts'

export interface BlueprintFallbackInput {
  title: string
  facts: { claim: string; detail?: string }[]
  outline: string[]
  strategy?: ContentStrategy
  titleOptions?: string[]
  durationSeconds?: number
  reason?: string
}

const MECHANISMS = ['原标题', '结果前置', '反常识', '具体场景', '判断式']

function uniqueCandidates(candidates: ContentCandidate[], max: number): ContentCandidate[] {
  const seen = new Set<string>()
  return candidates
    .filter(candidate => {
      const text = candidate.text.trim()
      if (!text || seen.has(text)) return false
      seen.add(text)
      return true
    })
    .map(candidate => ({
      text: candidate.text.trim().slice(0, 120),
      mechanism: candidate.mechanism.trim().slice(0, 40) || '候选',
    }))
    .slice(0, max)
}

function sectionRoles(count: number): BlueprintSectionRole[] {
  if (count <= 1) return ['hook']
  if (count === 2) return ['hook', 'action']
  if (count === 3) return ['hook', 'proof', 'action']
  if (count === 4) return ['hook', 'tension', 'proof', 'action']
  if (count === 5) return ['hook', 'tension', 'turn', 'proof', 'action']
  return ['hook', 'tension', 'turn', 'proof', 'payoff', 'action']
}

function fallbackStrategy(input: BlueprintFallbackInput): ContentStrategy {
  if (input.strategy) return input.strategy
  const firstFact = input.facts[0]?.claim || input.title
  return {
    audience: '这篇内容真正要帮助的具体读者',
    readerState: '正在寻找一个能验证、能执行的判断',
    corePromise: `读完能对「${input.title}」形成一个可执行的下一步`,
    coreInsight: firstFact,
    tension: '想做出判断，但缺少可核验的标准',
    evidencePlan: input.facts.slice(0, 3).map(fact => fact.claim),
    counterpoint: '如果素材不足以支撑判断，先缩小承诺，不编造结论。',
    emotionalArc: ['钩子', '张力', '转折', '兑现', '行动'],
  }
}

function fallbackClaims(input: BlueprintFallbackInput): ContentClaim[] {
  const facts = input.facts.filter(fact => fact.claim.trim()).slice(0, 10)
  if (!facts.length) {
    return [{
      id: 'c1',
      text: (input.strategy?.coreInsight || input.title).slice(0, 240),
      type: 'inferred',
      verified: false,
      confidence: 'medium',
    }]
  }
  return facts.map((fact, index) => {
    const fromMaterial = Boolean(fact.detail?.includes('来自本机素材'))
    return {
      id: `c${index + 1}`,
      text: fact.claim.trim().slice(0, 240),
      type: 'given',
      verified: fromMaterial,
      confidence: fromMaterial ? 'high' : 'medium',
      ...(fact.detail ? { sourceLabel: fact.detail.trim().slice(0, 80) } : {}),
    }
  })
}

export function buildFallbackBlueprint(input: BlueprintFallbackInput): ContentBlueprint {
  const strategy = fallbackStrategy(input)
  const claims = fallbackClaims({ ...input, strategy })
  const headings = input.outline.map(item => item.trim()).filter(Boolean).slice(0, 8)
  const sectionCount = Math.max(1, headings.length || Math.min(5, Math.max(3, claims.length)))
  const roles = sectionRoles(sectionCount)
  const targetChars = input.durationSeconds
    ? undefined
    : sectionCount > 0 ? Math.max(160, Math.min(480, Math.round(1200 / sectionCount))) : undefined
  const sections: BlueprintSection[] = Array.from({ length: sectionCount }, (_, index) => {
    const claim = claims[index % claims.length]
    const heading = headings[index] || `${String(index + 1).padStart(2, '0')} ${strategy.emotionalArc[index] || '推进'}`
    const newInformation = input.facts[index]?.claim
      || input.facts[index]?.detail
      || headings[index]
      || '本段必须增加一个新事实、新解释、新反例或新动作'
    return {
      id: `s${index + 1}`,
      role: roles[index] ?? 'proof',
      heading: heading.slice(0, 80),
      claimIds: [claim.id],
      newInformation: newInformation.slice(0, 240),
      ...(targetChars ? { targetChars } : {}),
      ...(input.durationSeconds
        ? { targetSeconds: Math.max(2, Math.round(input.durationSeconds / sectionCount)) }
        : {}),
    }
  })
  const titleTexts = input.titleOptions?.length ? input.titleOptions : [input.title]
  const titles = uniqueCandidates(
    titleTexts.map((text, index) => ({ text, mechanism: MECHANISMS[index] || '备选' })),
    5,
  )
  const hooks = uniqueCandidates([
    { text: strategy.interactionHook || strategy.corePromise, mechanism: '讨论入口' },
    { text: strategy.coreInsight, mechanism: '判断前置' },
    { text: strategy.tension, mechanism: '张力开场' },
  ], 3)
  const ctas = uniqueCandidates([
    { text: strategy.corePromise, mechanism: '行动承诺' },
    { text: strategy.interactionHook || '把你的场景写下来，下次按同一套标准验收。', mechanism: '轻行动' },
  ], 2)
  const unverified = claims.filter(claim => !claim.verified)
  const evidenceGaps = [
    input.reason || '',
    unverified.length ? '部分事实卡未标注素材来源，发布前需人工复核。' : '',
  ].filter(Boolean)
  return {
    version: 1,
    strategy,
    claims,
    sections,
    titles,
    hooks,
    ctas,
    evidenceGaps,
  }
}
