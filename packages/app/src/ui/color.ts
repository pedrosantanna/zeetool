import { readPref, writePref } from './storage'

/** `#4f7cff`, `4f7cff`, `#47f`, `47f` (any case, spaces around) → `#4f7cff`; anything else → null. */
export function normalizeHex(text: string): string | null {
  const t = text.trim().replace(/^#/, '').toLowerCase()
  if (/^[0-9a-f]{6}$/.test(t)) return `#${t}`
  if (/^[0-9a-f]{3}$/.test(t)) return `#${t[0]}${t[0]}${t[1]}${t[1]}${t[2]}${t[2]}`
  return null
}

/** Eight curated colours: neutrals plus six hues that read well as materials under studio light. */
export const CURATED_COLORS = ['#ffffff', '#a1a1aa', '#27272a', '#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7'] as const

const RECENT_KEY = 'zee.ui.recentColors'
const RECENT_MAX = 8

export function readRecentColors(): string[] {
  const v = readPref<unknown>(RECENT_KEY, [])
  return Array.isArray(v) ? v.filter((c): c is string => typeof c === 'string' && normalizeHex(c) === c).slice(0, RECENT_MAX) : []
}

export function pushRecentColor(hex: string): string[] {
  const next = [hex, ...readRecentColors().filter((c) => c !== hex)].slice(0, RECENT_MAX)
  writePref(RECENT_KEY, next)
  return next
}

/** Relative luminance, to draw a hairline on very light swatches and pick a contrasting check. */
export function isLight(hex: string): boolean {
  const n = parseInt(hex.slice(1), 16)
  const r = (n >> 16) & 255
  const g = (n >> 8) & 255
  const b = n & 255
  return 0.299 * r + 0.587 * g + 0.114 * b > 186
}
