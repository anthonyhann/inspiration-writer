import assert from 'node:assert/strict'
import test from 'node:test'
import { applyOps, emptyState } from '../src/ops.ts'
import { Timeline } from '../src/timeline.ts'

test('applyOps：白名单——未知 op 与未知字段被拒绝/忽略', () => {
  const state = emptyState()
  const { receipts, errors } = applyOps(state, [
    { op: 'drop_database' },
    { op: 'add_item', kind: 'note', title: '测试', body: 'x', hack: 'evil' },
    'not-an-object',
  ])
  assert.equal(errors.length, 2) // 未知 op + 非对象
  assert.equal(receipts.length, 1)
  const item = state.items[0]
  assert.equal(item.title, '测试')
  assert.equal((item as unknown as Record<string, unknown>).hack, undefined, '未知字段不得写入')
})

test('applyOps：kind/status/platform 全部枚举校验，坏值报错不落库', () => {
  const state = emptyState()
  const { errors } = applyOps(state, [
    { op: 'add_item', kind: 'bomb', title: 'a' },
    { op: 'set_format', format: 'poem' },
    { op: 'add_item', kind: 'note', title: 'ok' },
    { op: 'set_status', id: 'nope', status: 'draft' },
    { op: 'schedule_item', id: 'nope', scheduledAt: 'not-a-date' },
  ])
  assert.equal(errors.length, 4)
  assert.equal(state.items.length, 1)
})

test('applyOps：字段截断生效', () => {
  const state = emptyState()
  applyOps(state, [{ op: 'add_item', kind: 'note', title: 'x'.repeat(999), body: 'y' }])
  assert.equal(state.items[0].title.length, 120)
})

test('applyOps：tags 清洗与数量上限', () => {
  const state = emptyState()
  applyOps(state, [{ op: 'add_item', kind: 'note', title: 't', tags: [' AI ', '', 42, ...Array.from({ length: 20 }, (_, i) => `t${i}`)] }])
  assert.equal(state.items[0].tags.length, 12)
  assert.ok(state.items[0].tags.includes('AI'))
})

test('Timeline：每步操作落时间线，undo 一步恢复', () => {
  const tl = new Timeline()
  tl.apply('记灵感', [{ op: 'add_item', kind: 'note', title: '关于 agent 的想法' }], 'ui')
  const beforeCount = tl.read().items.length
  assert.equal(beforeCount, 1)
  const { entry } = tl.apply('对话：删掉它', [{ op: 'delete_item', id: tl.read().items[0].id }], 'chat')
  assert.equal(entry.actor, 'chat')
  assert.equal(tl.read().items.length, 0)
  const undo = tl.undo()
  assert.equal(undo.ok, true)
  assert.equal(tl.read().items.length, 1)
  assert.equal(tl.entries().length, 2, '回退不抹掉时间线记录')
})

test('Timeline：undo 逐步回退——先撤后记的条目，再撤标题改动', () => {
  const tl = new Timeline()
  const { result } = tl.apply('记灵感', [{ op: 'add_item', kind: 'note', title: '原标题' }], 'ui')
  const target = result.receipts[0].target as string
  tl.apply('改标题', [{ op: 'update_item', id: target, title: '新标题' }], 'chat')
  tl.apply('再记一条', [{ op: 'add_item', kind: 'quote', title: '金句' }], 'ui')
  assert.equal(tl.read().items.length, 2)
  // 撤销最近一步：删掉后记的条目
  const first = tl.undo()
  assert.equal(first.ok, true)
  assert.equal(first.label, '再记一条')
  assert.equal(tl.read().items.length, 1)
  // 再撤一步：标题改回原标题
  const second = tl.undo()
  assert.equal(second.ok, true)
  assert.equal(tl.read().items[0].title, '原标题')
  assert.equal(tl.entries().length, 3, '回退不抹掉时间线记录（append-only）')
})

test('Timeline：空操作不占撤销位', () => {
  const tl = new Timeline()
  tl.apply('问了一句话', [], 'chat')
  assert.equal(tl.canUndo(), false)
})
