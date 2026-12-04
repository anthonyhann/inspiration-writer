import { randomBytes, randomInt, scryptSync, timingSafeEqual } from 'node:crypto'
import type { Store } from './store.ts'

type NodemailerModule = typeof import('nodemailer')

export type EmailDelivery = 'email' | 'console'
export type EmailPurpose = 'register' | 'reset_password'

export interface EmailServiceInfo {
  provider: string
  delivery: EmailDelivery
  configured: boolean
  error?: string
}

interface EmailProvider {
  name: string
  delivery: EmailDelivery
  sendVerification(input: {
    to: string
    code: string
    expiresMinutes: number
    purpose: EmailPurpose
    challengeId: string
  }): Promise<{ messageId?: string }>
}

export class EmailError extends Error {
  readonly code: string
  readonly status: number
  readonly retryAfter?: number

  constructor(code: string, message: string, status = 400, retryAfter?: number) {
    super(message)
    this.name = 'EmailError'
    this.code = code
    this.status = status
    this.retryAfter = retryAfter
  }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const EXPIRES_MINUTES = 10
const MAX_ATTEMPTS = 5
const RESEND_SECONDS = 60
const HOURLY_LIMIT = 5
const DAILY_LIMIT = 20
const GLOBAL_DAILY_LIMIT = 500

export function normalizeEmail(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase().slice(0, 254) : ''
}

export function validEmail(email: string): boolean {
  return EMAIL_RE.test(email)
}

function hashCode(code: string, salt: string): string {
  return scryptSync(code, salt, 32, { N: 16_384, r: 8, p: 1, maxmem: 32 * 1024 * 1024 }).toString('hex')
}

function verifyHash(code: string, salt: string, encoded: string): boolean {
  try {
    const expected = Buffer.from(encoded, 'hex')
    const actual = Buffer.from(hashCode(code, salt), 'hex')
    return expected.length === actual.length && timingSafeEqual(expected, actual)
  } catch {
    return false
  }
}

function messageBody(code: string): { subject: string; text: string; html: string } {
  return {
    subject: `灵感写手验证码：${code}`,
    text: [
      `你的灵感写手验证码是：${code}`,
      '',
      `${EXPIRES_MINUTES} 分钟内有效。请勿转发给他人。`,
      '如果不是你本人操作，请忽略这封邮件。',
    ].join('\n'),
    html: [
      '<div style="font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',sans-serif;max-width:480px;margin:0 auto;padding:28px;color:#17191d">',
      '<h2 style="margin:0 0 10px">灵感写手</h2>',
      '<p style="color:#5d626b;line-height:1.7">你的邮箱验证码：</p>',
      `<p style="font-size:34px;letter-spacing:8px;font-weight:700;margin:16px 0;color:#111">${code}</p>`,
      `<p style="color:#5d626b;line-height:1.7">${EXPIRES_MINUTES} 分钟内有效。请勿转发给他人。</p>`,
      '<p style="color:#8a8f98;font-size:13px;line-height:1.7">如果不是你本人操作，请忽略这封邮件。</p>',
      '</div>',
    ].join(''),
  }
}

function consoleProvider(): EmailProvider {
  return {
    name: 'console',
    delivery: 'console',
    async sendVerification({ to, code, expiresMinutes, purpose }) {
      console.info(`[iw:email] ${purpose} code for ${to}: ${code} (expires in ${expiresMinutes} minutes)`)
      return { messageId: `console_${Date.now()}` }
    },
  }
}

function smtpProvider(env: NodeJS.ProcessEnv): EmailProvider {
  const host = env.IW_SMTP_HOST?.trim()
  const from = env.IW_EMAIL_FROM?.trim()
  const port = Number(env.IW_SMTP_PORT || 465)
  const user = env.IW_SMTP_USER?.trim()
  const pass = env.IW_SMTP_PASS
  if (!host || !from || !Number.isFinite(port)) {
    throw new Error('SMTP 配置不完整：需要 IW_SMTP_HOST、IW_SMTP_PORT、IW_EMAIL_FROM')
  }
  const secure = env.IW_SMTP_SECURE ? env.IW_SMTP_SECURE === 'true' : port === 465
  let transportPromise: Promise<import('nodemailer').Transporter> | undefined
  const getTransport = () => {
    transportPromise ??= import('nodemailer').then(module => {
      const nodemailer = ((module as unknown as { default?: NodemailerModule }).default ?? module) as NodemailerModule
      return nodemailer.createTransport({
        host,
        port,
        secure,
        ...(user ? { auth: { user, pass: pass ?? '' } } : {}),
      })
    })
    return transportPromise
  }
  return {
    name: 'smtp',
    delivery: 'email',
    async sendVerification({ to, code }) {
      const body = messageBody(code)
      const transport = await getTransport()
      const result = await transport.sendMail({
        from,
        to,
        subject: body.subject,
        text: body.text,
        html: body.html,
      })
      return { messageId: result.messageId }
    },
  }
}

function resendProvider(env: NodeJS.ProcessEnv): EmailProvider {
  const apiKey = env.RESEND_API_KEY?.trim()
  const from = env.IW_EMAIL_FROM?.trim()
  if (!apiKey || !from) throw new Error('Resend 配置不完整：需要 RESEND_API_KEY、IW_EMAIL_FROM')
  return {
    name: 'resend',
    delivery: 'email',
    async sendVerification({ to, code }) {
      const body = messageBody(code)
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${apiKey}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [to],
          subject: body.subject,
          text: body.text,
          html: body.html,
        }),
        signal: AbortSignal.timeout(15_000),
      })
      const payload = await response.json().catch(() => ({})) as { id?: string; message?: string }
      if (!response.ok || !payload.id) {
        throw new Error(`Resend HTTP ${response.status}: ${payload.message ?? 'send failed'}`)
      }
      return { messageId: payload.id }
    },
  }
}

function disabledProvider(message: string): EmailProvider {
  return {
    name: 'unconfigured',
    delivery: 'email',
    async sendVerification() {
      throw new EmailError('EMAIL_NOT_CONFIGURED', message, 503)
    },
  }
}

function createProvider(env: NodeJS.ProcessEnv): { provider: EmailProvider; configured: boolean; error?: string } {
  const requested = env.IW_EMAIL_PROVIDER?.trim().toLowerCase()
  const kind = requested || (env.NODE_ENV === 'production' ? '' : 'console')
  if (!kind) {
    return {
      provider: disabledProvider('邮件服务未配置。请设置 IW_EMAIL_PROVIDER=smtp 或 resend。'),
      configured: false,
      error: '邮件服务未配置',
    }
  }
  if (kind === 'console') {
    if (env.NODE_ENV === 'production' && env.IW_ALLOW_CONSOLE_EMAIL !== '1') {
      return {
        provider: disabledProvider('生产环境不能使用 console 邮件 Provider；仅本地测试可显式设置 IW_ALLOW_CONSOLE_EMAIL=1'),
        configured: false,
        error: '生产环境不能使用 console 邮件 Provider',
      }
    }
    return { provider: consoleProvider(), configured: true }
  }
  try {
    if (kind === 'smtp') return { provider: smtpProvider(env), configured: true }
    if (kind === 'resend') return { provider: resendProvider(env), configured: true }
  } catch (error) {
    const message = error instanceof Error ? error.message : '邮件服务配置无效'
    return { provider: disabledProvider(message), configured: false, error: message }
  }
  return {
    provider: disabledProvider(`不支持的 IW_EMAIL_PROVIDER：${kind}`),
    configured: false,
    error: `不支持的 IW_EMAIL_PROVIDER：${kind}`,
  }
}

export class EmailService {
  private readonly store: Store
  private readonly env: NodeJS.ProcessEnv
  private readonly provider: EmailProvider
  readonly info: EmailServiceInfo

  constructor(store: Store, env: NodeJS.ProcessEnv = process.env) {
    this.store = store
    this.env = env
    const result = createProvider(env)
    this.provider = result.provider
    this.info = {
      provider: result.provider.name,
      delivery: result.provider.delivery,
      configured: result.configured,
      ...(result.error ? { error: result.error } : {}),
    }
  }

  async sendCode(input: {
    email: string
    purpose: EmailPurpose
    deviceId?: string
  }): Promise<{
    challengeId: string
    expiresIn: number
    retryAfter: number
    provider: string
    delivery: EmailDelivery
    devCode?: string
  }> {
    const email = normalizeEmail(input.email)
    if (!validEmail(email)) throw new EmailError('INVALID_EMAIL', '请输入有效的邮箱地址', 400)
    const account = this.store.account(email)
    if (input.purpose === 'register' && account) {
      throw new EmailError('EMAIL_TAKEN', '这个邮箱已经有本机账号，请直接登录', 409)
    }
    if (input.purpose === 'reset_password' && !account) {
      throw new EmailError('EMAIL_NOT_FOUND', '这台电脑上没有这个本机账号', 404)
    }

    const stats = this.store.emailChallengeStats(email, input.purpose)
    if (stats.lastSentAt) {
      const elapsed = Date.now() - Date.parse(stats.lastSentAt)
      if (elapsed < RESEND_SECONDS * 1000) {
        const retryAfter = Math.max(1, Math.ceil((RESEND_SECONDS * 1000 - elapsed) / 1000))
        throw new EmailError('EMAIL_RATE_LIMIT', `验证码刚发送，请 ${retryAfter} 秒后再试`, 429, retryAfter)
      }
    }
    if (stats.hourCount >= HOURLY_LIMIT) {
      throw new EmailError('EMAIL_RATE_LIMIT', '验证码发送太频繁，请 1 小时后再试', 429, 3600)
    }
    if (stats.dayCount >= DAILY_LIMIT) {
      throw new EmailError('EMAIL_RATE_LIMIT', '今天的验证码次数已用完，请明天再试', 429, 86_400)
    }
    if (stats.globalDayCount >= GLOBAL_DAILY_LIMIT) {
      throw new EmailError('EMAIL_DAILY_BUDGET', '今天的验证码额度已用完，请稍后再试', 503, 86_400)
    }

    const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
    const salt = randomBytes(16).toString('hex')
    this.store.invalidateEmailChallenges(email, input.purpose)
    const challenge = this.store.createEmailChallenge({
      email,
      purpose: input.purpose,
      codeHash: hashCode(code, salt),
      codeSalt: salt,
      expiresAt: new Date(Date.now() + EXPIRES_MINUTES * 60 * 1000).toISOString(),
      ...(input.deviceId ? { deviceId: input.deviceId.slice(0, 120) } : {}),
    })

    try {
      await this.provider.sendVerification({
        to: email,
        code,
        expiresMinutes: EXPIRES_MINUTES,
        purpose: input.purpose,
        challengeId: challenge.id,
      })
    } catch (error) {
      this.store.consumeEmailChallenge(challenge.id)
      if (error instanceof EmailError) throw error
      console.error('[iw:email] send failed', error)
      throw new EmailError('EMAIL_SEND_FAILED', '验证码邮件发送失败，请稍后重试', 502)
    }

    return {
      challengeId: challenge.id,
      expiresIn: EXPIRES_MINUTES * 60,
      retryAfter: RESEND_SECONDS,
      provider: this.provider.name,
      delivery: this.provider.delivery,
      ...(this.provider.name === 'console' && (this.env.NODE_ENV !== 'production' || this.env.IW_ALLOW_CONSOLE_EMAIL === '1')
        ? { devCode: code }
        : {}),
    }
  }

  verifyCode(input: {
    challengeId: string
    email: string
    code: string
    purpose: EmailPurpose
  }): { verifiedAt: string; provider: string } {
    const email = normalizeEmail(input.email)
    const code = String(input.code).replace(/\s+/g, '')
    if (!/^\d{6}$/.test(code)) throw new EmailError('EMAIL_CODE_INVALID', '请输入 6 位验证码', 400)
    const challenge = this.store.emailChallenge(input.challengeId)
    if (!challenge || challenge.email !== email || challenge.purpose !== input.purpose || challenge.consumedAt) {
      throw new EmailError('EMAIL_CODE_INVALID', '验证码无效或已过期', 400)
    }
    if (Date.parse(challenge.expiresAt) <= Date.now()) {
      throw new EmailError('EMAIL_CODE_EXPIRED', '验证码已过期，请重新获取', 400)
    }
    if (challenge.attempts >= MAX_ATTEMPTS) {
      throw new EmailError('EMAIL_CODE_LOCKED', '验证码错误次数过多，请重新获取', 429)
    }
    if (!verifyHash(code, challenge.codeSalt, challenge.codeHash)) {
      const attempts = this.store.incrementEmailChallengeAttempts(challenge.id)
      if (attempts >= MAX_ATTEMPTS) {
        throw new EmailError('EMAIL_CODE_LOCKED', '验证码错误次数过多，请重新获取', 429)
      }
      throw new EmailError('EMAIL_CODE_INVALID', '验证码无效或已过期', 400)
    }
    this.store.consumeEmailChallenge(challenge.id)
    return { verifiedAt: new Date().toISOString(), provider: this.provider.name }
  }
}
