export const CHANNEL_IDS = [
  'xiaohongshu',
  'douyin',
  'shipinhao',
  'wechat',
  'bilibili',
  'zhihu',
] as const

export type ChannelId = (typeof CHANNEL_IDS)[number]

export interface ChannelProfile {
  id: ChannelId
  label: string
  platformClass: string
  titleMax: number
  allowLinks: boolean
  tagsMax: number
  tone: string
  language: string
  hooks: string[]
  ctaRules: string[]
  formatRules: string[]
  redlines: string[]
  calibrated: boolean
}

export const CHANNEL_PROFILES: Record<ChannelId, ChannelProfile> = {
  xiaohongshu: {
    id: 'xiaohongshu',
    label: '小红书',
    platformClass: 'xhs',
    titleMax: 20,
    allowLinks: false,
    tagsMax: 10,
    tone: '50% 真实体验 / 30% 具体方法 / 20% 行动引导',
    language: '普通话书面，短句、可带一点口语',
    hooks: ['封面大字自带钩子', '首段先给结果或反常识', '标题具体、不标题党'],
    ctaRules: ['禁外链', '用「评论区扣 1」「主页简介看完整版」', '不放二维码/微信号'],
    formatRules: ['标题 ≤20 字', '短段落', '3-8 个话题标签'],
    redlines: ['外链', '夸大承诺', '未标注 AI 生成'],
    calibrated: true,
  },
  douyin: {
    id: 'douyin',
    label: '抖音',
    platformClass: 'douyin',
    titleMax: 30,
    allowLinks: false,
    tagsMax: 5,
    tone: '80% 直接表达 / 10% 梗 / 10% 行动',
    language: '普通话口播，句子短，能直接念',
    hooks: ['前 3 秒出现痛点/好奇/共鸣', '一句话一个信息点', '结尾给下一步'],
    ctaRules: ['禁外链', '用「完整版在主页/B站」', '不提 YouTube'],
    formatRules: ['口播脚本一句一行', '前 3 秒钩子', '字幕友好'],
    redlines: ['外链', '平台外导流', '未标注 AI 生成'],
    calibrated: true,
  },
  shipinhao: {
    id: 'shipinhao',
    label: '视频号',
    platformClass: 'sph',
    titleMax: 30,
    allowLinks: false,
    tagsMax: 5,
    tone: '30% 观点 / 60% 实在话 / 10% 行动',
    language: '普通话为主，稳重、少梗',
    hooks: ['前 3 秒直给问题', '中段给可执行步骤', '结尾引导评论'],
    ctaRules: ['微信生态内导公众号/私域', '不放站外链接'],
    formatRules: ['口播脚本', '前 3 秒钩子', '适合竖屏字幕'],
    redlines: ['站外链接', '夸大承诺', '未标注 AI 生成'],
    calibrated: false,
  },
  wechat: {
    id: 'wechat',
    label: '公众号',
    platformClass: 'wechat',
    titleMax: 64,
    allowLinks: true,
    tagsMax: 3,
    tone: '10% 实验 / 70% 体系化 / 20% 行动',
    language: '标准书面语，结构清楚',
    hooks: ['开头亮「本文你会看到什么」', '小标题体系化', '案例与结论对应'],
    ctaRules: ['文末给「下一步」或 GitHub', '可附长文链接'],
    formatRules: ['长文自然段', '小标题', '可导出 Markdown/HTML'],
    redlines: ['虚假数据', '未标注 AI 生成'],
    calibrated: true,
  },
  bilibili: {
    id: 'bilibili',
    label: 'B站',
    platformClass: 'bili',
    titleMax: 60,
    allowLinks: true,
    tagsMax: 8,
    tone: '30% 实验 / 60% 技术实在话 / 10% 行动',
    language: '普通话口播 + 技术深度',
    hooks: ['前 30 秒亮「这条片你会看到什么」', '章节清楚', '结论先行'],
    ctaRules: ['GitHub/工具链接可放', '结尾引导三连/评论'],
    formatRules: ['长视频脚本', '章节/时间点', '技术细节准确'],
    redlines: ['未经验证的技术结论', '未标注 AI 生成'],
    calibrated: true,
  },
  zhihu: {
    id: 'zhihu',
    label: '知乎',
    platformClass: 'zhihu',
    titleMax: 80,
    allowLinks: true,
    tagsMax: 5,
    tone: '5% 观点 / 75% 论证 / 20% 行动',
    language: '标准书面语，不抖机灵',
    hooks: ['回答问题式开头', '先给结论再展开', '证据与边界清楚'],
    ctaRules: ['给下一步或 GitHub 链接', '不硬广、不留微信'],
    formatRules: ['长文', '小标题', '引用来源'],
    redlines: ['硬广', '虚假数据', '未标注 AI 生成'],
    calibrated: true,
  },
}

export const GENERIC_CHANNEL: ChannelProfile = {
  id: 'xiaohongshu',
  label: '通用中文社媒',
  platformClass: 'xhs',
  titleMax: 40,
  allowLinks: true,
  tagsMax: 8,
  tone: '30% 观点 / 60% 实在话 / 10% 行动',
  language: '普通话书面',
  hooks: ['首段钩子', '中段给方法', '结尾给行动'],
  ctaRules: ['常规 CTA', '外链默认允许'],
  formatRules: ['标题具体', '段落短', '标签适量'],
  redlines: ['虚假数据', '未标注 AI 生成'],
  calibrated: false,
}
