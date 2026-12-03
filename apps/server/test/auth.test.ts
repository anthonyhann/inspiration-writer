import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { Store } from '../src/store.ts'
import { startServer } from '../src/index.ts'

test('邮箱密码：注册、登录、改密与旧会话失效', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'iw-auth-'))
  const server = await startServer({ dataDir, port: 0 })
  const base = `http://127.0.0.1:${server.port}`
  try {
    const register = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: 'Writer@Example.COM',
        password: 'initial-password',
        deviceId: 'auth-device-1',
        deviceName: 'Auth Mac',
      }),
    })
    assert.equal(register.status, 200)
    const registerBody = await register.json() as { user: { email: string } }
    assert.equal(registerBody.user.email, 'writer@example.com')
    const cookie1 = register.headers.get('set-cookie')?.split(';')[0]
    assert.ok(cookie1)

    const secondLogin = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: 'writer@example.com',
        password: 'initial-password',
        deviceId: 'auth-device-2',
        deviceName: 'Second Mac',
      }),
    })
    assert.equal(secondLogin.status, 200)
    const cookie2 = secondLogin.headers.get('set-cookie')?.split(';')[0]
    assert.ok(cookie2)

    const wrongCurrent = await fetch(`${base}/api/auth/password`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: cookie1! },
      body: JSON.stringify({ currentPassword: 'wrong-password', newPassword: 'next-password' }),
    })
    assert.equal(wrongCurrent.status, 400)

    const changed = await fetch(`${base}/api/auth/password`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: cookie1! },
      body: JSON.stringify({ currentPassword: 'initial-password', newPassword: 'next-password' }),
    })
    assert.equal(changed.status, 200)

    const keptSession = await fetch(`${base}/api/auth/me`, { headers: { cookie: cookie1! } })
    assert.equal(keptSession.status, 200)
    const removedSession = await fetch(`${base}/api/auth/me`, { headers: { cookie: cookie2! } })
    assert.equal(removedSession.status, 401)

    const oldPassword = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'writer@example.com', password: 'initial-password' }),
    })
    assert.equal(oldPassword.status, 401)

    const newPassword = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'writer@example.com', password: 'next-password' }),
    })
    assert.equal(newPassword.status, 200)
  } finally {
    server.close()
    rmSync(dataDir, { recursive: true, force: true })
  }
})

test('旧手机号会话表可迁移到邮箱密码且不会恢复旧会话', () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'iw-auth-migrate-'))
  const dbPath = join(dataDir, 'app.sqlite')
  const legacy = new DatabaseSync(dbPath)
  legacy.exec(`
    CREATE TABLE sessions (
      token_hash TEXT PRIMARY KEY,
      phone TEXT NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      device_id TEXT,
      device_name TEXT
    );
    CREATE TABLE trial_ledger (
      phone TEXT PRIMARY KEY,
      total INTEGER NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE invite_redemptions (
      code TEXT NOT NULL,
      phone TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY(code, phone)
    );
    CREATE TABLE devices (
      id TEXT NOT NULL,
      phone TEXT NOT NULL,
      name TEXT NOT NULL,
      last_seen_at TEXT NOT NULL,
      PRIMARY KEY(id, phone)
    );
  `)
  const legacyHash = createHash('sha256').update('legacy-token').digest('hex')
  legacy.prepare('INSERT INTO sessions(token_hash, phone, created_at, expires_at) VALUES(?, ?, ?, ?)').run(
    legacyHash,
    '13800138000',
    new Date().toISOString(),
    new Date(Date.now() + 86_400_000).toISOString(),
  )
  legacy.close()

  const store = new Store(dataDir)
  try {
    assert.equal(store.getSession('legacy-token'), null)
    store.createAccount('migrated@example.com', 'scrypt-placeholder')
    const session = store.createSession('migrated@example.com', 'device-1', 'Migrated Mac')
    assert.equal(store.getSession(session.token)?.email, 'migrated@example.com')
    assert.equal(store.trial('migrated@example.com').remaining, 3)
  } finally {
    store.close()
    rmSync(dataDir, { recursive: true, force: true })
  }
})
