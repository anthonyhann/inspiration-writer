import type { ChannelDraft, ChannelInput, FactInput, FactPass, HealthResult, LlmAdapter, PanelReviewInput, RepairInput, ReviewInput, StyleInput } from './types.ts'
import type { ContentPatch, ReviewPanelReport } from '@iw/shared'

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

export class MockAdapter implements LlmAdapter {
  route = 'local-structure'

  async factPass(input: FactInput): Promise<FactPass> {
    const sentences = input.body
      .split(/[。！？!?；;\n，,、：:]+/)
      .map(sentence => sentence.trim())
      .filter(Boolean)
    const lead = sentences[0] || input.title
    const outline = [
      `01 ${(sentences[0] || input.title).slice(0, 24)}`,
      `02 ${(sentences[1] || '拆开来看').slice(0, 24)}`,
      `03 ${(sentences[2] || '下一步').slice(0, 24)}`,
    ]
    const imageCount = Math.max(0, Math.min(8, input.imageCount ?? 3))
    const shotCount = Math.max(0, Math.min(24, input.shotCount ?? 6))
    const shotNames = ['特写', '中景', '近景', '全景', '中景', '近景', '特写', '全景']
    const tailVisuals = ['回到读者自己的场景', '黑底白字收束，给下一步']
    const tailVoices = ['如果这条对你有用，先做最小的一步。', `把「${input.title.slice(0, 16)}」放进你的场景，走完整。`]
    return {
      title: input.title,
      titleOptions: [
        input.title,
        `${input.title.slice(0, 18)}：先把最小一步跑通`,
        `我为什么重新理解「${input.title.slice(0, 14)}」`,
      ],
      facts: [
        { claim: lead.slice(0, 120), detail: '来自本机素材' },
        { claim: (sentences[1] || '先区分事实、判断与行动').slice(0, 120), detail: '来自本机素材' },
        { claim: (sentences[2] || '把最小的一步先跑通').slice(0, 120), detail: '来自本机素材' },
      ],
      outline,
      coverText: input.title.slice(0, 12),
      strategy: {
        audience: '正在处理这个问题的具体创作者',
        readerState: input.body.slice(0, 80) || input.title,
        audienceEvidence: [input.body.slice(0, 100) || '暂无素材证据'],
        alternativeExplanations: ['可能是流程没有定义', '可能是工具能力或任务类型本身不匹配'],
        validationQuestion: '同类任务里，最容易返工的是输入、验收还是工具能力？',
        corePromise: `看完能得到一个可以立即执行的判断或动作：${input.title.slice(0, 24)}`,
        coreInsight: lead.slice(0, 80) || input.title,
        tension: '想要更快拿到结果，但眼前缺少可验收的流程',
        evidencePlan: sentences.slice(0, 3),
        counterpoint: '如果任务本身没有重复价值，优化流程也可能只是更快地做错事。',
        emotionalArc: ['具体卡点', '错误归因', '新的判断', '证据', '下一步'],
        interactionHook: '你最近一次返工，卡在输入、标准还是工具？',
      },
      characters: '同一位内容创作者，固定机位，真实室内光',
      images: Array.from({ length: imageCount }, (_, index) => ({
        anchor: outline[index] ?? outline[0],
        caption: (sentences[index] || input.title).slice(0, 16),
        prompt: `Editorial illustration about ${input.title}. ${sentences[index] ?? lead}. Calm composition, no text.`,
      })),
      shots: Array.from({ length: shotCount }, (_, index) => {
        const tail = index >= shotCount - tailVisuals.length
        const tailIndex = Math.max(0, index - (shotCount - tailVisuals.length))
        const visual = sentences[index] || (tail ? tailVisuals[tailIndex] : outline[index] || input.title)
        const voice = index === 0 ? input.title : sentences[index] || (tail ? tailVoices[tailIndex] : lead)
        return {
          no: index + 1,
          shot: shotNames[index % shotNames.length],
          visual: visual.slice(0, 40),
          voice: voice.slice(0, 40),
          seconds: index === 0 ? 3 : 4,
          prompt: `Storyboard panel ${index + 1} about ${input.title}. ${visual}. Black and white pencil, no text.`,
        }
      }),
    }
  }

  async stylePass(input: StyleInput, onToken: (text: string) => void): Promise<string> {
    const sentences = input.body
      .split(/[。！？!?；;\n，,、：:]+/)
      .map(sentence => sentence.trim())
      .filter(Boolean)
    const fallback = input.factPass.facts.map(fact => fact.claim).filter(Boolean)
    const points = sentences.length ? sentences : fallback
    const title = input.factPass.title || input.title
    const plannedShots = input.factPass.shots ?? []
    const article = input.format === 'script'
      ? [
          `# ${title}`,
          '',
          `> 口播脚本 · ${plannedShots.length || 6} 镜 · 竖屏 9:16`,
          '',
          ...(plannedShots.length
            ? plannedShots.flatMap((shot, index) => [
                `## 镜头 ${String(index + 1).padStart(2, '0')}`,
                `口播：${shot.voice}`,
                '',
              ])
            : [
                '## 镜头 01',
                `口播：${points[0] || title}`,
                '',
                '## 镜头 02',
                `口播：${points[1] || points[0] || title}`,
                '',
                '## 镜头 03',
                `口播：${points[2] || points[1] || title}`,
                '',
                '## 镜头 04',
                `口播：${points[3] || points[2] || points[0] || title}`,
                '',
                '## 镜头 05',
                `口播：${points[4] || points[3] || points[2] || title}`,
                '',
                '## 镜头 06',
                `口播：先把「${title.slice(0, 16)}」走完整。`,
              ]),
        ].join('\n')
      : (() => {
          const headings = input.factPass.outline.length
            ? input.factPass.outline
            : ['01 先说结论', '02 拆开来看', '03 下一步']
          return [
            `# ${title}`,
            '',
            `> ${points[0] || title}`,
            '',
            ...headings.slice(0, 5).flatMap((heading, index) => {
              const headingText = /^\d+\s+/.test(heading) ? heading : `${String(index + 1).padStart(2, '0')} ${heading}`
              const body = points.slice(index, index + 3).join('。')
              return [`## ${headingText}`, '', `${body || points[index] || title}。`, '']
            }),
          ].join('\n')
        })()
    for (const line of article.split('\n')) {
      onToken(`${line}\n`)
      await sleep(12)
    }
    return article
  }

  async panelReviewPass(input: PanelReviewInput): Promise<ReviewPanelReport> {
    const ids = input.format === 'script'
      ? ['retention', 'spoken', 'freshness', 'structure'] as const
      : ['retention', 'evidence', 'freshness', 'structure'] as const
    return {
      passed: true,
      score: 82,
      blocking: [],
      judges: ids.map(id => ({
        id,
        label: id,
        score: 8,
        verdict: 'pass',
        issues: [],
        rewriteBrief: [],
      })),
    }
  }

  async repairPass(_input: RepairInput): Promise<ContentPatch[]> {
    return []
  }

  async reviewPass(input: ReviewInput): Promise<string> {
    return input.draft
  }

  async channelDraft(input: ChannelInput): Promise<ChannelDraft> {
    const blueprint = input.blueprint
    const blueprintTitle = blueprint?.titles.find(candidate => candidate.text.length <= input.rules.titleMax)?.text
    const short = (blueprintTitle || input.masterTitle).slice(0, input.rules.titleMax)
    const lines = input.masterBody.split('\n').filter(Boolean)
    const sectionLines = blueprint?.sections.map(section => `${section.heading}\n${section.newInformation}`) ?? []
    const sourceLines = sectionLines.length ? sectionLines : lines
    const cta = blueprint?.ctas[0]?.text
      || input.rules.ctaRules.find(rule => !rule.includes('禁外链') && !rule.includes('不放') && !rule.includes('外链不可'))
      || '评论区扣 1'
    const body = input.channel === '抖音' || input.channel === '视频号'
      ? `${input.masterTitle}\n\n${sourceLines.slice(0, 4).join('\n\n')}\n\n${input.rules.hooks[0] ?? '前 3 秒给结论'}`
      : `${sourceLines.slice(0, 6).join('\n\n') || input.masterTitle}\n\n${cta}`
    return {
      title: short,
      body: body.slice(0, 4000),
      cta,
      tags: (blueprint?.sections.slice(0, 2).map(section => section.role) ?? ['内容工程', 'AI']).slice(0, input.rules.tagsMax),
    }
  }

  async healthcheck(): Promise<HealthResult> {
    return { ok: true, latencyMs: 0, detail: '本地结构草稿，不调用模型' }
  }
}
