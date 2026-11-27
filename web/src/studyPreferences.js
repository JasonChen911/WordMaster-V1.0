const spellingKey = 'wordmaster-spelling-practice'

export function isSpellingEnabled() {
  return localStorage.getItem(spellingKey) !== 'off'
}

export function setSpellingEnabled(enabled) {
  localStorage.setItem(spellingKey, enabled ? 'on' : 'off')
}
