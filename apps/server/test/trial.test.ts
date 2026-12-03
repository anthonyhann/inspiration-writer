import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { Store } from '../src/store.ts'

test('试用账本：首次 3 次、消耗递减、邀请码加额度', () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'iw-trial-'))
  const store = new Store(dataDir)
  try {
    assert.equal(store.trial('writer@example.com').remaining, 3)
    assert.equal(store.consumeTrial('writer@example.com'), true)
    assert.equal(store.consumeTrial('writer@example.com'), true)
    assert.equal(store.consumeTrial('writer@example.com'), true)
    assert.equal(store.consumeTrial('writer@example.com'), false)
    assert.equal(store.trial('writer@example.com').remaining, 0)

    const result = store.redeemInvite('writer@example.com', 'iw-beta')
    assert.equal(result.ok, true)
    assert.equal(result.trial.total, 6)
    assert.equal(result.trial.remaining, 3)
    assert.equal(store.trial('writer@example.com').remaining, 3)
  } finally {
    store.close()
    rmSync(dataDir, { recursive: true, force: true })
  }
})
