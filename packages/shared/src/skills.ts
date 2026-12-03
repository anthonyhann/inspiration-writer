import type { DraftFormat, WritingSkill, WritingSkillCategory } from './index.ts'

export const WRITING_SKILL_CATEGORY_LABEL: Record<WritingSkillCategory, string> = {
  structure: '结构',
  hook: '开头',
  style: '文风',
  visual: '画面',
  review: '质检',
}

/**
 * 内置写作 Skill：每条都是可执行的写作约束，直接进入提示词，不是展示用标签。
 * enabledByDefault 的 Skill 默认随成稿启用；用户可在写稿台逐个开关。
 */
export const BUILTIN_WRITING_SKILLS: WritingSkill[] = [
  {
    id: 'evidence-tension-payoff',
    name: '证据—张力—兑现',
    category: 'structure',
    description: '一篇只推一个锐利判断：先建立读者张力，用具体证据推进，在前 20% 兑现标题承诺。',
    appliesTo: ['script', 'article'],
    planInstructions: [
      '先写清五件事：具体读者处在什么场景、他想要什么、什么在阻碍他、这篇给出的单一判断是什么、读者看完能拿去做什么。',
      '情感曲线按“钩子→张力→转折→证据→兑现→行动”设计，不靠重复观点和空泛升华推进。',
    ].join('\n'),
    instructions: [
      '全文只围绕一个核心判断展开。开头 20% 内交付第一个明确结论，后面每一节都增加新事实、新解释、新反例或新动作，不能换句话重复同一观点。',
      '抽象观点后面必须跟具体场景、动作、数字、对比或可验证依据；没有材料支撑的判断写成条件句或假设，不伪装成事实。',
      '结尾兑现开头的承诺，给出读者今天能做的动作或可用的判断标准，不用口号和时代升华收尾。',
    ].join('\n'),
    builtin: true,
    enabledByDefault: true,
  },
  {
    id: 'reader-insight-boundary',
    name: '读者洞察与边界',
    category: 'structure',
    description: '把读者写成具体处境，区分事实、推断与假设；不用恐惧、羞耻、标签和虚假稀缺制造转化。',
    appliesTo: ['script', 'article'],
    planInstructions: [
      '读者只写具体场景、行为或原话，不写“所有人”“年轻人”“宝妈”这类空泛标签。',
      '把读者动机写成待验证假设，至少列出 2 种替代解释；素材没有证据时明确写“暂无素材证据”。',
      '准备一个能验证假设的观察或访谈问题，只用于策划，不写进正文。',
      '内容只承诺真实价值，不使用恐惧、羞耻、脆弱、道德绑架或虚假稀缺驱动互动。',
    ].join('\n'),
    instructions: [
      '读者心理只能用“可能”“通常”“如果你”表达，不贴标签、不把猜测写成事实，不编造用户原话、评论或调研。',
      '写读者行为时优先写可观察的动作、选择和代价，不用“你就是懒/怕/焦虑”替读者下结论。',
      '禁用“再不……就晚了”“只有……才不会被淘汰”“你活该”“最后几个名额”等恐惧、羞耻或虚假稀缺话术。',
      '结尾给读者自主选择的空间，不用道德绑架和强迫式 CTA。',
    ].join('\n'),
    builtin: true,
    enabledByDefault: true,
  },
  {
    id: 'hook-first-3s',
    name: '前三秒钩子',
    category: 'hook',
    description: '第一句必须制造信息差或具体冲突，禁止寒暄、自我介绍和“大家好”。',
    appliesTo: ['script', 'article'],
    planInstructions: '为正文准备 3 个可直接开场的候选钩子：反常识判断、具体场景冲突、读者正在经历的痛点。每个钩子写清它制造了什么信息差。',
    instructions: '开头第一句直接抛出冲突、反常识判断或具体场景；前 20% 必须让读者知道这篇要替他解决什么。禁止“大家好”“今天聊聊”“随着……的发展”这类预热句。',
    builtin: true,
    enabledByDefault: true,
  },
  {
    id: 'one-idea-one-paragraph',
    name: '一段一层意思',
    category: 'structure',
    description: '每个自然段只推进一个意思，段首句就是该段结论。',
    appliesTo: ['article'],
    instructions: '每个自然段只讲一层意思，段首句直接给该段结论，后面用事实、场景或推理支撑；段落之间用因果或转折衔接，不堆砌并列短句。',
    builtin: true,
    enabledByDefault: true,
  },
  {
    id: 'show-dont-tell',
    name: '用细节代替形容',
    category: 'style',
    description: '优先写动作、数字、对话和具体物件，少用形容词堆叠。',
    appliesTo: ['script', 'article'],
    instructions: '把抽象评价换成可感知的细节：动作、数字、对话、具体物件、时间与地点。每 300 字至少有一处具体细节；删除“非常”“极其”“堪称”这类空泛修饰。',
    builtin: true,
    enabledByDefault: true,
  },
  {
    id: 'no-ai-cadence',
    name: '去 AI 腔',
    category: 'style',
    description: '禁用排比套话、升华式结尾和“不是……而是……”句式。',
    appliesTo: ['script', 'article'],
    instructions: [
      '禁用以下模式：三段式排比、“不是 A，而是 B”、“真正的 X，是 Y”、“值得注意的是”“综上所述”“首先……其次……最后……”、结尾升华到时代或人生、每段都用相同句式开头。',
      '禁用空泛商业黑话：赋能、抓手、底层逻辑、顶层设计、认知跃迁、降本增效、全链路、内容矩阵、商业闭环。',
      '句子长短要有变化，允许出现短句和口语化转折；不要在结尾总结“希望对你有帮助”。',
    ].join('\n'),
    builtin: true,
    enabledByDefault: true,
  },
  {
    id: 'concrete-cta',
    name: '具体下一步',
    category: 'hook',
    description: '结尾给一个可立即执行的动作，不喊口号。',
    appliesTo: ['script', 'article'],
    instructions: '结尾给出一个今天就能做的具体动作，写清动作本身和判断标准；不要用“让我们一起”“未来可期”这类口号，也不要强行升华。',
    builtin: true,
    enabledByDefault: true,
  },
  {
    id: 'script-shot-discipline',
    name: '口播与画面分离',
    category: 'visual',
    description: '脚本正文只写口播，画面信息全部交给分镜表。',
    appliesTo: ['script'],
    planInstructions: '分镜表必须与口播一一对应：每镜写清景别、主体动作、环境和光线；画面里不出现文字，不安排无法实拍的特效。',
    instructions: '脚本正文只写观众听到的口播和字幕；不要在正文里写“画面：”“镜头：”这类制作说明，画面全部交给分镜表。',
    builtin: true,
    enabledByDefault: true,
  },
  {
    id: 'rhythm-read-aloud',
    name: '口播节奏',
    category: 'style',
    description: '按口语节奏写，句子短，允许语气词，避免书面长句。',
    appliesTo: ['script'],
    instructions: '按念出来的节奏写：单句不超过 25 字，长句必须拆分；允许“其实”“但问题是”这类口语转折；每 3-4 句安排一次停顿或转折，避免平铺直叙。',
    builtin: true,
    enabledByDefault: false,
  },
  {
    id: 'fact-discipline',
    name: '事实纪律',
    category: 'review',
    description: '不编造数字、人名、来源；没有的事实改成可核验的判断。',
    appliesTo: ['script', 'article'],
    planInstructions: '把每条材料分成三类：素材直接给出、可从素材推出、需要外部核验。只有前两类可以进入正文作为确定陈述。',
    instructions: '不要编造数字、人名、引语、产品结论、来源、第一人称亲历、对白或具体时间场景。素材没有的数据不要写；推断写成“可能/通常/取决于”，假设写清验证方式。',
    builtin: true,
    enabledByDefault: true,
  },
  {
    id: 'title-promise-check',
    name: '标题兑现',
    category: 'review',
    description: '标题承诺什么，正文就必须在开头 20% 内兑现什么。',
    appliesTo: ['script', 'article'],
    planInstructions: '为每个候选标题写一句“读者看完能得到什么”，确保标题承诺与大纲第一段一致。',
    instructions: '正文必须兑现标题的承诺，并在开头 20% 的篇幅里给出核心答案；如果素材撑不起标题，改写标题而不是硬写。',
    builtin: true,
    enabledByDefault: true,
  },
  {
    id: 'visual-anchor',
    name: '配图锚点',
    category: 'visual',
    description: '每张配图都绑定具体段落，图注说明它证明了什么。',
    appliesTo: ['article'],
    planInstructions: '每张配图都要绑定一个具体小标题，并说明这张图让读者看懂什么；不要生成与正文无关的装饰图。',
    instructions: '配图规划要写清放置位置、图注和它支撑的论点；图注用一句话说明读者应该从图中看到什么。',
    builtin: true,
    enabledByDefault: true,
  },
  {
    id: 'xiaohongshu-note',
    name: '小红书笔记体',
    category: 'style',
    description: '短段落、口语化、可扫读，适合图文种草与经验帖。',
    appliesTo: ['article'],
    instructions: '写成小红书图文笔记：段落 1-3 行，多用短句和换行；开头直接给结果或痛点；正文用“①②③”或短小标题分层；结尾给一句可执行建议和 3-5 个话题标签。',
    builtin: true,
    enabledByDefault: false,
  },
  {
    id: 'deep-explainer',
    name: '深度解释',
    category: 'structure',
    description: '用类比和分层解释把复杂概念讲透，适合公众号长文。',
    appliesTo: ['article'],
    planInstructions: '为每个抽象概念准备一个生活化类比，并规划“是什么—为什么重要—怎么用”三层结构。',
    instructions: '每引入一个抽象概念，立刻给一个生活化类比，再说明它为什么重要、怎么用；层层递进，不跳步；允许在关键处重复核心定义。',
    builtin: true,
    enabledByDefault: false,
  },
]

export function findSkill(id: string): WritingSkill | undefined {
  return BUILTIN_WRITING_SKILLS.find(skill => skill.id === id)
}

export function skillsForFormat(format: DraftFormat, ids?: string[]): WritingSkill[] {
  const wanted = ids?.length ? new Set(ids) : new Set(BUILTIN_WRITING_SKILLS.filter(skill => skill.enabledByDefault).map(skill => skill.id))
  return BUILTIN_WRITING_SKILLS.filter(skill => wanted.has(skill.id) && skill.appliesTo.includes(format))
}

export function composeSkillInstructions(skills: WritingSkill[], stage: 'plan' | 'write'): string {
  const lines = skills.flatMap(skill => {
    if (stage === 'plan') return skill.planInstructions ? [`- ${skill.planInstructions}`] : []
    return [`- ${skill.instructions}`]
  })
  if (!lines.length) return ''
  return ['写作 Skill（必须遵守）：', ...lines].join('\n')
}
