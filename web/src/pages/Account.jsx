import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Cloud, LogOut, Mail, RefreshCw } from 'lucide-react'
import { emailAccount } from '../cloudAccountClient'
import Drawer from '../components/Drawer'
import AccountProfile from '../components/AccountProfile'

function readableError(error) {
  const message = String(error?.message || '')
  if (/network|fetch|cors|failed to fetch/i.test(message)) return '暂时无法连接登录服务，请检查网络后重试。'
  if (/limit|frequen|too many|频繁/i.test(message)) return '操作太频繁，请稍后再试。'
  return message || '操作未完成，请稍后重试。'
}

export default function Account() {
  const navigate = useNavigate()
  const [user, setUser] = useState(null)
  const [checking, setChecking] = useState(true)
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [phase, setPhase] = useState('email')
  const [loginMode, setLoginMode] = useState('code')
  const [loginPassword, setLoginPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [remaining, setRemaining] = useState(0)
  const [passwordOpen, setPasswordOpen] = useState(false)
  const [passwordCodeSent, setPasswordCodeSent] = useState(false)
  const [passwordRemaining, setPasswordRemaining] = useState(0)
  const [passwordCode, setPasswordCode] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [oldPassword, setOldPassword] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let live = true
    emailAccount.refreshProfile().catch(() => emailAccount.currentUser())
      .then((value) => { if (live) setUser(value) })
      .catch(() => { if (live) setUser(null) })
      .finally(() => { if (live) setChecking(false) })
    return () => { live = false }
  }, [])

  useEffect(() => {
    if (remaining <= 0) return undefined
    const timer = window.setTimeout(() => setRemaining((value) => value - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [remaining])

  useEffect(() => {
    if (passwordRemaining <= 0) return undefined
    const timer = window.setTimeout(() => setPasswordRemaining((value) => value - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [passwordRemaining])

  async function sendCode(event) {
    event.preventDefault()
    if (busy || remaining > 0) return
    setBusy(true)
    setError('')
    try {
      await emailAccount.sendCode(email)
      setEmail(emailAccount.pendingEmail())
      setCode('')
      setPhase('code')
      setRemaining(60)
    } catch (err) {
      setError(readableError(err))
    } finally {
      setBusy(false)
    }
  }

  async function complete(event) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const signedIn = await emailAccount.complete(code)
      if (!signedIn?.uid) throw new Error('登录状态尚未就绪，请重新打开此页面。')
      setUser(signedIn)
      setCode('')
      setPhase('email')
    } catch (err) {
      setError(readableError(err))
    } finally {
      setBusy(false)
    }
  }

  async function passwordLogin(event) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const signedIn = await emailAccount.passwordLogin(email, loginPassword)
      setUser(signedIn)
      setLoginPassword('')
    } catch (err) {
      setError(readableError(err))
    } finally {
      setBusy(false)
    }
  }

  async function sendPasswordCode() {
    if (busy || passwordRemaining > 0) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await emailAccount.sendPasswordCode()
      setPasswordCodeSent(true)
      setPasswordRemaining(60)
    } catch (err) {
      setError(readableError(err))
    } finally {
      setBusy(false)
    }
  }

  async function savePassword(event) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const updated = await emailAccount.setPassword(newPassword, confirmPassword, passwordCode, oldPassword)
      setUser(updated)
      setPasswordOpen(false)
      setPasswordCodeSent(false)
      setPasswordCode('')
      setNewPassword('')
      setConfirmPassword('')
      setOldPassword('')
      setNotice('密码已设置。下次可以使用邮箱和密码登录。')
    } catch (err) {
      setError(readableError(err))
    } finally {
      setBusy(false)
    }
  }

  async function signOut() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await emailAccount.signOut()
      setUser(null)
      setEmail('')
      setCode('')
      setPhase('email')
      setRemaining(0)
      setPasswordOpen(false)
      setPasswordCodeSent(false)
      setPasswordCode('')
      setNewPassword('')
      setConfirmPassword('')
      setOldPassword('')
      setNotice('')
    } catch (err) {
      setError(readableError(err))
    } finally {
      setBusy(false)
    }
  }

  const fieldStyle = {
    backgroundColor: 'var(--surface)',
    border: '1px solid var(--border)',
    color: 'var(--text-primary)',
  }

  return (
    <div className="page page-transition max-w-xl mx-auto">
      <div className="flex items-center gap-3 mb-8">
        <button type="button" onClick={() => navigate('/settings')} className="ios-icon-button" aria-label="返回设置"><ArrowLeft size={20} /></button>
        <h1 className="text-xl font-bold" style={{ color: 'var(--text-primary)' }}>账号</h1>
      </div>

      <div className="rounded-2xl p-6 sm:p-8" style={{ backgroundColor: 'var(--surface-secondary)', border: '1px solid var(--border)' }}>
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ backgroundColor: 'var(--accent-subtle)', color: 'var(--accent)' }}><Cloud size={20} /></div>
          <div>
            <h2 className="font-semibold" style={{ color: 'var(--text-primary)' }}>WordMaster 账号</h2>
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>{user ? '个人资料与登录安全' : '邮箱验证码或密码登录'}</p>
          </div>
        </div>

        {checking ? (
          <div className="flex items-center gap-2 text-sm" style={{ color: 'var(--text-secondary)' }}><RefreshCw size={16} className="animate-spin" />正在检查登录状态…</div>
        ) : user ? (
          <div>
            <AccountProfile key={user.uid} user={user} onSave={setUser} />
            <Drawer title={user.has_password ? '修改密码' : '设置密码'} open={passwordOpen}
              onToggle={() => { setPasswordOpen(value => !value); setError(''); setNotice('') }}>
              <div className="p-2 space-y-4">
                <div>
                  <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>先向绑定邮箱发送验证码，验证后设置密码。</p>
                </div>
                <button type="button" onClick={sendPasswordCode} disabled={busy || passwordRemaining > 0} className="rounded-xl px-4 py-2 text-sm font-medium disabled:opacity-50" style={{ color: 'var(--accent)', border: '1px solid var(--border)' }}>{passwordRemaining > 0 ? `${passwordRemaining} 秒后重发` : passwordCodeSent ? '重新发送验证码' : '发送邮箱验证码'}</button>
                {passwordCodeSent && (
                  <form onSubmit={savePassword} className="space-y-4">
                    <label htmlFor="password-code" className="block text-sm font-medium" style={{ color: 'var(--text-primary)' }}>邮箱验证码</label>
                    <input id="password-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required pattern="[0-9]{6}" value={passwordCode} onChange={(event) => setPasswordCode(event.target.value.replace(/\D/g, '').slice(0, 6))} className="w-full rounded-xl px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-[var(--accent)]" style={fieldStyle} />
                    {user.has_password && <><label htmlFor="old-password" className="block text-sm font-medium" style={{ color: 'var(--text-primary)' }}>当前密码</label><input id="old-password" type="password" autoComplete="current-password" required value={oldPassword} onChange={(event) => setOldPassword(event.target.value)} className="w-full rounded-xl px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-[var(--accent)]" style={fieldStyle} /></>}
                    <label htmlFor="new-password" className="block text-sm font-medium" style={{ color: 'var(--text-primary)' }}>新密码</label>
                    <input id="new-password" type="password" autoComplete="new-password" required minLength={8} maxLength={64} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} className="w-full rounded-xl px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-[var(--accent)]" style={fieldStyle} />
                    <label htmlFor="confirm-password" className="block text-sm font-medium" style={{ color: 'var(--text-primary)' }}>确认新密码</label>
                    <input id="confirm-password" type="password" autoComplete="new-password" required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className="w-full rounded-xl px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-[var(--accent)]" style={fieldStyle} />
                    <p className="text-xs leading-5" style={{ color: 'var(--text-secondary)' }}>8–64 位，包含大写字母、小写字母、数字和符号。</p>
                    <button type="submit" disabled={busy || passwordCode.length !== 6} className="w-full rounded-xl py-3 text-sm font-semibold text-white disabled:opacity-50" style={{ backgroundColor: 'var(--accent)' }}>{busy ? '保存中…' : '保存密码'}</button>
                  </form>
                )}
              </div>
            </Drawer>
            <button type="button" onClick={signOut} disabled={busy} className="mt-5 flex items-center gap-2 text-sm font-medium disabled:opacity-50" style={{ color: 'var(--text-secondary)' }}><LogOut size={16} />退出登录</button>
          </div>
        ) : phase === 'email' ? (
          <div>
          <div className="flex gap-2 mb-5" role="tablist" aria-label="登录方式">
            <button type="button" role="tab" aria-selected={loginMode === 'code'} onClick={() => { setLoginMode('code'); setError('') }} className="rounded-lg px-3 py-2 text-sm" style={{ color: loginMode === 'code' ? 'var(--text-primary)' : 'var(--text-secondary)', backgroundColor: loginMode === 'code' ? 'var(--surface)' : 'transparent' }}>验证码登录</button>
            <button type="button" role="tab" aria-selected={loginMode === 'password'} onClick={() => { setLoginMode('password'); setError('') }} className="rounded-lg px-3 py-2 text-sm" style={{ color: loginMode === 'password' ? 'var(--text-primary)' : 'var(--text-secondary)', backgroundColor: loginMode === 'password' ? 'var(--surface)' : 'transparent' }}>密码登录</button>
          </div>
          <form onSubmit={loginMode === 'code' ? sendCode : passwordLogin} className="space-y-4">
            <label htmlFor="account-email" className="block text-sm font-medium" style={{ color: 'var(--text-primary)' }}>邮箱地址</label>
            <div className="relative">
              <Mail size={17} className="absolute left-4 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-tertiary)' }} />
              <input id="account-email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@example.com" className="w-full rounded-xl py-3 pl-11 pr-4 text-sm outline-none focus:ring-2 focus:ring-[var(--accent)]" style={fieldStyle} />
            </div>
            {loginMode === 'password' && <><label htmlFor="login-password" className="block text-sm font-medium" style={{ color: 'var(--text-primary)' }}>密码</label><input id="login-password" type="password" autoComplete="current-password" required value={loginPassword} onChange={(event) => setLoginPassword(event.target.value)} className="w-full rounded-xl px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-[var(--accent)]" style={fieldStyle} /></>}
            <button type="submit" disabled={busy || (loginMode === 'code' && remaining > 0)} className="w-full rounded-xl py-3 text-sm font-semibold text-white disabled:opacity-50" style={{ backgroundColor: 'var(--accent)' }}>{busy ? '请稍候…' : loginMode === 'password' ? '登录' : remaining > 0 ? `${remaining} 秒后重试` : '发送验证码'}</button>
          </form>
          {loginMode === 'password' && <button type="button" onClick={() => { setLoginMode('code'); setError('') }} className="mt-4 text-sm" style={{ color: 'var(--accent)' }}>忘记密码？使用邮箱验证码登录</button>}
          </div>
        ) : (
          <form onSubmit={complete} className="space-y-4">
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>验证码已发送至 <strong style={{ color: 'var(--text-primary)' }}>{email}</strong></p>
            <label htmlFor="account-code" className="block text-sm font-medium" style={{ color: 'var(--text-primary)' }}>6 位验证码</label>
            <input id="account-code" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required pattern="[0-9]{6}" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="输入邮件中的验证码" className="w-full rounded-xl px-4 py-3 text-sm tracking-widest outline-none focus:ring-2 focus:ring-[var(--accent)]" style={fieldStyle} />
            <button type="submit" disabled={busy || code.length !== 6} className="w-full rounded-xl py-3 text-sm font-semibold text-white disabled:opacity-50" style={{ backgroundColor: 'var(--accent)' }}>{busy ? '验证中…' : '登录或创建账号'}</button>
            <div className="flex items-center justify-between text-sm">
              <button type="button" onClick={() => { setPhase('email'); setError('') }} style={{ color: 'var(--text-secondary)' }}>更换邮箱</button>
              <button type="button" onClick={sendCode} disabled={busy || remaining > 0} className="disabled:opacity-50" style={{ color: 'var(--accent)' }}>{remaining > 0 ? `${remaining} 秒后重发` : '重新发送'}</button>
            </div>
          </form>
        )}
        {error && <p role="alert" className="mt-4 text-sm" style={{ color: 'var(--danger, #b42318)' }}>{error}</p>}
        {notice && <p role="status" className="mt-4 text-sm" style={{ color: 'var(--accent)' }}>{notice}</p>}
      </div>

      <p className="mt-5 text-sm leading-6" style={{ color: 'var(--text-secondary)' }}>
        登录仅用于账号验证。学习记录和词书仍保存在本机，不会因登录而上传或同步。
      </p>
    </div>
  )
}
