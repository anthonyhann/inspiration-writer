import type {
  ContentDensityReport,
  ContentQualityDimension,
  ContentQualityIssue,
  ContentQualityReport,
  ContentStrategy,
  DraftFormat,
} from './index.ts'

export interface ContentQualityContext {
  format: DraftFormat
  platform?: string
  durationSeconds?: number
  opening?: string
  title?: string
  source?: string
  facts?: { claim: string; detail?: string }[]
  outline?: string[]
  strategy?: ContentStrategy
}

const WEIGHTS: Record<ContentQualityDimension, number> = {
  hook: 17,
  insight: 14,
  specificity: 11,
  structure: 11,
  density: 10,
  credibility: 12,
  emotion: 7,
  rhythm: 7,
  platformFit: 7,
  cta: 4,
}

const PLANNING_SECTIONS = [
  '配图规划',
  '配图计划',
  '配图建议',
  '图片规划',
  '封面规划',
  '视觉规划',
  '分镜规划',
  '备选标题',
  '标题备选',
  '标题方案',
  '互动设计',
  '发布建议',
]

const AI_TONE_PATTERNS: { pattern: RegExp; code: string; message: string }[] = [
  { pattern: /值得注意的是|需要指出的是|从某种意义上说/, code: 'ai-signpost', message: '出现模型式段落路标' },
  { pattern: /综上所述|总而言之|总的来说/, code: 'ai-summary', message: '出现套话式总结' },
  { pattern: /首先[，,].{0,80}其次[，,].{0,80}最后[，,]/s, code: 'ai-list', message: '出现“首先其次最后”模板结构' },
  { pattern: /不是[^。！？\n]{1,40}[，,]\s*而是|并非[^。！？\n]{1,40}[，,]\s*而是/, code: 'ai-flip', message: '出现“不是……而是……”翻案句式' },
  { pattern: /与其说[^。！？\n]{1,40}[，,]\s*不如说/, code: 'ai-flip', message: '出现“与其说……不如说……”翻案句式' },
  { pattern: /在当今[^。！？\n]{0,24}时代|在这个[^。！？\n]{0,24}时代/, code: 'ai-opening', message: '开头出现时代背景套话' },
  { pattern: /让我们[^。！？\n]{0,40}吧|希望对你有帮助|未来可期/, code: 'ai-ending', message: '结尾出现口号式表达' },
  { pattern: /赋能|抓手|底层逻辑|顶层设计|认知跃迁|降本增效|全链路|内容矩阵|商业闭环|价值闭环|打开想象空间/, code: 'jargon', message: '出现商业黑话或空泛大词' },
]

const MANIPULATION_PATTERNS: { pattern: RegExp; code: string; message: string }[] = [
  { pattern: /再不.{0,24}就(晚了|来不及|完了|被淘汰)|现在不做.{0,24}就(晚了|来不及)/, code: 'fear-pressure', message: '用恐惧和紧迫感施压' },
  { pattern: /你活该|只有.{0,24}才.{0,16}(被淘汰|落后|失败|成功|赢)|不转不是|不买不是/, code: 'shame-pressure', message: '用羞耻或道德绑架驱动行动' },
  { pattern: /最后\s*[一二三四五六七八九十\d]+\s*个名额|仅剩\s*[一二三四五六七八九十\d]+|手慢无|限时最后/, code: 'fake-scarcity', message: '出现无法核实的稀缺或限时压力' },
  { pattern: /所有人都|每个人都|你一定也|读者就是.{0,8}(怕|懒|焦虑)|用户就是.{0,8}(怕|懒|焦虑)/, code: 'mind-reading', message: '把读者心理当成事实或给读者贴标签' },
]

const ACTION_WORDS = /写|列|做|试|换|删|关掉|打开|记录|检查|核对|拆|跑|填|发|问|比较|验证|复盘|标出|保存|停止|选择|决定/
const HEDGE_WORDS = /可能|通常|往往|如果|取决于|边界|不完全|至少|在我的经验里|目前能确认/
const ABSOLUTE_WORDS = /所有人|任何人|一定|必然|唯一|百分之百|100%|永远不会|绝对/
const META_REFERENCE = /素材(?:里|中)?(?:提到|给出|没有|未提供)|原文(?:里|中)?(?:提到|说|没有)|事实卡(?:里|中)|编辑按|编者按|本稿(?:根据|基于)/

const clamp = (value: number): number => Math.max(0, Math.min(10, Math.round(value * 10) / 10))

function planningName(line: string): string | null {
  const plain = line
    .replace(/^#{1,6}\s*/, '')
    .replace(/^\*\*|\*\*$/g, '')
    .replace(/[：:]\s*$/, '')
    .trim()
  return PLANNING_SECTIONS.includes(plain) ? plain : null
}

/**
 * 成稿只保留可发布正文。模型偶尔会把配图、备选标题、发布建议追加在文末，
 * 这些都属于中间策划，不应该出现在最终稿件里。
 */
export function sanitizePublishableContent(value: string): string {
  const lines = value.replace(/\r\n/g, '\n').split('\n')
  let cutAt = lines.length
  for (let index = 0; index < lines.length; index += 1) {
    if (!planningName(lines[index])) continue
    cutAt = index > 0 && /^---+$/.test(lines[index - 1].trim()) ? index - 1 : index
    break
  }

  const kept = lines.slice(0, cutAt).filter(line => {
    const text = line.trim()
    if (/^(?:>|[-*]\s*)?(?:配图|插图|图片|画面|分镜|封面|图注)\s*[：:]/.test(text)) return false
    if (/^(?:配图|插图|图片|画面|分镜|封面|图注)[（(].*[）)]$/.test(text)) return false
    return true
  })

  const cleaned = kept
    .map(line => {
      if (!line.trim()) return ''
      const sentences = line.match(/[^。！？!?；;]+[。！？!?；;]?/g) ?? [line]
      return sentences.filter(sentence => !META_REFERENCE.test(sentence)).join('')
    })
    .join('\n')
  return cleaned
    .replace(/\n{3,}/g, '\n\n')
    .replace(/\n+---+\s*$/g, '')
    .trim()
}

export function softenUnsupportedScenes(text: string, quality?: ContentQualityReport): string {
  const issue = quality?.issues.find(item => item.code === 'unsupported-scene')
  if (!issue) return text
  const match = issue.message.match(/：(.+)$/)
  if (!match) return text
  const details = match[1]
    .split('、')
    .map(detail => detail.trim())
    .filter(Boolean)
  let next = text
  for (const detail of details) {
    if (!next.includes(detail)) continue
    const replacement = /^(周[一二三四五六日]|上午|下午|凌晨|昨天晚上)/.test(detail) ? '最近' : '之前'
    next = next.split(detail).join(replacement)
  }
  return next
}

function paragraphsOf(text: string): string[] {
  return text
    .split(/\n{2,}/)
    .map(paragraph => paragraph.trim())
    .filter(Boolean)
}

function contentParagraphs(text: string): string[] {
  return paragraphsOf(text)
    .flatMap(paragraph => {
      if (!/^#{2,4}\s/.test(paragraph)) return [paragraph]
      const body = paragraph.split('\n').slice(1).join('\n').trim()
      return body ? [body] : []
    })
    .filter(paragraph => !/^#\s/.test(paragraph))
    .filter(paragraph => !/^---+$/.test(paragraph))
}

function sentenceLengths(text: string): number[] {
  return text
    .replace(/[#>*_`\-|]/g, ' ')
    .split(/[。！？!?；;\n]+/)
    .map(sentence => sentence.replace(/\s+/g, '').trim())
    .filter(Boolean)
    .map(sentence => sentence.length)
}

function sentenceTexts(text: string): string[] {
  return text
    .split('\n')
    .filter(line => !/^#{1,6}\s/.test(line.trim()))
    .join('\n')
    .replace(/[#>*_`\-|]/g, ' ')
    .split(/[。！？!?；;]+/)
    .map(sentence => sentence.replace(/\s+/g, '').trim())
    .filter(Boolean)
}

function bigrams(value: string): Set<string> {
  const chars = value.replace(/[，,、：:\s]/g, '')
  const result = new Set<string>()
  for (let index = 0; index < chars.length - 1; index += 1) result.add(chars.slice(index, index + 2))
  return result
}

function similarity(a: string, b: string): number {
  const left = bigrams(a)
  const right = bigrams(b)
  if (!left.size || !right.size) return 0
  let overlap = 0
  for (const value of left) if (right.has(value)) overlap += 1
  return overlap / (left.size + right.size - overlap)
}

const EMPTY_TRANSITIONS = /^(确实|其实|所以|因此|总之|换句话说|也就是说|更重要的是|与此同时|从这个角度看|首先|其次|最后|这意味着|说到底|不得不说)[，,。]?/

function densityReport(clean: string, context: ContentQualityContext, issues: ContentQualityIssue[]): ContentDensityReport {
  const sentences = sentenceTexts(clean)
  const lengths = sentences.map(sentence => sentence.length)
  const averageSentenceLength = lengths.length
    ? Math.round((lengths.reduce((sum, value) => sum + value, 0) / lengths.length) * 10) / 10
    : 0
  let repeated = 0
  for (let index = 1; index < sentences.length; index += 1) {
    if (similarity(sentences[index - 1], sentences[index]) >= 0.56) repeated += 1
  }
  const repeatedIdeaRatio = sentences.length > 1 ? repeated / (sentences.length - 1) : 0
  const emptyCount = sentences.filter(sentence => sentence.length <= 18 && EMPTY_TRANSITIONS.test(sentence)).length
  const newInfoRatio = sentences.length
    ? Math.max(0, Math.min(1, 1 - (repeated + emptyCount) / sentences.length))
    : 0
  const longLimit = context.format === 'script' ? 25 : 60
  const longSentenceRatio = lengths.length
    ? lengths.filter(length => length > longLimit).length / lengths.length
    : 0
  const charsPerSecond = context.format === 'script' && context.durationSeconds
    ? Math.round((clean.replace(/\s+/g, '').length / context.durationSeconds) * 10) / 10
    : undefined
  const sentencesPerMinute = context.format === 'script' && context.durationSeconds
    ? Math.round((lengths.length / context.durationSeconds) * 60)
    : undefined

  let score = 8
  if (newInfoRatio >= 0.7) score += 1
  else if (newInfoRatio < 0.5) score -= 1.5
  if (repeatedIdeaRatio > 0.15) score -= 2
  else if (repeatedIdeaRatio > 0.08) score -= 1
  if (context.format === 'script') {
    if (charsPerSecond !== undefined) {
      if (charsPerSecond >= 6 && charsPerSecond <= 10) score += 1
      else if (charsPerSecond < 5 || charsPerSecond > 12) score -= 1.5
    }
    if (averageSentenceLength > 24) score -= 1
  } else if (averageSentenceLength > 48) {
    score -= 1
  }
  if (longSentenceRatio > 0.25) score -= 1
  if (emptyCount > 1) score -= 0.5
  score = clamp(score)

  const notes: string[] = []
  if (repeatedIdeaRatio > 0.15) {
    notes.push('相邻句重复表达偏多')
    issues.push({ level: 'warn', code: 'repeated-ideas', message: '相邻句重复表达偏多，需要合并或删减' })
  }
  if (emptyCount > 1) {
    notes.push('空泛过渡句偏多')
    issues.push({ level: 'warn', code: 'empty-transitions', message: '出现多条没有新增信息的过渡句' })
  }
  if (context.format === 'script' && longSentenceRatio > 0.25) {
    notes.push('口播长句比例偏高')
    issues.push({ level: 'warn', code: 'spoken-long-sentence', message: '口播长句比例偏高，读出来容易卡顿' })
  }
  if (score < 6) {
    issues.push({ level: 'warn', code: 'density-low', message: '信息密度偏低，存在重复或空泛内容' })
  }

  return {
    score,
    newInfoRatio: Math.round(newInfoRatio * 100) / 100,
    repeatedIdeaRatio: Math.round(repeatedIdeaRatio * 100) / 100,
    averageSentenceLength,
    longSentenceRatio: Math.round(longSentenceRatio * 100) / 100,
    charsPerSecond,
    sentencesPerMinute,
    notes,
  }
}

function variance(values: number[]): number {
  if (!values.length) return 0
  const average = values.reduce((sum, value) => sum + value, 0) / values.length
  return Math.sqrt(values.reduce((sum, value) => sum + (value - average) ** 2, 0) / values.length)
}

function hasStrategyText(strategy: ContentStrategy | undefined): boolean {
  if (!strategy) return false
  return Boolean(strategy.coreInsight || strategy.tension || strategy.corePromise)
}

function hookScore(clean: string, context: ContentQualityContext): number {
  const lead = contentParagraphs(clean)
    .filter(paragraph => !/^>\s*(口播脚本|脚本|视频|文章)/.test(paragraph))[0] ?? ''
  let score = 5
  if (lead.length >= 18 && lead.length <= 110) score += 1
  if (lead.length > 150) score -= 1
  if (/^(大家好|今天聊聊|随着|在当今|很多人)/.test(lead)) score -= 1.5
  if (/^最近(?:很多|总是|经常|大家|身边|网上)/.test(lead)) score -= 1.5
  if (/为什么|却|反而|还是|越.+越|没变|卡住|代价|问题|以为|不再/.test(lead)) score += 2
  if (/\d|周[一二三四五六日]|凌晨|上午|下午|“|「|具体|明明/.test(lead)) score += 1
  if (context.opening && lead.includes(context.opening.slice(0, 8))) score += 1
  if (hasStrategyText(context.strategy)) score += 0.5
  return clamp(score)
}

function insightScore(clean: string, context: ContentQualityContext): number {
  let score = 5
  if (/问题不|关键|本质|真正|判断|原因|代价|取舍|边界|换个角度|核心|卡点|验收线|流水线|之所以/.test(clean)) score += 2
  if (/因为|所以|意味着|结果|不是工具|不是数量/.test(clean)) score += 1
  if (hasStrategyText(context.strategy)) score += 1.5
  if (context.strategy?.counterpoint && /边界|反例|不适用|例外|反对/.test(clean)) score += 0.5
  if (clean.length > 600) score += 0.5
  return clamp(score)
}

function specificityScore(clean: string, context: ContentQualityContext): number {
  let score = 3
  const numbers = clean.match(/\d+(?:\.\d+)?%?/g)?.length ?? 0
  score += Math.min(2.5, numbers * 0.5)
  const concrete = clean.match(/文档|表格|聊天框|流程卡|截图|收藏夹|办公|手机|电脑|邮件|会议|流程|验收|交付|复盘|输入|回退|固定|标准|周[一二三四五六日]|小时|分钟/g)?.length ?? 0
  score += Math.min(2, concrete * 0.35)
  score += Math.min(2, Math.floor((context.facts?.length ?? 0) / 2))
  if (/[“「][^”」]{2,}[”」]|说[：:]/.test(clean)) score += 1
  if (/非常|极其|堪称|高度重视|全面提升/g.test(clean)) score -= 1
  return clamp(score)
}

function structureScore(clean: string, context: ContentQualityContext): number {
  const paragraphs = contentParagraphs(clean)
  const headings = clean.split('\n').filter(line => /^#{2,4}\s+/.test(line))
  let score = 4
  if (context.format === 'script') {
    const shots = clean.split('\n').filter(line => /^##\s*(?:镜头|镜|分镜|shot)\s*0?\d+/i.test(line))
    const expected = context.durationSeconds ? Math.max(3, Math.round(context.durationSeconds / 10)) : 6
    if (shots.length >= Math.max(3, expected - 2) && shots.length <= expected + 3) score += 2
    const voiceLines = clean.split('\n').filter(line => /^口播[：:]/.test(line.trim())).length
    if (shots.length && voiceLines >= shots.length) score += 2
    else if (shots.length && contentParagraphs(clean).length >= shots.length) score += 1.5
    const chars = clean.replace(/[#>*_`\-\s]/g, '').length
    const target = context.durationSeconds ? context.durationSeconds * 7.5 : 450
    if (chars >= target * 0.6 && chars <= target * 1.45) score += 1.5
    if (context.opening ? clean.includes(context.opening.slice(0, 8)) : true) score += 0.5
    return clamp(score)
  }

  if (headings.length >= 3 && headings.length <= 7) score += 2
  if (paragraphs.length >= 8 && paragraphs.length <= 35) score += 1.5
  const average = paragraphs.length
    ? paragraphs.reduce((sum, paragraph) => sum + paragraph.length, 0) / paragraphs.length
    : 0
  if (average >= 50 && average <= 240) score += 1
  const firstThird = clean.slice(0, Math.max(300, Math.floor(clean.length / 3)))
  if (/问题|判断|结论|为什么|核心/.test(firstThird)) score += 1
  if (ACTION_WORDS.test(clean.slice(-Math.max(250, Math.floor(clean.length / 4))))) score += 0.5
  return clamp(score)
}

function credibilityScore(clean: string, context: ContentQualityContext, issues: ContentQualityIssue[]): number {
  let score = 5.5
  score += Math.min(2.5, (context.facts?.length ?? 0) * 0.3)
  if (HEDGE_WORDS.test(clean)) score += 1
  if (!ABSOLUTE_WORDS.test(clean)) score += 1
  if (/边界|反例|不适用|例外|不普遍|只适合|取决于/.test(clean)) score += 1
  if (/朋友告诉我|我认识一个|有个朋友|我有个同事/.test(clean)) {
    score -= 1
    issues.push({ level: 'warn', code: 'unverified-case', message: '出现没有材料来源的他人案例' })
  }
  const source = `${context.source ?? ''}\n${(context.facts ?? []).map(fact => `${fact.claim} ${fact.detail ?? ''}`).join('\n')}`
  const timeDetails = clean.match(/周[一二三四五六日]|凌晨\d|上午\d|下午\d|昨天晚上|去年|今年/g) ?? []
  const unsupported = [...new Set(timeDetails.filter(detail => !source.includes(detail)))]
  if (unsupported.length) {
    score -= Math.min(1.5, unsupported.length * 0.5)
    issues.push({
      level: 'warn',
      code: 'unsupported-scene',
      message: `出现素材未提供的具体时间或场景：${unsupported.slice(0, 3).join('、')}`,
    })
  }
  let manipulationPenalty = 0
  for (const rule of MANIPULATION_PATTERNS) {
    if (!rule.pattern.test(clean)) continue
    manipulationPenalty += 1
    issues.push({ level: 'warn', code: rule.code, message: rule.message })
  }
  score -= Math.min(2, manipulationPenalty)
  return clamp(score)
}

function emotionScore(clean: string): number {
  let score = 4.5
  if ((clean.match(/你/g)?.length ?? 0) >= 3) score += 1
  if (/但|却|反而|代价|害怕|焦虑|不甘|尴尬|放心|后悔|卡住|还是|返工|重做|说不清/.test(clean)) score += 1.5
  if (/！|？|!|\?/.test(clean)) score += 0.5
  if (/之前|后来|以前|现在|从.+到/.test(clean)) score += 1
  if (/如果你|当你在|想象一下/.test(clean)) score += 0.5
  if (clean.length > 1200) score += 0.5
  return clamp(score)
}

function rhythmScore(clean: string, issues: ContentQualityIssue[]): number {
  const lengths = sentenceLengths(clean)
  const average = lengths.length ? lengths.reduce((sum, value) => sum + value, 0) / lengths.length : 0
  let score = 6
  if (average >= 12 && average <= 42) score += 1
  if (variance(lengths) >= 8) score += 1
  if (lengths.filter(length => length > 55).length > Math.max(2, lengths.length * 0.12)) score -= 1

  let tonePenalty = 0
  for (const rule of AI_TONE_PATTERNS) {
    if (!rule.pattern.test(clean)) continue
    tonePenalty += 1
    issues.push({ level: 'warn', code: rule.code, message: rule.message })
  }
  return clamp(score - Math.min(4, tonePenalty))
}

function platformFitScore(clean: string, context: ContentQualityContext, issues: ContentQualityIssue[]): number {
  let score = 6
  const chars = clean.replace(/\s+/g, '').length
  if (context.format === 'script') {
    const target = (context.durationSeconds ?? 60) * 7.5
    const ratio = chars / target
    if (ratio >= 0.68 && ratio <= 1.35) score += 2.5
    else if (ratio >= 0.5 && ratio <= 1.6) score += 1
    else issues.push({ level: 'warn', code: 'duration-mismatch', message: `口播字数与目标时长不匹配，当前约 ${Math.round(chars / 7.5)} 秒` })
    if (/^#\s/m.test(clean)) score += 0.5
    return clamp(score)
  }

  const target = context.platform === '小红书' ? 600 : 1200
  if (chars >= target * 0.55 && chars <= target * 2) score += 2
  if ((context.title?.length ?? 0) <= (context.platform === '小红书' ? 20 : 34)) score += 1
  if (context.platform === '小红书' && contentParagraphs(clean).every(paragraph => paragraph.length <= 180)) score += 0.5
  return clamp(score)
}

function ctaScore(clean: string, issues: ContentQualityIssue[]): number {
  const tail = clean.slice(-Math.max(220, Math.floor(clean.length * 0.18)))
  let score = 4
  if (ACTION_WORDS.test(tail)) score += 2
  if (/今天|下一次|现在|先拿|只拿|第一步/.test(tail)) score += 1
  if (/标准|判断|合格|不合格|如果.+就/.test(tail)) score += 1
  if (/挑|四行|清单/.test(tail)) score += 1
  if (/让我们一起|未来可期|希望对你有帮助|点赞关注/.test(tail)) {
    score -= 1.5
    issues.push({ level: 'warn', code: 'generic-cta', message: '结尾是泛化口号，缺少具体下一步' })
  }
  return clamp(score)
}

export function assessContentQuality(raw: string, context: ContentQualityContext): ContentQualityReport {
  const normalized = raw.replace(/\r\n/g, '\n').trim()
  const clean = sanitizePublishableContent(normalized)
  const issues: ContentQualityIssue[] = []
  if (!clean) issues.push({ level: 'block', code: 'empty', message: '成稿为空' })
  if (clean.length + 20 < normalized.length && /配图|备选标题|标题方案|发布建议/.test(normalized)) {
    issues.push({ level: 'warn', code: 'planning-leak', message: '原始输出混入了配图或标题策划，发布前已自动剥离' })
  }
  if (META_REFERENCE.test(normalized)) {
    issues.push({ level: 'warn', code: 'meta-reference', message: '正文出现“素材里提到/原文说”这类中间引用，发布前已自动剥离' })
  }

  const paragraphs = contentParagraphs(clean)
  if (paragraphs.length < 3) issues.push({ level: 'block', code: 'too-short', message: '正文层次过少，无法支撑完整内容' })
  if (/素材不足|不能写|无法生成|需要你补充|建议你先核实/.test(clean)) {
    issues.push({ level: 'block', code: 'meta-refusal', message: '正文出现面向用户的生成过程或拒答' })
  }

  const dimensions: Record<ContentQualityDimension, number> = {
    hook: hookScore(clean, context),
    insight: insightScore(clean, context),
    specificity: specificityScore(clean, context),
    structure: structureScore(clean, context),
    density: 0,
    credibility: credibilityScore(clean, context, issues),
    emotion: emotionScore(clean),
    rhythm: rhythmScore(clean, issues),
    platformFit: platformFitScore(clean, context, issues),
    cta: ctaScore(clean, issues),
  }
  const density = densityReport(clean, context, issues)
  dimensions.density = density.score
  const weighted = (Object.keys(WEIGHTS) as ContentQualityDimension[])
    .reduce((sum, key) => sum + dimensions[key] * WEIGHTS[key], 0)
  const score = Math.max(0, Math.min(100, Math.round(weighted / 10)))
  const blocked = issues.some(issue => issue.level === 'block')
  return {
    score,
    passed: score >= 85 && !blocked,
    dimensions,
    issues,
    charCount: clean.replace(/\s+/g, '').length,
    density,
  }
}
