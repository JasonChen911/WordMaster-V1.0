import { useState } from 'react'
import { Check, Pencil } from 'lucide-react'
import { avatarOptions, readAccountProfile } from '../accountProfile'
import { emailAccount } from '../cloudAccountClient'
import Drawer from './Drawer'
import ProfileAvatar from './ProfileAvatar'

export default function AccountProfile({ user, onSave }) {
  const { uid, email } = user
  const saved = user.profile ?? readAccountProfile(uid)
  const [draft, setDraft] = useState(saved)
  const [editing, setEditing] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  function toggle() {
    setDraft(saved)
    setError('')
    setMessage('')
    setEditing(!editing)
  }

  async function submit(event) {
    event.preventDefault()
    if (saving) return
    setError('')
    const nickname = draft.nickname.trim()
    if ((nickname || user.profile?.nickname) && (Array.from(nickname).length < 2 || Array.from(nickname).length > 24)) {
      setError('昵称须为 2–24 个字符。')
      return
    }
    setSaving(true)
    try {
      const updated = await emailAccount.saveProfile(uid, { nickname, avatar: draft.avatar })
      onSave(updated)
      setEditing(false)
      setMessage('个人资料已同步到账号。')
    } catch (failure) {
      setError(failure instanceof TypeError ? '无法连接资料服务，请检查网络后重试。' : failure.message || '资料未保存，请重试。')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mb-5">
      <div className="flex items-center gap-3 pb-4">
        <ProfileAvatar avatar={saved.avatar} email={email} size={48} />
        <div className="min-w-0 flex-1">
          <div className="break-words font-semibold text-[var(--text-primary)]">{saved.nickname || '已登录'}</div>
          {email && <div className="break-all text-sm text-[var(--text-secondary)]">{email}</div>}
        </div>
        {saved.nickname && <span className="shrink-0 text-xs text-[var(--text-secondary)]">已登录</span>}
      </div>
      <Drawer title="编辑个人资料" icon={Pencil} open={editing} onToggle={toggle} disabled={saving}>
        <form onSubmit={submit} className="space-y-4 px-2 pb-2">
          <fieldset disabled={saving} className="space-y-4">
          <label className="block text-sm font-medium text-[var(--text-primary)]">
            昵称
            <input value={draft.nickname} onChange={event => setDraft({ ...draft, nickname: event.target.value })}
              placeholder="输入昵称" maxLength={48}
              className="mt-2 block w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)]" />
          </label>
          <fieldset>
            <legend className="mb-2 text-sm font-medium text-[var(--text-primary)]">内置头像</legend>
            <div className="grid grid-cols-2 gap-2 min-[440px]:grid-cols-4">
              {[{ id: '', label: '默认头像' }, ...avatarOptions].map(option => {
                const selected = draft.avatar === option.id
                return (
                  <button type="button" key={option.id} aria-pressed={selected}
                    onClick={() => setDraft({ ...draft, avatar: option.id })}
                    className="relative flex min-w-0 flex-col items-center gap-1.5 rounded-lg border p-2 text-xs text-[var(--text-primary)] hover:bg-[var(--surface-tertiary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
                    style={{ borderColor: selected ? 'var(--text-secondary)' : 'var(--border)', backgroundColor: selected ? 'var(--surface-tertiary)' : undefined }}>
                    <ProfileAvatar avatar={option.id} email={email} />
                    <span>{option.label}</span>
                    {selected && <Check size={12} aria-hidden="true" className="absolute right-1.5 top-1.5" />}
                  </button>
                )
              })}
            </div>
          </fieldset>
          <p className="text-xs text-[var(--text-secondary)]">昵称为 2–24 个字符。换电脑登录同一账号后会显示已保存的资料。</p>
          {error && <p role="alert" className="text-sm text-[var(--text-primary)]">{error}</p>}
          <div className="flex flex-wrap items-center gap-2">
            <button type="submit" className="rounded-lg bg-[var(--text-primary)] px-3 py-2 text-sm font-semibold text-[var(--background)]">{saving ? '正在同步…' : '保存资料'}</button>
            <button type="button" onClick={toggle} className="rounded-lg px-3 py-2 text-sm text-[var(--text-secondary)]">取消</button>
          </div>
          </fieldset>
        </form>
      </Drawer>
      {message && <p role="status" className="mt-2 text-xs text-[var(--text-secondary)]">{message}</p>}
    </div>
  )
}
