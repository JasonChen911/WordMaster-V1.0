const storageKey = 'wordmaster-font-preset'
export const fontPresets = [
  { id: 'font-one', label: '字体一' },
  { id: 'system', label: '系统默认' },
]

function resolvePreset(id) {
  return fontPresets.find(preset => preset.id === id) ?? fontPresets[0]
}

export function getFontPreset() {
  try { return resolvePreset(localStorage.getItem(storageKey)) }
  catch { return fontPresets[0] }
}

export function applyFontPreset(id) {
  const preset = resolvePreset(id)
  document.documentElement.dataset.fontPreset = preset.id
  return preset
}

export function setFontPreset(id) {
  const preset = applyFontPreset(id)
  try { localStorage.setItem(storageKey, preset.id) } catch {}
  return preset
}
