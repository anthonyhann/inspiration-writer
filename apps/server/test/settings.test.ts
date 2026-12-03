import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { Store } from '../src/store.ts'

test('设置：紧凑密度、减少动效与发布前确认可持久化', () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'iw-settings-'))
  const store = new Store(dataDir)
  try {
    assert.equal(store.settings().compactDensity, false)
    assert.equal(store.settings().reduceMotion, false)
    assert.equal(store.settings().publishConfirm, true)
    store.updateSettings({ compactDensity: true, reduceMotion: true, publishConfirm: false })
    assert.equal(store.settings().compactDensity, true)
    assert.equal(store.settings().reduceMotion, true)
    assert.equal(store.settings().publishConfirm, false)
  } finally {
    store.close()
    rmSync(dataDir, { recursive: true, force: true })
  }
})

test('设置：首次引导标记持久化，不随端口变化丢失', () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'iw-onboarded-'))
  const store = new Store(dataDir)
  try {
    assert.equal(store.settings().onboarded, false)
    store.updateSettings({ onboarded: true })
    assert.equal(store.settings().onboarded, true)

    // 重新打开数据库（模拟应用重启）后仍应保持已关闭
    store.close()
    const reopened = new Store(dataDir)
    try {
      assert.equal(reopened.settings().onboarded, true)
    } finally {
      reopened.close()
    }
  } finally {
    rmSync(dataDir, { recursive: true, force: true })
  }
})

test('画布：卡片位置可保存并在重启后恢复', () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'iw-canvas-pos-'))
  const store = new Store(dataDir)
  try {
    const item = store.loadState().items[0]
    store.apply('移动卡片', [{ op: 'update_item', id: item.id, pos: { x: 320, y: -140, r: -2.5 } }], 'ui')

    const saved = store.loadState().items.find(row => row.id === item.id)
    assert.deepEqual(saved?.pos, { x: 320, y: -140, r: -2.5 })

    // 模拟应用重启：重新打开数据库后位置仍在
    store.close()
    const reopened = new Store(dataDir)
    try {
      const restored = reopened.loadState().items.find(row => row.id === item.id)
      assert.deepEqual(restored?.pos, { x: 320, y: -140, r: -2.5 })
    } finally {
      reopened.close()
    }
  } finally {
    rmSync(dataDir, { recursive: true, force: true })
  }
})
