import assert from 'node:assert/strict'
import test from 'node:test'
import { applyContentPatches, assessContentQuality, sanitizePublishableContent } from '@iw/shared'
import {
  factUserPrompt,
  normalizePanelReview,
  normalizeFactPass,
  normalizeContentPatches,
  OpenAiCompatibleAdapter,
  repairUserPrompt,
  reviewUserPrompt,
  styleSystemPrompt,
  styleUserPrompt,
} from '../src/index.ts'

const strongDraft = [
  '# 工具越多，产出越慢：你缺的是一条能验收的流程',
  '',
  '收藏夹里躺着 20 个 AI 工具，真正写稿时，你还是把文档复制进对话框，再把结果粘回排版软件。工具没有减少动作，动作反而更多了。',
  '',
  '## 01 工具没有替你定义任务',
  '',
  '一句“帮我写个选题”丢给模型，受众、素材边界和交付格式都靠猜。结果能不能用，只能等生成后再判断。',
  '',
  '## 02 先把流程写成四栏',
  '',
  '拿一张纸，写清输入来源、交付物、合格标准、出错退回哪一步。以每周一条口播稿为例，素材表、目标时长和禁用表达先固定下来。',
  '',
  '## 03 用三周记录返工',
  '',
  '每次记录初稿耗时、改格式耗时和从空白重写的次数。三周后只看返工有没有稳定减少，不要只凭新鲜感判断。',
  '',
  '## 04 今天就跑一次',
  '',
  '把你最近一次 AI 产出拖出来，在旁边补一张流程卡。下一次同类任务，先填同一份输入，再按同一套标准验收。判断标准很简单：你能不能在开工时不再从空对话框起步。',
].join('\n')

const weakDraft = [
  '# 在当今 AI 时代，人人都需要提升效率',
  '',
  '随着人工智能的发展，越来越多的人开始使用各种工具。值得注意的是，效率提升已经成为重要趋势。',
  '',
  '## 01 工具很重要',
  '',
  '首先，工具可以赋能个人。其次，工具可以打通全链路。最后，工具可以实现降本增效。',
  '',
  '## 02 未来可期',
  '',
  '朋友告诉我，他用了很多工具，效率提升非常明显，所有人都应该尽快拥抱 AI。让我们一起努力吧。',
  '',
  '**配图规划**',
  '',
  '封面：一个巨大的工具箱。',
].join('\n')

test('内容质检：强稿得分高于模板稿，并能识别 AI 腔和策划泄漏', () => {
  const strong = assessContentQuality(strongDraft, {
    format: 'article',
    platform: '公众号',
    title: '工具越多，产出越慢：你缺的是一条能验收的流程',
    source: '收藏夹里有很多 AI 工具，但工作仍要复制粘贴、改格式和重写。先固定输入、交付物、验收标准和回退路径。用三周记录返工。',
    facts: Array.from({ length: 6 }, () => ({ claim: '素材中的具体事实' })),
  })
  const weak = assessContentQuality(weakDraft, {
    format: 'article',
    platform: '公众号',
    title: '在当今 AI 时代，人人都需要提升效率',
    source: '素材只讨论工具很多但流程没有定义。',
  })

  assert.ok(strong.score > weak.score, `强稿 ${strong.score} 应高于弱稿 ${weak.score}`)
  assert.equal(weak.passed, false)
  assert.ok(weak.issues.some(issue => issue.code === 'jargon'))
  assert.ok(weak.issues.some(issue => issue.code === 'ai-flip' || issue.code === 'ai-list'))
  assert.ok(weak.issues.some(issue => issue.code === 'planning-leak'))
  assert.ok(weak.issues.some(issue => issue.code === 'mind-reading'))
})

test('成稿清洗：配图规划、备选标题与画面提示不进入最终正文', () => {
  const dirty = [
    '# 标题',
    '',
    '正文第一段。',
    '',
    '画面：一个人坐在电脑前。',
    '',
    '## 正文章节',
    '',
    '正文第二段。',
    '',
    '---',
    '',
    '## 配图规划',
    '',
    '封面：工具箱。',
    '',
    '## 备选标题',
    '',
    '1. 另一个标题',
  ].join('\n')
  const clean = sanitizePublishableContent(dirty)
  assert.doesNotMatch(clean, /配图规划|备选标题|画面：/)
  assert.match(clean, /正文第二段/)
  const meta = sanitizePublishableContent('第一句保留。素材里提到两次验收，这句是中间引用。第二句保留。')
  assert.equal(meta, '第一句保留。第二句保留。')
})

test('创作提示词：策略字段进入事实与文风两遍，终审带质检问题', () => {
  const strategy = {
    audience: '工具收藏型创作者',
    readerState: '收藏很多工具，工作仍然返工',
    audienceEvidence: ['素材中明确写了收藏工具后仍复制粘贴和返工'],
    alternativeExplanations: ['可能是流程未定义', '可能是任务类型不适合自动化'],
    validationQuestion: '返工最常发生在输入、生成还是验收？',
    corePromise: '能搭起一条可重复跑通的最小流程',
    coreInsight: '问题不在工具数量，而在流程没有验收标准',
    tension: '想更快，却不断复制粘贴',
    evidencePlan: ['复制粘贴动作增加', '返工来源无法定位'],
    counterpoint: '有些任务本身就不值得流程化',
    emotionalArc: ['卡点', '误判', '新判断', '验证', '行动'],
  }
  const fact = factUserPrompt({
    title: '工具越多越慢',
    body: '素材',
    angle: '写给创作者',
    skillPlanInstructions: '先找单一判断。',
  })
  assert.match(fact, /事实卡|最强反方/)

  const style = styleUserPrompt({
    title: '工具越多越慢',
    body: '素材',
    factPass: { title: '工具越多越慢', facts: [], outline: [], coverText: '慢', strategy },
    format: 'article',
    style: { name: '主编', tone: '直接', instructions: '少空话。' },
    strategy,
  })
  assert.match(style, /内容策略/)
  assert.match(style, /coreInsight/)
  assert.match(style, /alternativeExplanations/)
  assert.match(style, /不要附加“配图规划”/)
  assert.match(styleSystemPrompt(), /## 镜头 01/)

  const review = reviewUserPrompt({
    title: '工具越多越慢',
    draft: strongDraft,
    format: 'article',
    strategy,
    issues: ['中段重复', '结尾太泛'],
  })
  assert.match(review, /<draft>/)
  assert.match(review, /中段重复/)
  assert.match(review, /终稿/)
})

test('策划解析：读者动机证据、替代解释与验证问题进入策略', () => {
  const plan = normalizeFactPass(JSON.stringify({
    title: '读者洞察',
    facts: [],
    outline: ['01 开头'],
    coverText: '洞察',
    strategy: {
      audience: '反复返工的创作者',
      readerState: '每次开工都从收藏夹重新找工具',
      audienceEvidence: ['素材写了复制粘贴和改格式'],
      alternativeExplanations: ['流程未定义', '工具能力不足', '任务本身不该自动化'],
      validationQuestion: '返工发生在输入、生成还是验收？',
      corePromise: '搭出最小工作流',
      coreInsight: '问题不在工具数量，而在任务没有验收标准',
      tension: '想更快却不断返工',
      evidencePlan: ['复制粘贴'],
      counterpoint: '探索性任务不适合流程化',
      emotionalArc: ['卡点', '转折', '行动'],
    },
  }), { title: '原题', body: '素材' })
  assert.deepEqual(plan.strategy?.audienceEvidence, ['素材写了复制粘贴和改格式'])
  assert.equal(plan.strategy?.alternativeExplanations?.length, 3)
  assert.match(plan.strategy?.validationQuestion ?? '', /返工/)
})

test('内容质检：识别恐惧施压和虚假稀缺', () => {
  const report = assessContentQuality([
    '# 再不改变就晚了',
    '',
    '再不买就晚了，你的同行已经把你甩开了。',
    '',
    '## 01 最后机会',
    '',
    '最后 3 个名额，手慢无。只有买了才不会被淘汰。',
  ].join('\n'), {
    format: 'article',
    platform: '公众号',
    title: '最后机会',
  })
  assert.ok(report.issues.some(issue => issue.code === 'fear-pressure'))
  assert.ok(report.issues.some(issue => issue.code === 'fake-scarcity'))
  assert.ok(report.issues.some(issue => issue.code === 'shame-pressure'))
})

test('审稿面板：解析四位审稿官并兼容缺失分数', () => {
  const report = normalizePanelReview(JSON.stringify({
    score: 76,
    passed: false,
    blocking: ['开头没有兑现'],
    judges: [
      { id: 'retention', label: '节奏', score: 7, verdict: 'warn', issues: ['第一句太平'], rewriteBrief: ['换成具体冲突'] },
      { id: 'spoken', score: 6, issues: ['句子太长'] },
      { id: 'freshness', score: 8, verdict: 'pass', issues: [], rewriteBrief: [] },
      { id: 'structure', score: 5, verdict: 'fail', issues: ['中段重复'], rewriteBrief: ['删掉重复段'] },
    ],
  }))
  assert.equal(report.passed, false)
  assert.equal(report.judges.length, 4)
  assert.equal(report.judges[1].label, '口语感')
  assert.equal(report.judges[1].verdict, 'warn')
  assert.equal(report.judges[3].verdict, 'fail')
})

test('信息密度：重复表达和空泛过渡会被扣分', () => {
  const repetitive = [
    '# 重复稿',
    '',
    '所以，这很重要。',
    '因为这很重要，所以这很重要。',
    '换句话说，这真的很重要。',
    '也就是说，这非常重要。',
    '总之，这很重要。',
    '总而言之，这真的很重要。',
    '因此，这很重要。',
    '更重要的是，这非常重要。',
  ].join('\n')
  const report = assessContentQuality(repetitive, {
    format: 'script',
    platform: '抖音',
    durationSeconds: 60,
    title: '重复稿',
  })
  assert.ok(report.density)
  assert.ok((report.density?.score ?? 10) < 6)
  assert.ok(report.issues.some(issue => issue.code === 'repeated-ideas' || issue.code === 'empty-transitions' || issue.code === 'density-low'))
})

test('定向修复：只接受唯一命中的原文片段并拒绝整篇替换', () => {
  const source = '第一段都保留原来的内容。\n\n第二段太长了，需要拆开。\n\n第三段都保留原来的内容。'
  const result = applyContentPatches(source, [
    { target: '第二段太长了，需要拆开。', replacement: '第二段太长了。\n\n需要拆开。' },
    { target: '保留原来的内容', replacement: '改写' },
    { target: source, replacement: '整篇重写' },
  ])
  assert.equal(result.applied.length, 1)
  assert.match(result.text, /第二段太长了。\n\n需要拆开。/)
  assert.equal(result.rejected.length, 2)
  assert.ok(result.rejected.some(item => item.reason === 'target-not-unique'))
  assert.ok(result.rejected.some(item => item.reason === 'target-too-large'))
})

test('定向修复：解析 patch JSON，提示词要求原样定位', () => {
  const patches = normalizeContentPatches(JSON.stringify({
    patches: [{ target: '第一句', replacement: '第一句更好', reason: '更短' }],
  }))
  assert.equal(patches.length, 1)
  assert.equal(patches[0].target, '第一句')
  const prompt = repairUserPrompt({
    title: '标题',
    draft: '第一句',
    format: 'article',
    issues: ['第一句太虚'],
  })
  assert.match(prompt, /需要修复的问题/)
  assert.match(prompt, /<draft>/)
})

test('内容质检：兼容“镜 1”与“镜头 01”两种脚本标题', () => {
  const script = [
    '# 工具越多越慢',
    '',
    '## 镜 1（约 8 秒）',
    '',
    '你收藏了很多工具，工作却还在返工。',
    '',
    '## 镜头 02（约 8 秒）',
    '',
    '先固定输入和交付物。',
    '',
    '## 分镜 3（约 8 秒）',
    '',
    '再写清合格标准和回退动作。',
    '',
    '## 镜头 04（约 8 秒）',
    '',
    '拿一件每周重复的工作试跑。',
    '',
    '## 镜头 05（约 8 秒）',
    '',
    '记录交付时间，不要只凭感觉。',
    '',
    '## 镜头 06（约 8 秒）',
    '',
    '三周没有稳定收益，就换流程。',
  ].join('\n')
  const report = assessContentQuality(script, {
    format: 'script',
    platform: '抖音',
    durationSeconds: 60,
    title: '工具越多越慢',
    strategy: {
      audience: '创作者',
      readerState: '收藏很多工具仍然返工',
      corePromise: '搭出最小工作流',
      coreInsight: '问题不在工具数量，而在流程没有定义',
      tension: '想更快却不断返工',
      evidencePlan: ['固定输入'],
      counterpoint: '一次性任务不适合流程化',
      emotionalArc: ['卡点', '转折', '行动'],
    },
  })
  assert.ok(report.dimensions.structure >= 8, `脚本结构分过低：${report.dimensions.structure}`)
})

test('OpenAI 兼容适配器：终审返回完整终稿', async () => {
  const fakeFetch = (async () => new Response(JSON.stringify({
    choices: [{ message: { content: '# 终稿\n\n这是终审后的正文。' } }],
  }), { status: 200, headers: { 'content-type': 'application/json' } })) as typeof fetch
  const adapter = new OpenAiCompatibleAdapter({ baseUrl: 'https://example.com/v1', apiKey: 'sk-test', model: 'model' }, fakeFetch)
  const article = await adapter.reviewPass({ title: '标题', draft: '草稿', format: 'article' })
  assert.match(article, /终审后的正文/)
})

test('OpenAI 兼容适配器：审稿面板返回结构化报告', async () => {
  const fakeFetch = (async () => new Response(JSON.stringify({
    choices: [{
      message: {
        content: JSON.stringify({
          score: 86,
          passed: true,
          blocking: [],
          judges: [
            { id: 'retention', score: 9, verdict: 'pass', issues: [], rewriteBrief: [] },
            { id: 'spoken', score: 8, verdict: 'pass', issues: [], rewriteBrief: [] },
            { id: 'freshness', score: 8, verdict: 'pass', issues: [], rewriteBrief: [] },
            { id: 'structure', score: 9, verdict: 'pass', issues: [], rewriteBrief: [] },
          ],
        }),
      },
    }],
  }), { status: 200, headers: { 'content-type': 'application/json' } })) as typeof fetch
  const adapter = new OpenAiCompatibleAdapter({ baseUrl: 'https://example.com/v1', apiKey: 'sk-test', model: 'model' }, fakeFetch)
  const panel = await adapter.panelReviewPass({ title: '标题', draft: '草稿', format: 'script' })
  assert.equal(panel.passed, true)
  assert.equal(panel.judges.length, 4)
})
