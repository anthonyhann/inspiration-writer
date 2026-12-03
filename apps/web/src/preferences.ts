import type { Settings } from '@iw/shared'

function storedBoolean(key: string): boolean {
  return localStorage.getItem(key) === 'true'
}

export function applyPreferences(settings: Partial<Settings>): void {
  const compact = settings.compactDensity ?? storedBoolean('iw.compactDensity')
  const reduced = settings.reduceMotion ?? storedBoolean('iw.reduceMotion')
  document.documentElement.dataset.density = compact ? 'compact' : 'comfortable'
  document.documentElement.dataset.motion = reduced ? 'reduced' : 'full'
  localStorage.setItem('iw.compactDensity', String(compact))
  localStorage.setItem('iw.reduceMotion', String(reduced))
}

export function applyStoredPreferences(): void {
  applyPreferences({})
}
