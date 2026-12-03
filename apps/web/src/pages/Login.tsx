import { useState } from 'react'
import type { User } from '@iw/shared'
import { api, ApiError } from '../api.ts'
import { Icon } from '../components/Icon.tsx'

type Mode = 'login' | 'register'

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
  const [helpOpen, setHelpOpen] = useState(false)
  const [message, setMessage] = useState<{ type: 'error' | 'ok'; text: string } | null>(null)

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
    if (mode === 'register' && password !== confirmPassword) {
      setMessage({ type: 'error', text: '两次输入的密码不一致' })
      return
    }
    setBusy(true)
    setMessage(null)
    try {
      const result = mode === 'login'
        ? await api.login(normalizedEmail, password, remember, deviceId(), deviceName())
        : await api.register(normalizedEmail, password, remember, deviceId(), deviceName())
      setMessage({ type: 'ok', text: mode === 'login' ? '正在进入工作台…' : '本机账号已创建，正在进入工作台…' })
      onLogin(result.user)
    } catch (cause) {
      setMessage({
        type: 'error',
        text: cause instanceof ApiError ? cause.message : mode === 'login' ? '登录失败，请稍后重试' : '创建账号失败，请稍后重试',
      })
    } finally {
      setBusy(false)
    }
  }

  function switchMode(next: Mode) {
    setMode(next)
    setPassword('')
    setConfirmPassword('')
    setMessage(null)
    setHelpOpen(false)
  }

  return (
    <div className="lg-body">
      <div className="lg">
        <header className="lg-top">
          <div className="lg-brand">
            <span className="lg-word">灵感写手</span>
            <span className="lg-ver mono">桌面版 · v0.1.0</span>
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

            {message ? <div className={`lg-msg${message.type === 'ok' ? ' is-ok' : ''}`}>{message.text}</div> : null}

            <form onSubmit={submit}>
              <h2>{mode === 'login' ? '进入工作台' : '创建本机账号'}</h2>
              <p className="lg-sub">
                {mode === 'login'
                  ? '用这台电脑上创建的邮箱和密码登录。'
                  : '邮箱只作本机账号标识，不发送验证邮件，也不需要验证码。'}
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

              <div className="field">
                <label htmlFor="li-password">密码</label>
                <div className="lg-input-wrap">
                  <Icon name="lock" size={14} />
                  <input
                    id="li-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={event => setPassword(event.target.value)}
                    placeholder={mode === 'register' ? '至少 8 位' : '输入本机密码'}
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
                {mode === 'register' ? <span className="lg-hint">至少 8 位；密码只以哈希形式保存在本机。</span> : null}
              </div>

              {mode === 'register' ? (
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
                  <button type="button" className="lg-link right" onClick={() => setHelpOpen(value => !value)}>
                    忘记密码？
                  </button>
                ) : null}
              </div>
              {helpOpen && mode === 'login' ? (
                <div className="lg-form-note">
                  本机账号没有邮件找回。请在仍登录的设备中打开「设置 → 账号 → 修改密码」；若所有设备都已退出，请备份数据后重建本机账号。
                </div>
              ) : null}

              <button className="btn btn-primary lg-submit" type="submit" disabled={busy}>
                {busy
                  ? mode === 'login' ? '正在进入…' : '正在创建…'
                  : mode === 'login' ? '登录工作台' : '创建账号并进入'}
              </button>
              <p className="lg-alt">
                {mode === 'login' ? '第一次使用？' : '已经有账号？'}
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
