import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, ChevronRight, Volume2, VolumeX, Sparkles, FileText, User, Moon, Sun, Palette, Plus, BookOpen } from 'lucide-react'
import { isSoundEnabled, setSoundEnabled } from '../useSound'
import { useTheme } from '../theme/ThemeContext'
import ThemeCustomizer from '../theme/ThemeCustomizer'
import { getAccent, setAccent as persistAccent, getSpeed, setSpeed as persistSpeed, getAutoPlay, setAutoPlay as persistAutoPlay } from '../tts'
import { emailAccount, progressBackup } from '../cloudAccountClient'
import { readAccountProfile } from '../accountProfile'
import ProfileAvatar from '../components/ProfileAvatar'
import { ChoiceDrawer } from '../components/Drawer'
import { fontPresets, getFontPreset, setFontPreset } from '../fontPresets'
import { api } from '../api'
import { isSpellingEnabled, setSpellingEnabled } from '../studyPreferences'
import cloudBackupImage from '../assets/cloud-backup.png'

function ProgressBackupCard() {
  const [state, setState] = useState(null)
  const [automatic, setAutomatic] = useState(null)
  const [status, setStatus] = useState('')
  const [pending, setPending] = useState(false)
  const [confirm, setConfirm] = useState(null)
  const backup = state?.backup
  const date = backup?.updated_at ? new Date(backup.updated_at).toLocaleString('zh-CN') : ''

  useEffect(() => {
    if (pending) return
    let cancelled = false
    const refresh = () => progressBackup.automaticStatus().then(result => {
      if (!cancelled) setAutomatic(result)
    }).catch(() => {})
    refresh()
    const timer = setInterval(refresh, 15000)
    return () => { cancelled = true; clearInterval(timer) }
  }, [pending])

  async function run(action) {
    setPending(true)
    setStatus('')
    setConfirm(null)
    try {
      if (action === 'load') {
        setState(await progressBackup.status())
      } else if (action === 'toggle') {
        setAutomatic(await progressBackup.setAutomatic(!automatic.enabled, automatic.account_uid))
      } else if (action === 'save') {
        const result = await progressBackup.save(backup?.revision ?? null, state.account_uid)
        setState({ ...state, backup: result.backup })
        setStatus('学习进度已备份。')
      } else {
        await progressBackup.restore(backup.revision, state.account_uid)
        setStatus('学习进度已恢复，返回首页即可查看。')
      }
    } catch (error) {
      setStatus(error.message || '操作未完成，请稍后重试。')
    } finally {
      setPending(false)
    }
  }

  const button = 'rounded-lg border px-3 py-2 text-xs hover:bg-[var(--surface-tertiary)] disabled:opacity-50 border-[var(--border)]'
  return (
    <Section title="学习进度云备份">
      <ToggleRow image={cloudBackupImage} label="自动云备份" checked={automatic?.enabled ?? false}
        disabled={!automatic || pending || Boolean(confirm)}
        detail={automatic ? '打开右侧开关即可启用。' : '请先登录，再打开右侧开关。'}
        onChange={() => run('toggle')} />
      <div className="flex flex-col gap-2 px-4 py-3.5 text-sm">
        <p style={{ color: 'var(--text-secondary)' }}>手动备份：点击「查看云备份」，再选「备份本机进度」。换电脑后，登录同一账号，查看备份后选「从云端恢复」。</p>
        {automatic?.enabled && automatic.status === 'conflict' && <p role="status" className="text-xs" style={{ color: 'var(--text-primary)' }}>云端已有不同版本，自动备份已暂停。请先查看云备份，再决定是否手动备份或恢复。</p>}
        {automatic?.enabled && automatic.status === 'retry' && <p role="status" className="text-xs" style={{ color: 'var(--text-secondary)' }}>本机进度仍在，暂未完成上传；稍后会重试。</p>}
        {state && <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>{backup ? `上次备份：${date}` : '当前账号暂无云备份。'}</p>}
        {confirm && <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
          {confirm === 'restore' ? '仅在没有内置词书进度的设备上恢复；恢复前会保存一份本地数据库备份。'
            : backup ? '把这台电脑的内置词书进度上传到当前账号，并替换之前的云备份？'
              : '把这台电脑的内置词书进度绑定到当前账号并上传？'}
        </p>}
        <div className="flex flex-wrap gap-2">
          {confirm ? <>
            <button type="button" className={button} disabled={pending} onClick={() => run(confirm)}>确认{confirm === 'restore' ? '恢复' : '备份'}</button>
            <button type="button" className={button} onClick={() => setConfirm(null)}>取消</button>
          </> : <>
            <button type="button" className={button} disabled={pending} onClick={() => run('load')}>{state ? '刷新状态' : '查看云备份'}</button>
            {state && <button type="button" className={button} disabled={pending} onClick={() => setConfirm('save')}>备份本机进度</button>}
            {backup && <button type="button" className={button} disabled={pending} onClick={() => setConfirm('restore')}>从云端恢复</button>}
          </>}
        </div>
        <p className="text-xs" role="status">{pending ? '正在处理…' : status}</p>
      </div>
    </Section>
  )
}

function Section({ title, children }) {
  return (
    <div className="mb-6">
      <h3 className="text-[11px] font-semibold uppercase tracking-wider mb-2 px-1"
        style={{ color: 'var(--text-tertiary)' }}>{title}</h3>
      <div className="rounded-2xl overflow-hidden"
        style={{ backgroundColor: 'var(--surface-secondary)', border: '1px solid var(--border)' }}>
        {children}
      </div>
    </div>
  )
}

function Row({ icon: Icon, label, detail, onClick, right, last }) {
  return (
    <button onClick={onClick}
      className="w-full flex items-center gap-3 px-4 py-3.5 transition-all duration-200 hover:bg-[var(--surface-tertiary)] active:bg-[var(--surface-tertiary)]"
      style={{ borderBottom: last ? 'none' : '1px solid var(--border)' }}>
      {Icon && (
        <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
          style={{ backgroundColor: 'var(--surface-tertiary)' }}>
          <Icon size={15} style={{ color: 'var(--accent)' }} />
        </div>
      )}
      <span className="text-sm flex-1 text-left" style={{ color: 'var(--text-primary)' }}>{label}</span>
      {detail && <span className="text-xs" style={{ color: 'var(--text-tertiary)' }}>{detail}</span>}
      {right}
      {onClick && <ChevronRight size={14} style={{ color: 'var(--text-tertiary)' }} />}
    </button>
  )
}

function ToggleRow({ icon: Icon, image, label, detail, checked, onChange, last, disabled }) {
  return (
    <div className="w-full flex items-center gap-3 px-4 py-3.5"
      style={{ borderBottom: last ? 'none' : '1px solid var(--border)' }}>
      {(image || Icon) && (
        <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
          style={{ backgroundColor: checked ? 'var(--accent-subtle)' : 'var(--surface-tertiary)' }}>
          {image ? <img src={image} alt="" width={30} height={30} className="object-contain" />
            : <Icon size={15} style={{ color: checked ? 'var(--accent)' : 'var(--text-tertiary)' }} />}
        </div>
      )}
      <div className="flex-1">
        <span className="text-sm" style={{ color: 'var(--text-primary)' }}>{label}</span>
        {detail && <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-tertiary)' }}>{detail}</p>}
      </div>
      <button type="button" role="switch" aria-label={label} aria-checked={checked} disabled={disabled} onClick={onChange}
        className="relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors duration-200 disabled:opacity-50"
        style={{ backgroundColor: checked ? 'var(--accent)' : 'var(--surface-tertiary)' }}>
        <span className="inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform duration-200"
          style={{ transform: checked ? 'translateX(24px)' : 'translateX(4px)' }} />
      </button>
    </div>
  )
}

function ChoiceRow({ label, value, onChange, options, last }) {
  return (
    <div className="w-full flex items-center gap-3 px-4 py-3.5"
      style={{ borderBottom: last ? 'none' : '1px solid var(--border)' }}>
      <span className="text-sm flex-1" style={{ color: 'var(--text-primary)' }}>{label}</span>
      <div style={{ display: 'flex', gap: '0.25rem', padding: '0.15rem', borderRadius: 'var(--radius-md)', backgroundColor: 'var(--surface-tertiary)' }}>
        {options.map((o) => (
          <button key={o.value} onClick={() => onChange(o.value)}
            style={{
              padding: '0.25rem 0.75rem', borderRadius: 'var(--radius-sm)', border: 'none', cursor: 'pointer',
              fontSize: '0.75rem', fontWeight: 600,
              backgroundColor: value === o.value ? 'var(--surface)' : 'transparent',
              color: value === o.value ? 'var(--text-primary)' : 'var(--text-tertiary)',
            }}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}

function AccountCard({ onOpen }) {
  const [account, setAccount] = useState({ status: 'loading' })

  useEffect(() => {
    let active = true
    emailAccount.currentUser().then((user) => {
      if (active) setAccount(user?.uid ? { status: 'signedIn', user } : { status: 'signedOut' })
    }).catch(() => {
      if (active) setAccount({ status: 'unavailable' })
    })
    return () => { active = false }
  }, [])

  const signedIn = account.status === 'signedIn'
  const signedOut = account.status === 'signedOut'
  const email = account.user?.email?.trim() ?? ''
  const profile = account.user?.profile ?? readAccountProfile(account.user?.uid)
  const displayName = profile.nickname || email
  const status = signedIn ? '已登录' : signedOut ? '未登录' : account.status === 'loading' ? '正在检查' : '暂无法确认状态'

  return (
    <button type="button" onClick={onOpen}
      aria-label={signedOut ? '登录 WordMaster' : '管理 WordMaster 账号'}
      aria-describedby="settings-account-status"
      className="w-full mb-6 px-3 py-2 flex items-center gap-2.5 rounded-2xl text-left transition-colors hover:bg-[var(--surface-tertiary)] motion-reduce:transition-none"
      style={{ border: '1px solid var(--border)' }}>
      <ProfileAvatar avatar={profile.avatar} email={email} size={32} />
      <span className="min-w-0 flex-1 truncate text-sm font-medium" title={displayName || undefined}
        style={{ color: 'var(--text-primary)' }}>
        {signedIn && displayName ? displayName : signedOut ? '登录 WordMaster' : 'WordMaster 账号'}
      </span>
      <span id="settings-account-status" aria-live="polite"
        className="shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-xs"
        style={{ backgroundColor: signedIn ? 'var(--accent-subtle)' : 'transparent', color: signedIn ? 'var(--text-primary)' : 'var(--text-secondary)' }}>
        {status}
      </span>
      <ChevronRight size={14} aria-hidden="true" className="shrink-0" style={{ color: 'var(--text-tertiary)' }} />
    </button>
  )
}

export default function Settings() {
  const navigate = useNavigate()
  const [soundOn, setSoundOn] = useState(() => isSoundEnabled())
  const [showCustomizer, setShowCustomizer] = useState(false)
  const { mode, toggleMode, themeName, setTheme, themes } = useTheme()
  const [fontPreset, setSelectedFontPreset] = useState(getFontPreset)
  const [accent, setAccent] = useState(() => getAccent())
  const [speed, setSpeed] = useState(() => getSpeed())
  const [autoPlay, setAutoPlay] = useState(() => getAutoPlay())
  const [skipCrossBook, setSkipCrossBook] = useState(null)
  const [savingPreference, setSavingPreference] = useState(false)
  const [preferenceError, setPreferenceError] = useState('')
  const [spellingEnabled, setSpellingChoice] = useState(isSpellingEnabled)

  useEffect(() => {
    let cancelled = false
    api.getSkipCrossBook().then(({ enabled }) => {
      if (!cancelled) setSkipCrossBook(enabled)
    }).catch(() => {
      if (!cancelled) setPreferenceError('暂时无法读取跨词书设置。')
    })
    return () => { cancelled = true }
  }, [])

  async function toggleCrossBook() {
    setSavingPreference(true)
    setPreferenceError('')
    try {
      const { enabled } = await api.setSkipCrossBook(!skipCrossBook)
      setSkipCrossBook(enabled)
    } catch {
      setPreferenceError('保存失败，请重试。')
    } finally {
      setSavingPreference(false)
    }
  }

  const handleAccent = (v) => { setAccent(v); persistAccent(v) }
  const handleSpeed = (v) => { setSpeed(v); persistSpeed(v) }
  const handleAutoPlay = (v) => { setAutoPlay(v); persistAutoPlay(v) }

  if (showCustomizer) {
    return <ThemeCustomizer onBack={() => setShowCustomizer(false)} />
  }

  return (
    <div className="page page-transition">
      {/* Header */}
      <div className="flex items-center gap-3 mb-8">
        <button onClick={() => navigate('/')} className="ios-icon-button"><ArrowLeft size={20} /></button>
        <h1 className="text-xl font-bold" style={{ color: 'var(--text-primary)' }}>设置</h1>
      </div>

      <AccountCard onOpen={() => navigate('/account')} />
      <ProgressBackupCard />

      {/* ── Appearance ── */}
      <Section title="外观">
        {/* Dark/Light toggle */}
        <ToggleRow
          icon={mode === 'dark' ? Moon : Sun}
          label={mode === 'dark' ? '深色模式' : '浅色模式'}
          detail={mode === 'dark' ? '已开启 · 点击切换浅色' : '已关闭 · 点击切换深色'}
          checked={mode === 'dark'}
          onChange={toggleMode}
        />

        {/* Theme selector — 6 official */}
        <div style={{ padding: '0.65rem 1rem', borderBottom: '1px solid var(--border)' }}>
          <span className="text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: 'var(--text-tertiary)' }}>官方主题</span>
        </div>
        <div style={{ padding: '0.35rem 0.65rem', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.4rem' }}>
          {Object.entries(themes).map(([key, t]) => {
            const isActive = themeName === key
            const prime = t.light['--primary']
            const bg = t.light['--background']
            const text = t.light['--text-primary']
            return (
              <button
                key={key}
                onClick={() => setTheme(key)}
                style={{
                  padding: '0.6rem 0.5rem',
                  borderRadius: 'var(--radius-md)',
                  backgroundColor: isActive ? 'var(--accent-subtle)' : bg,
                  border: isActive ? '1.5px solid var(--accent)' : `1px solid ${t.light['--border']}`,
                  cursor: 'pointer',
                  transition: 'all 0.25s ease',
                  display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.3rem',
                }}>
                <div style={{
                  width: 20, height: 20, borderRadius: '50%',
                  backgroundColor: prime,
                  boxShadow: isActive ? `0 0 8px color-mix(in srgb, ${prime} 40%, transparent)` : 'none',
                }} />
                <span className="text-[11px] font-semibold"
                  style={{ color: isActive ? 'var(--accent)' : text }}>{t.name.split(' ')[0]}</span>
              </button>
            )
          })}
        </div>

        {/* Custom theme entry */}
        <Row
          icon={Palette}
          label="自定义主题与背景"
          detail={themeName === 'custom' ? '已自定义' : '选择颜色与背景图片'}
          onClick={() => setShowCustomizer(true)}
          right={themeName === 'custom' && (
            <span style={{
              width: 8, height: 8, borderRadius: '50%',
              backgroundColor: 'var(--accent)',
              display: 'inline-block',
            }} />
          )}
        />
        <ChoiceDrawer plain label="界面字体" value={fontPreset.id} options={fontPresets}
          onChange={id => setSelectedFontPreset(setFontPreset(id))}
          renderOption={preset => <span className="wm-font-sample" data-font-preset={preset.id}>每天学一点 · <span lang="en">A little every day.</span></span>} />
      </Section>

      {/* ── Learning ── */}
      <Section title="背词设置">
        <ToggleRow icon={Volume2} label="学习音效"
          detail={soundOn ? '完成学习时播放音效' : '已关闭音效'}
          checked={soundOn}
          onChange={() => { const n = !soundOn; setSoundOn(n); setSoundEnabled(n) }} />
        <ToggleRow icon={BookOpen} label="跨词书跳过已会词"
          detail="另一词书中最近一次已答对的同词不再重复出现，原词书复习照常。"
          checked={skipCrossBook === true} disabled={skipCrossBook === null || savingPreference}
          onChange={toggleCrossBook} />
        {preferenceError && <p role="status" className="px-4 pb-3 text-xs" style={{ color: 'var(--danger)' }}>{preferenceError}</p>}
        <ToggleRow icon={BookOpen} label="看中文拼英文"
          detail="普通卡片始终可用；开启后，每轮结束会邀请你用拼词巩固本轮词汇。"
          checked={spellingEnabled} onChange={() => {
            setSpellingEnabled(!spellingEnabled)
            setSpellingChoice(!spellingEnabled)
          }} last />
      </Section>

      {/* ── 发音 ── */}
      <Section title="发音">
        <ChoiceRow label="口音" value={accent} onChange={handleAccent}
          options={[{ value: 'us', label: '美式英语' }, { value: 'uk', label: '英式英语' }]} />
        <ChoiceRow label="语速" value={speed} onChange={handleSpeed}
          options={[{ value: 'normal', label: '正常' }, { value: 'slow', label: '慢速' }]} />
        <ToggleRow icon={Volume2} label="自动发音"
          detail={autoPlay ? '进入新单词时自动朗读' : '仅点击发音按钮时朗读'}
          checked={autoPlay}
          onChange={() => handleAutoPlay(!autoPlay)}
          last />
      </Section>

      {/* ── AI ── */}
      <Section title="AI 服务">
        <Row icon={Sparkles} label="AI 服务设置" detail="DeepSeek API"
          onClick={() => navigate('/settings/ai')} last />
      </Section>

      {/* ── About ── */}
      <Section title="关于">
        <Row icon={FileText} label="软件使用协议" onClick={() => navigate('/agreement')} />
        <Row icon={User} label="制作人信息" onClick={() => navigate('/about')} last />
      </Section>

      <div className="mt-8 text-center">
        <span className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
          WordMaster v0.1.0 Beta
        </span>
      </div>
    </div>
  )
}
