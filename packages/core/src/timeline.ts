// 时间线：append-only 操作日志 + 回退。工程式改稿的地基——
// 每一步都是确定的操作记录（像工程师的 commit），可回放、可单步回退、可审计。
// 纯内存实现，持久化由 server 层负责（SQLite）。

import { applyOps, emptyState, type Op, type OpResult, type Receipt, type State } from './ops.ts'

export interface TimelineEntry {
  seq: number
  id: string
  at: string
  label: string
  actor: string
  ops: Op[]
  receipts: Receipt[]
  errors: string[]
  engine?: string
}

export interface TimelineSnapshot {
  state: State
  log: TimelineEntry[]
  canUndo: boolean
  nextSeq: number
}

const clone = <T>(value: T): T => structuredClone(value)
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)

let entryCounter = 0
function entryId(): string {
  entryCounter += 1
  return `tl_${Date.now().toString(36)}_${entryCounter.toString(36)}`
}

export class Timeline {
  private state: State
  private log: TimelineEntry[] = []
  private undoStack: { label: string; before: State; after: State }[] = []
  private nextSeq = 1
  private maxUndo: number
  private maxLog: number

  constructor(initial?: State, { maxUndo = 100, maxLog = 2000 } = {}) {
    this.state = initial ?? emptyState()
    this.maxUndo = maxUndo
    this.maxLog = maxLog
  }

  read(): State {
    return this.state
  }

  entries(): TimelineEntry[] {
    return this.log
  }

  canUndo(): boolean {
    return this.undoStack.length > 0
  }

  /**
   * 应用一组操作并记录到时间线。
   * @param label 展示在时间线上的说明（如「对话：把第3镜换成俯拍」）
   * @param actor 来源：ui / chat / mcp / publish / system
   */
  apply(label: string, ops: unknown, actor: string, { undoable = true, now = new Date() } = {}): { result: OpResult; entry: TimelineEntry } {
    const before = undoable ? clone(this.state) : null
    const result = applyOps(this.state, ops, now)
    const entry: TimelineEntry = {
      seq: this.nextSeq++,
      id: entryId(),
      at: now.toISOString(),
      label,
      actor,
      ops: (Array.isArray(ops) ? ops : []) as Op[],
      receipts: result.receipts,
      errors: result.errors,
    }
    this.log.push(entry)
    if (this.log.length > this.maxLog) this.log.splice(0, this.log.length - this.maxLog)
    if (undoable && before && !same(before, this.state)) {
      this.undoStack.push({ label, before, after: clone(this.state) })
      if (this.undoStack.length > this.maxUndo) this.undoStack.shift()
    }
    return { result, entry }
  }

  /**
   * 回退最近一步。三方合并的骨架：只回退「这一步改过、之后没被改」的部分。
   * M0 先实现保守版（整态比对：之后有改动时拒绝回退并说明），逐字段三方合并排 M1。
   */
  undo(): { ok: boolean; label: string | null; reason?: string } {
    const step = this.undoStack.pop()
    if (!step) return { ok: false, label: null, reason: '没有可回退的步骤' }
    if (!same(this.state, step.after)) {
      // 回滚 undoStack 不然这步就丢了——保守处理：放回栈顶
      this.undoStack.push(step)
      return { ok: false, label: step.label, reason: '之后有更新的改动覆盖了这一步；逐字段三方合并将在 M1 提供' }
    }
    this.state = clone(step.before)
    return { ok: true, label: step.label }
  }

  snapshot(): TimelineSnapshot {
    return { state: clone(this.state), log: [...this.log], canUndo: this.undoStack.length > 0, nextSeq: this.nextSeq }
  }
}
