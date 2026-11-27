// Talk only to the loopback backend. Cloud tokens stay in the system vault.
async function accountRequest(path, method = 'GET', body = undefined) {
  const response = await fetch(`/api/account${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  })
  const result = await response.json()
  if (!response.ok) throw new Error(result.detail || '登录服务暂时不可用。')
  return result
}

let pendingEmail = ''
export const progressBackup = {
  status: () => accountRequest('/progress-backup'),
  automaticStatus: () => accountRequest('/progress-backup/automatic'),
  setAutomatic: (enabled, accountUid) => accountRequest('/progress-backup/automatic', 'PUT', { enabled, account_uid: accountUid }),
  save: (revision, accountUid) => accountRequest('/progress-backup', 'POST', { revision, account_uid: accountUid }),
  restore: (revision, accountUid) => accountRequest('/progress-backup/restore', 'POST', { revision, account_uid: accountUid }),
}

export const emailAccount = {
  pendingEmail: () => pendingEmail,
  async currentUser() {
    return (await accountRequest('')).user
  },
  async refreshProfile() {
    return (await accountRequest('/profile')).user
  },
  async saveProfile(uid, profile) {
    return (await accountRequest('/profile', 'PUT', { account_uid: uid, ...profile })).user
  },
  async sendCode(email) {
    const result = await accountRequest('/send-code', 'POST', { email })
    pendingEmail = result.email
  },
  async complete(code) {
    const result = await accountRequest('/complete', 'POST', { code })
    pendingEmail = ''
    return result.user
  },
  async passwordLogin(email, password) {
    const result = await accountRequest('/password-login', 'POST', { email, password })
    pendingEmail = ''
    return result.user
  },
  async sendPasswordCode() {
    return accountRequest('/password-code', 'POST')
  },
  async setPassword(newPassword, confirmPassword, code, oldPassword = '') {
    const result = await accountRequest('/set-password', 'POST', {
      new_password: newPassword,
      confirm_password: confirmPassword,
      code,
      old_password: oldPassword,
    })
    return result.user
  },
  async signOut() {
    await accountRequest('/sign-out', 'POST')
    pendingEmail = ''
  },
}
