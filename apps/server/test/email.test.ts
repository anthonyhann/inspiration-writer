import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { startServer } from '../src/index.ts'
import { registerAccount, requestRegisterCode, requestResetCode } from './auth-helper.ts'
import { EmailService } from '../src/email.ts'
import { Store } from '../src/store.ts'

test('邮箱验证码：发送、错误、过期、重发限流与注册', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'iw-email-'))
  const server = await startServer({ dataDir, port: 0 })
  const base = `http://127.0.0.1:${server.port}`
  try {
    const status = await fetch(`${base}/api/auth/email/status`).then(response => response.json()) as {
      email: { provider: string; delivery: string; configured: boolean }
    }
    assert.equal(status.email.provider, 'console')
    assert.equal(status.email.delivery, 'console')
    assert.equal(status.email.configured, true)

    const noCode = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'verify@example.com', password: 'verify-password' }),
    })
    assert.equal(noCode.status, 400)
    assert.equal((await noCode.json() as { error: string }).error, 'EMAIL_CODE_REQUIRED')

    const sent = await requestRegisterCode(base, 'Verify@Example.com')
    assert.match(sent.devCode ?? '', /^\d{6}$/)
    assert.equal(sent.delivery, 'console')

    const wrongCode = String((Number(sent.devCode) + 1) % 1_000_000).padStart(6, '0')
    const wrong = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: 'verify@example.com',
        password: 'verify-password',
        challengeId: sent.challengeId,
        code: wrongCode,
      }),
    })
    assert.equal(wrong.status, 400)
    assert.equal((await wrong.json() as { error: string }).error, 'EMAIL_CODE_INVALID')

    const register = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: 'verify@example.com',
        password: 'verify-password',
        challengeId: sent.challengeId,
        code: sent.devCode,
        deviceId: 'email-test',
        deviceName: 'Email Test',
      }),
    })
    assert.equal(register.status, 200)
    assert.ok(register.headers.get('set-cookie')?.startsWith('iw_session='))
    const account = server.store.account('verify@example.com')
    assert.ok(account?.emailVerifiedAt)
    assert.equal(account?.verificationProvider, 'console')

    const replay = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: 'verify@example.com',
        password: 'verify-password',
        challengeId: sent.challengeId,
        code: sent.devCode,
      }),
    })
    assert.equal(replay.status, 409)

    const taken = await fetch(`${base}/api/auth/email/send`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'verify@example.com', purpose: 'register' }),
    })
    assert.equal(taken.status, 409)

    await requestRegisterCode(base, 'rate@example.com')
    const limited = await fetch(`${base}/api/auth/email/send`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'rate@example.com', purpose: 'register' }),
    })
    assert.equal(limited.status, 429)
    const limitedBody = await limited.json() as { error: string; retryAfter?: number }
    assert.equal(limitedBody.error, 'EMAIL_RATE_LIMIT')
    assert.ok((limitedBody.retryAfter ?? 0) > 0)

    const expired = await requestRegisterCode(base, 'expired@example.com')
    const db = new DatabaseSync(join(dataDir, 'app.sqlite'))
    db.prepare('UPDATE email_challenges SET expires_at = ? WHERE id = ?').run(
      new Date(Date.now() - 1000).toISOString(),
      expired.challengeId,
    )
    db.close()
    const expiredRegister = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: 'expired@example.com',
        password: 'expired-password',
        challengeId: expired.challengeId,
        code: expired.devCode,
      }),
    })
    assert.equal(expiredRegister.status, 400)
    assert.equal((await expiredRegister.json() as { error: string }).error, 'EMAIL_CODE_EXPIRED')

    const locked = await requestRegisterCode(base, 'locked@example.com')
    const lockedWrongCode = String((Number(locked.devCode) + 1) % 1_000_000).padStart(6, '0')
    for (let attempt = 0; attempt < 5; attempt++) {
      const response = await fetch(`${base}/api/auth/register`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email: 'locked@example.com',
          password: 'locked-password',
          challengeId: locked.challengeId,
          code: lockedWrongCode,
        }),
      })
      if (attempt < 4) assert.equal(response.status, 400)
      else {
        assert.equal(response.status, 429)
        assert.equal((await response.json() as { error: string }).error, 'EMAIL_CODE_LOCKED')
      }
    }
  } finally {
    server.close()
    rmSync(dataDir, { recursive: true, force: true })
  }
})

test('打包版默认禁用 console 邮件 Provider', () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'iw-email-prod-'))
  const store = new Store(dataDir)
  try {
    const disabled = new EmailService(store, { NODE_ENV: 'production' })
    assert.equal(disabled.info.configured, false)
    assert.equal(disabled.info.provider, 'unconfigured')

    const optIn = new EmailService(store, {
      NODE_ENV: 'production',
      IW_EMAIL_PROVIDER: 'console',
      IW_ALLOW_CONSOLE_EMAIL: '1',
    })
    assert.equal(optIn.info.configured, true)
    assert.equal(optIn.info.delivery, 'console')
  } finally {
    store.close()
    rmSync(dataDir, { recursive: true, force: true })
  }
})

test('邮箱验证码：找回密码并注销其他会话', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'iw-email-reset-'))
  const server = await startServer({ dataDir, port: 0 })
  const base = `http://127.0.0.1:${server.port}`
  try {
    const register = await registerAccount(base, {
      email: 'reset@example.com',
      password: 'old-password',
      deviceId: 'old-device',
      deviceName: 'Old Mac',
    })
    assert.equal(register.status, 200)
    const oldCookie = register.headers.get('set-cookie')?.split(';')[0]
    assert.ok(oldCookie)

    const missing = await fetch(`${base}/api/auth/email/send`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'missing@example.com', purpose: 'reset_password' }),
    })
    assert.equal(missing.status, 404)
    assert.equal((await missing.json() as { error: string }).error, 'EMAIL_NOT_FOUND')

    const resetCode = await requestResetCode(base, 'reset@example.com', 'new-device')
    const wrongCode = String((Number(resetCode.devCode) + 1) % 1_000_000).padStart(6, '0')
    const wrong = await fetch(`${base}/api/auth/password/reset`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: 'reset@example.com',
        newPassword: 'new-password',
        challengeId: resetCode.challengeId,
        code: wrongCode,
      }),
    })
    assert.equal(wrong.status, 400)

    const reset = await fetch(`${base}/api/auth/password/reset`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: 'reset@example.com',
        newPassword: 'new-password',
        challengeId: resetCode.challengeId,
        code: resetCode.devCode,
        deviceId: 'new-device',
        deviceName: 'New Mac',
      }),
    })
    assert.equal(reset.status, 200)
    const resetBody = await reset.json() as { user: { email: string }; reset: boolean }
    assert.equal(resetBody.user.email, 'reset@example.com')
    assert.equal(resetBody.reset, true)
    const newCookie = reset.headers.get('set-cookie')?.split(';')[0]
    assert.ok(newCookie)

    const oldSession = await fetch(`${base}/api/auth/me`, { headers: { cookie: oldCookie! } })
    assert.equal(oldSession.status, 401)
    const newSession = await fetch(`${base}/api/auth/me`, { headers: { cookie: newCookie! } })
    assert.equal(newSession.status, 200)

    const oldPassword = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'reset@example.com', password: 'old-password' }),
    })
    assert.equal(oldPassword.status, 401)
    const newPassword = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'reset@example.com', password: 'new-password' }),
    })
    assert.equal(newPassword.status, 200)

    const replay = await fetch(`${base}/api/auth/password/reset`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: 'reset@example.com',
        newPassword: 'another-password',
        challengeId: resetCode.challengeId,
        code: resetCode.devCode,
      }),
    })
    assert.equal(replay.status, 400)
    assert.equal((await replay.json() as { error: string }).error, 'EMAIL_CODE_INVALID')
  } finally {
    server.close()
    rmSync(dataDir, { recursive: true, force: true })
  }
})
