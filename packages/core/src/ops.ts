// ops DSL：灵感写手的唯一写入口。界面、对话、MCP 工具、发布中心全部收敛到这里。
// 纪律（继承自行业验证的模式，自有实现）：
//  1. 模型输出/外部输入一律当不可信数据：白名单 op、字段截断、枚举校验
//  2. 每次操作产出回执（receipts/errors），供时间线与前端展示
//  3. 所有 id 由内核生成，外部传入的 id 只用于引用既有对象

export const STATUSES = ['idea', 'outline', 'draft', 'ready', 'published'] as const
export type Status = (typeof STATUSES)[number]

export const ITEM_KINDS = ['note', 'quote', 'link', 'image', 'video'] as const
export type ItemKind = (typeof ITEM_KINDS)[number]

export const PLATFORMS = ['公众号', '小红书', '抖音', 'B站', '视频号', '微博', '知乎', '掘金', 'X', '今日头条'] as const
export type Platform = (typeof PLATFORMS)[number]

export const DRAFT_FORMATS = ['script', 'article'] as const
export type DraftFormat = (typeof DRAFT_FORMATS)[number]

export interface Item {
  id: string
  kind: ItemKind
  title: string
  body: string
  tags: string[]
  status: Status
  platform?: Platform
  scheduledAt?: string | null
  url?: string
  createdAt: string
  production?: Production | null
  /** 画布上的位置与旋转；未设置时由布局算法自动散落。 */
  pos?: { x: number; y: number; r?: number }
}

export interface Production {
  status: 'running' | 'done' | 'failed' | 'cancelled'
  title: string
  format: DraftFormat
  coverText: string
  article: string
  savedPath?: string
  startedAt?: string
  finishedAt?: string
}

export interface Skill {
  id: string
  name: string
  rule: string
  status: 'proposed' | 'active' | 'exported'
  source: string
  createdAt: string
}

export interface State {
  items: Item[]
  skills: Skill[]
  activeStyleId: string | null
  draftFormat: DraftFormat
}

export type Op =
  | { op: 'add_item'; kind: ItemKind; title?: string; body?: string; tags?: string[]; url?: string; platform?: Platform; pos?: { x: number; y: number; r?: number } }
  | { op: 'update_item'; id: string; title?: string; body?: string; tags?: string[]; pos?: { x: number; y: number; r?: number } | null }
  | { op: 'delete_item'; id: string }
  | { op: 'set_status'; id: string; status: Status }
  | { op: 'schedule_item'; id: string; scheduledAt: string | null; platform?: Platform }
  | { op: 'set_format'; format: DraftFormat }
  | { op: 'add_skill'; name: string; rule: string; source?: string }
  | { op: 'update_skill'; id: string; name?: string; rule?: string; status?: Skill['status'] }
  | { op: 'delete_skill'; id: string }
  | { op: 'set_style'; id: string | null }

export interface Receipt {
  op: string
  target?: string
  text: string
  error?: string
}

export interface OpResult {
  receipts: Receipt[]
  errors: string[]
}

const OPS: Record<string, string[]> = {
  add_item: ['kind', 'title', 'body', 'tags', 'url', 'platform', 'pos'],
  update_item: ['id', 'title', 'body', 'tags', 'pos'],
  delete_item: ['id'],
  set_status: ['id', 'status'],
  schedule_item: ['id', 'scheduledAt', 'platform'],
  set_format: ['format'],
  add_skill: ['name', 'rule', 'source'],
  update_skill: ['id', 'name', 'rule', 'status'],
  delete_skill: ['id'],
  set_style: ['id'],
}

const MAX = { title: 120, body: 200_000, tag: 24, url: 2048, name: 60, rule: 2000, source: 120, tags: 12, ids: 20 }

let counter = 0
export function newId(prefix: string): string {
  counter += 1
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`
}

/** 文本清洗：只收字符串，截断到 max，去首尾空白。非字符串返回 undefined。 */
export function text(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (!trimmed) return undefined
  return trimmed.slice(0, max)
}

function tags(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value
    .map(tag => text(tag, MAX.tag))
    .filter((tag): tag is string => Boolean(tag))
    .slice(0, MAX.tags)
}

function enumOf<T extends readonly string[]>(list: T, value: unknown): T[number] | undefined {
  return typeof value === 'string' && (list as readonly string[]).includes(value) ? (value as T[number]) : undefined
}

function isISO(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value))
}

/** 画布位置：只接受有限数字，限制在合理范围内，避免把卡片拖到找不到的地方。 */
function canvasPos(value: unknown): Item['pos'] | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const row = value as Record<string, unknown>
  const x = typeof row.x === 'number' && Number.isFinite(row.x) ? Math.max(-20000, Math.min(20000, Math.round(row.x))) : undefined
  const y = typeof row.y === 'number' && Number.isFinite(row.y) ? Math.max(-20000, Math.min(20000, Math.round(row.y))) : undefined
  if (x === undefined || y === undefined) return undefined
  const r = typeof row.r === 'number' && Number.isFinite(row.r) ? Math.max(-15, Math.min(15, Math.round(row.r * 10) / 10)) : 0
  return { x, y, r }
}

/** 把一组 op 应用到 state（就地修改）。不可信字段全部过滤，错误聚到 errors，不中断。 */
export function applyOps(state: State, input: unknown, now = new Date()): OpResult {
  const receipts: Receipt[] = []
  const errors: string[] = []
  if (!Array.isArray(input)) {
    errors.push('ops 必须是数组')
    return { receipts, errors }
  }
  for (const raw of input.slice(0, 200)) {
    if (raw === null || typeof raw !== 'object') {
      errors.push('op 必须是对象')
      continue
    }
    const spec = raw as Record<string, unknown>
    const name = typeof spec.op === 'string' ? spec.op : ''
    if (!OPS[name]) {
      errors.push(`未知操作：${String(name).slice(0, 20) || '(空)'}`)
      continue
    }
    // 白名单字段之外的键一律忽略（防止注入未知字段）；op 字段本身用已校验的名字
    const op: Record<string, unknown> = { op: name }
    for (const key of OPS[name]) op[key] = spec[key]
    applyOp(state, op as unknown as Op, { receipts, errors, now })
  }
  return { receipts, errors }
}

function applyOp(state: State, op: Op, sink: { receipts: Receipt[]; errors: string[]; now: Date }): void {
  const { receipts, errors, now } = sink
  const at = now.toISOString()
  const find = (id: unknown): Item | undefined => {
    const key = typeof id === 'string' ? id : ''
    return state.items.find(item => item.id === key)
  }
  switch (op.op) {
    case 'add_item': {
      const kind = enumOf(ITEM_KINDS, op.kind)
      if (!kind) {
        errors.push('add_item：kind 无效')
        return
      }
      const item: Item = {
        id: newId('it'),
        kind,
        title: text(op.title, MAX.title) ?? text(op.body, MAX.title)?.split('\n')[0] ?? '未命名',
        body: text(op.body, MAX.body) ?? '',
        tags: tags(op.tags),
        status: 'idea',
        url: text(op.url, MAX.url),
        platform: enumOf(PLATFORMS, op.platform),
        scheduledAt: null,
        createdAt: at,
        production: null,
        ...(canvasPos(op.pos) ? { pos: canvasPos(op.pos) } : {}),
      }
      state.items.unshift(item)
      receipts.push({ op: 'add_item', target: item.id, text: `记下《${item.title}》` })
      return
    }
    case 'update_item': {
      const item = find(op.id)
      if (!item) {
        errors.push('update_item：找不到对象')
        return
      }
      const title = text(op.title, MAX.title)
      if (title) item.title = title
      const body = text(op.body, MAX.body)
      if (body) item.body = body
      if (Array.isArray(op.tags)) item.tags = tags(op.tags)
      if ('pos' in op) item.pos = canvasPos(op.pos)
      receipts.push({ op: 'update_item', target: item.id, text: `更新了《${item.title}》` })
      return
    }
    case 'delete_item': {
      const item = find(op.id)
      if (!item) {
        errors.push('delete_item：找不到对象')
        return
      }
      state.items = state.items.filter(row => row.id !== item.id)
      receipts.push({ op: 'delete_item', text: `删除了《${item.title}》` })
      return
    }
    case 'set_status': {
      const item = find(op.id)
      const status = enumOf(STATUSES, op.status)
      if (!item || !status) {
        errors.push('set_status：对象或状态无效')
        return
      }
      item.status = status
      receipts.push({ op: 'set_status', target: item.id, text: `《${item.title}》标记为 ${status}` })
      return
    }
    case 'schedule_item': {
      const item = find(op.id)
      if (!item) {
        errors.push('schedule_item：找不到对象')
        return
      }
      if (op.scheduledAt !== null && !isISO(op.scheduledAt)) {
        errors.push('schedule_item：时间不是有效的 ISO 8601')
        return
      }
      const platform = enumOf(PLATFORMS, op.platform)
      item.scheduledAt = op.scheduledAt
      if (platform) item.platform = platform
      receipts.push({
        op: 'schedule_item',
        target: item.id,
        text: op.scheduledAt ? `《${item.title}》排到 ${op.scheduledAt}` : `取消《${item.title}》的排期`,
      })
      return
    }
    case 'set_format': {
      const format = enumOf(DRAFT_FORMATS, op.format)
      if (!format) {
        errors.push('set_format：格式无效')
        return
      }
      state.draftFormat = format
      receipts.push({ op: 'set_format', text: `体裁切换为 ${format}` })
      return
    }
    case 'add_skill': {
      const name = text(op.name, MAX.name)
      const rule = text(op.rule, MAX.rule)
      if (!name || !rule) {
        errors.push('add_skill：名称和规则不能为空')
        return
      }
      const skill: Skill = {
        id: newId('sk'),
        name,
        rule,
        source: text(op.source, MAX.source) ?? 'manual',
        status: 'proposed',
        createdAt: at,
      }
      state.skills.unshift(skill)
      receipts.push({ op: 'add_skill', target: skill.id, text: `新规则「${skill.name}」待确认` })
      return
    }
    case 'update_skill': {
      const key = typeof op.id === 'string' ? op.id : ''
      const skill = state.skills.find(row => row.id === key)
      if (!skill) {
        errors.push('update_skill：找不到规则')
        return
      }
      const name = text(op.name, MAX.name)
      if (name) skill.name = name
      const rule = text(op.rule, MAX.rule)
      if (rule) skill.rule = rule
      const status = enumOf(['proposed', 'active', 'exported'] as const, op.status)
      if (status) skill.status = status
      receipts.push({ op: 'update_skill', target: skill.id, text: `更新规则「${skill.name}」` })
      return
    }
    case 'delete_skill': {
      const key = typeof op.id === 'string' ? op.id : ''
      const index = state.skills.findIndex(row => row.id === key)
      if (index < 0) {
        errors.push('delete_skill：找不到规则')
        return
      }
      const [removed] = state.skills.splice(index, 1)
      if (state.activeStyleId === removed.id) state.activeStyleId = null
      receipts.push({ op: 'delete_skill', text: `删除规则「${removed.name}」` })
      return
    }
    case 'set_style': {
      state.activeStyleId = typeof op.id === 'string' || op.id === null ? op.id : state.activeStyleId
      receipts.push({ op: 'set_style', text: op.id ? '切换写作风格' : '取消写作风格' })
      return
    }
  }
}

export function emptyState(): State {
  return { items: [], skills: [], activeStyleId: null, draftFormat: 'article' }
}
