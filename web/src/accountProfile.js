export const avatarOptions = [
  { id: 'fox', label: '狐狸学长' },
  { id: 'frog', label: '眼镜蛙' },
  { id: 'cat', label: '铅笔猫' },
  { id: 'capybara', label: '读书水豚' },
  { id: 'pigeon', label: '围巾鸽' },
  { id: 'red-panda', label: '耳机小熊猫' },
]

const isPreset = avatar => avatarOptions.some(option => option.id === avatar)
const keyFor = uid => `wordmaster-profile-v1:${uid}`

export function readAccountProfile(uid, storage) {
  if (!uid) return { nickname: '', avatar: '' }
  try {
    const saved = JSON.parse((storage ?? localStorage).getItem(keyFor(uid)))
    const name = typeof saved?.nickname === 'string' ? saved.nickname.trim() : ''
    return { nickname: Array.from(name).length <= 24 ? name : '', avatar: isPreset(saved?.avatar) ? saved.avatar : '' }
  } catch {
    return { nickname: '', avatar: '' }
  }
}

export function saveAccountProfile(uid, profile, storage) {
  if (!uid) throw new Error('请先登录。')
  const nickname = profile.nickname.trim()
  if (Array.from(nickname).length > 24) throw new Error('昵称最多 24 个字符。')
  if (profile.avatar && !isPreset(profile.avatar)) throw new Error('请选择内置头像。')
  const value = { nickname, avatar: profile.avatar || '' }
  try {
    (storage ?? localStorage).setItem(keyFor(uid), JSON.stringify(value))
  } catch {
    throw new Error('暂时无法在本机保存资料，请重试。')
  }
  return value
}
