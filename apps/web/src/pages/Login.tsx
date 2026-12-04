import { useEffect, useState } from 'react'
import type { User } from '@iw/shared'
import { api, ApiError } from '../api.ts'
import { Icon } from '../components/Icon.tsx'

type Mode = 'login' | 'register' | 'reset'

function deviceId(): string {
  let id = localStorage.getItem('iw.deviceId')
  if (!id) {
    id = crypto.randomUUID()
    localStorage.setItem('iw.deviceId', id)
  }
  return id
}

function deviceName(): string {
  const ua = navigator.userAgent
  if (ua.includes('Mac')) return 'Mac · 本机'
  if (ua.includes('Windows')) return 'Windows · 本机'
  return '本机浏览器'
}

export function Login({ onLogin }: { onLogin: (user: User) => void }) {
  const [mode, setMode] = useState<Mode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [remember, setRemember] = useState(true)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ type: 'error' | 'ok'; text: string } | null>(null)
  const [code, setCode] = useState('')
  const [challengeId, setChallengeId] = useState('')
  const [codeBusy, setCodeBusy] = useState(false)
  const [countdown, setCountdown] = useState(0)
  const [codeNotice, setCodeNotice] = useState<{ type: 'ok' | 'dev' | 'error'; text: string } | null>(null)
  const [emailStatus, setEmailStatus] = useState<{
    provider: string
    delivery: 'email' | 'console'
    configured: boolean
  } | null>(null)

  useEffect(() => {
    api.emailStatus()
      .then(result => setEmailStatus(result.email))
      .catch(() => undefined)
  }, [])

  useEffect(() => {
    if (countdown <= 0) return undefined
    const timer = window.setTimeout(() => setCountdown(value => Math.max(0, value - 1)), 1000)
    return () => window.clearTimeout(timer)
  }, [countdown])

  async function sendCode() {
    const normalizedEmail = email.trim().toLowerCase()
    if (!normalizedEmail || !normalizedEmail.includes('@')) {
      setMessage({ type: 'error', text: '请先填写邮箱地址' })
      return
    }
    setCodeBusy(true)
    setCodeNotice(null)
    setMessage(null)
    try {
      const result = await api.sendEmailCode(
        normalizedEmail,
        mode === 'reset' ? 'reset_password' : 'register',
        deviceId(),
      )
      setChallengeId(result.challengeId)
      setCountdown(result.retryAfter)
      if (result.devCode) {
        setCode(result.devCode)
        setCodeNotice({
          type: 'dev',
          text: `本地开发模式：验证码 ${result.devCode} 已填入。配置 SMTP / Resend 后会发送到邮箱。`,
        })
      } else {
        setCodeNotice({
          type: 'ok',
          text: `验证码已发送到 ${normalizedEmail}，10 分钟内有效。`,
        })
      }
    } catch (cause) {
      if (cause instanceof ApiError) {
        if (cause.retryAfter) setCountdown(cause.retryAfter)
        setCodeNotice({ type: 'error', text: cause.message })
      } else {
        setCodeNotice({ type: 'error', text: '验证码发送失败，请稍后重试' })
      }
    } finally {
      setCodeBusy(false)
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    const normalizedEmail = email.trim().toLowerCase()
    if (!normalizedEmail) {
      setMessage({ type: 'error', text: '请输入邮箱地址' })
      return
    }
    if (password.length < 8) {
      setMessage({ type: 'error', text: '密码至少 8 位' })
      return
    }
    if (mode !== 'login' && password !== confirmPassword) {
      setMessage({ type: 'error', text: '两次输入的密码不一致' })
      return
    }
    if (mode !== 'login' && (!challengeId || code.length !== 6)) {
      setMessage({ type: 'error', text: '请先获取并填写 6 位邮箱验证码' })
      return
    }
    setBusy(true)
    setMessage(null)
    try {
      const result = mode === 'login'
        ? await api.login(normalizedEmail, password, remember, deviceId(), deviceName())
        : mode === 'register'
          ? await api.register(normalizedEmail, password, remember, deviceId(), deviceName(), challengeId, code)
          : await api.resetPassword(normalizedEmail, password, challengeId, code, remember, deviceId(), deviceName())
      setMessage({
        type: 'ok',
        text: mode === 'login'
          ? '正在进入工作台…'
          : mode === 'register'
            ? '本机账号已创建，正在进入工作台…'
            : '密码已重置，其他设备上的登录已退出',
      })
      onLogin(result.user)
    } catch (cause) {
      if (cause instanceof ApiError && (cause.code === 'EMAIL_CODE_EXPIRED' || cause.code === 'EMAIL_CODE_LOCKED')) {
        setChallengeId('')
        setCode('')
      }
      setMessage({
        type: 'error',
        text: cause instanceof ApiError
          ? cause.message
          : mode === 'login'
            ? '登录失败，请稍后重试'
            : mode === 'register'
              ? '创建账号失败，请稍后重试'
              : '重置密码失败，请稍后重试',
      })
    } finally {
      setBusy(false)
    }
  }

  function switchMode(next: Mode) {
    setMode(next)
    setPassword('')
    setConfirmPassword('')
    setCode('')
    setChallengeId('')
    setCodeNotice(null)
    setCountdown(0)
    setMessage(null)
  }

  return (
    <div className="lg-body">
      <div className="lg">
        <header className="lg-top">
          <div className="lg-brand">
            <span className="lg-word">灵感写手</span>
            <span className="lg-ver mono">桌面版 · v0.1.3</span>
          </div>
          <div className="lg-local">
            <Icon name="lock" size={12} />
            账号与数据只在这台电脑
          </div>
        </header>

        <main className="lg-main">
          <section className="lg-copy">
            <div className="eyebrow">本机工作台</div>
            <h1>先记下来，<br />剩下的慢慢来。</h1>
            <p className="lg-lede">灵感、成稿、排期和复盘都留在这台电脑。没有云端同步，也不会在你不知情时上传。</p>
            <ul className="lg-points">
              <li><span className="mono">01</span><div><b>本机数据库</b><small>一个 SQLite 文件，自己备份、自己带走。</small></div></li>
              <li><span className="mono">02</span><div><b>邮箱 + 密码</b><small>账号只在本机校验，密码经 scrypt 哈希保存。</small></div></li>
              <li><span className="mono">03</span><div><b>离线也能写</b><small>断网照样记录、排期和导出；只有调模型时需要接口。</small></div></li>
            </ul>
          </section>

          <section className="lg-card" aria-label="账号">
            {mode === 'reset' ? (
              <button type="button" className="lg-link lg-back" onClick={() => switchMode('login')}>
                ← 返回登录
              </button>
            ) : (
              <div className="lg-tabs" role="tablist" aria-label="登录或注册">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'login'}
                  onClick={() => switchMode('login')}
                >
                  登录
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'register'}
                  onClick={() => switchMode('register')}
                >
                  注册
                </button>
              </div>
            )}

            {message ? <div className={`lg-msg${message.type === 'ok' ? ' is-ok' : ''}`}>{message.text}</div> : null}

            <form onSubmit={submit}>
              <h2>
                {mode === 'login' ? '进入工作台' : mode === 'register' ? '创建本机账号' : '重置本机密码'}
              </h2>
              <p className="lg-sub">
                {mode === 'login'
                  ? '用这台电脑上创建的邮箱和密码登录。'
                  : mode === 'register'
                    ? '输入邮箱获取 6 位验证码；账号与密码仍只保存在本机。'
                    : '向注册邮箱发送验证码；重置后其他设备上的登录会退出。'}
              </p>

              <div className="field">
                <label htmlFor="li-email">电子邮箱</label>
                <div className="lg-input-wrap">
                  <Icon name="mail" size={14} />
                  <input
                    id="li-email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    spellCheck={false}
                    value={email}
                    onChange={event => setEmail(event.target.value)}
                    placeholder="hello@example.com"
                    required
                  />
                </div>
              </div>

              {mode !== 'login' ? (
                <div className="field">
                  <label htmlFor="li-code">邮箱验证码</label>
                  <div className="lg-input-wrap">
                    <Icon name="mail" size={14} />
                    <input
                      id="li-code"
                      className="lg-code-input"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      pattern="[0-9]{6}"
                      maxLength={6}
                      value={code}
                      onChange={event => setCode(event.target.value.replace(/\D+/g, '').slice(0, 6))}
                      placeholder="6 位数字"
                      required
                    />
                    <button
                      className="lg-code-btn"
                      type="button"
                      onClick={() => void sendCode()}
                      disabled={codeBusy || countdown > 0 || !email.trim()}
                    >
                      {codeBusy ? '发送中…' : countdown > 0 ? `${countdown}s 后重发` : '发送验证码'}
                    </button>
                  </div>
                  {codeNotice ? (
                    <span className={`lg-code-note is-${codeNotice.type}`}>{codeNotice.text}</span>
                  ) : (
                    <span className="lg-hint">
                      {emailStatus?.delivery === 'console'
                        ? '本地开发模式：验证码会填入输入框；配置 SMTP / Resend 后发送到邮箱。'
                        : '验证码 10 分钟内有效；同一邮箱 60 秒后可重发。'}
                    </span>
                  )}
                </div>
              ) : null}

              <div className="field">
                <label htmlFor="li-password">{mode === 'reset' ? '新密码' : '密码'}</label>
                <div className="lg-input-wrap">
                  <Icon name="lock" size={14} />
                  <input
                    id="li-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={event => setPassword(event.target.value)}
                    placeholder={mode === 'login' ? '输入本机密码' : '至少 8 位'}
                    minLength={8}
                    maxLength={128}
                    required
                  />
                  <button
                    className="lg-eye"
                    type="button"
                    onClick={() => setShowPassword(value => !value)}
                    aria-label={showPassword ? '隐藏密码' : '显示密码'}
                    aria-pressed={showPassword}
                  >
                    <Icon name={showPassword ? 'eye-off' : 'eye'} size={14} />
                  </button>
                </div>
                {mode !== 'login' ? <span className="lg-hint">至少 8 位；密码只以哈希形式保存在本机。</span> : null}
              </div>

              {mode !== 'login' ? (
                <div className="field">
                  <label htmlFor="li-confirm">确认密码</label>
                  <div className="lg-input-wrap">
                    <Icon name="lock" size={14} />
                    <input
                      id="li-confirm"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={event => setConfirmPassword(event.target.value)}
                      placeholder="再输入一次"
                      minLength={8}
                      maxLength={128}
                      required
                    />
                  </div>
                </div>
              ) : null}

              <div className="lg-row">
                <label className="switch"><input type="checkbox" checked={remember} onChange={event => setRemember(event.target.checked)} /><span /></label>
                <span>保持登录 30 天</span>
                {mode === 'login' ? (
                  <button type="button" className="lg-link right" onClick={() => switchMode('reset')}>
                    忘记密码？
                  </button>
                ) : null}
              </div>

              <button className="btn btn-primary lg-submit" type="submit" disabled={busy}>
                {busy
                  ? mode === 'login' ? '正在进入…' : mode === 'register' ? '正在创建…' : '正在重置…'
                  : mode === 'login' ? '登录工作台' : mode === 'register' ? '创建账号并进入' : '重置密码并登录'}
              </button>
              <p className="lg-alt">
                {mode === 'login' ? '第一次使用？' : mode === 'register' ? '已经有账号？' : '想起密码了？'}
                <button type="button" className="lg-link" onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}>
                  {mode === 'login' ? '创建本机账号' : '直接登录'}
                </button>
              </p>
            </form>

            <p className="lg-store">账号数据库 <span className="mono">~/Library/Application Support/灵感写手/data/app.sqlite</span></p>
          </section>
        </main>

        <footer className="lg-foot">
          <span>本地优先 · 账号与数据只存本机</span>
          <span className="mono">NO CLOUD SYNC · OFFLINE FIRST</span>
        </footer>
      </div>
    </div>
  )
}
