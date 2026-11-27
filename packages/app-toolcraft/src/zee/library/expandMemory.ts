// Collapsed folders survive a remount of the Library (panel memory, localStorage; never required).
const KEY = 'zee.panel-memory.library.collapsed'

export function loadCollapsed(): Set<string> {
  try {
    const raw = globalThis.localStorage?.getItem(KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    return new Set(Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [])
  } catch {
    return new Set()
  }
}

export function saveCollapsed(ids: ReadonlySet<string>): void {
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify([...ids]))
  } catch {
    // storage unavailable: the state just lives for this mount
  }
}
