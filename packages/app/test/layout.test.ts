import { describe, expect, it } from 'vitest'
import { DEFAULT_LAYOUT, LAYOUT_KEY, LayoutStore, PANEL_WIDTH, clampPanelWidth, layoutShortcut, parseLayout, runLayoutShortcut } from '../src/state/layout'

function memoryStorage(initial?: unknown) {
  const map = new Map<string, string>()
  if (initial !== undefined) map.set(LAYOUT_KEY, JSON.stringify(initial))
  return {
    map,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
  }
}

const key = (k: string, mods: Partial<Record<'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey', boolean>> = {}) => ({
  key: k,
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  ...mods,
})

describe('layout store', () => {
  it('clamps widths to each panel range', () => {
    expect(clampPanelWidth('library', 100)).toBe(PANEL_WIDTH.library.min)
    expect(clampPanelWidth('library', 9999)).toBe(420)
    expect(clampPanelWidth('inspector', 100)).toBe(280)
    expect(clampPanelWidth('inspector', 9999)).toBe(480)
    expect(clampPanelWidth('inspector', 333.6)).toBe(334)
    expect(clampPanelWidth('library', Number.NaN)).toBe(PANEL_WIDTH.library.initial)
    const store = new LayoutStore(memoryStorage())
    store.setWidth('library', 50)
    expect(store.get().library.width).toBe(220)
    store.setWidth('inspector', 1000)
    expect(store.get().inspector.width).toBe(480)
  })

  it('persists widths, collapsed state, grid, quality and theme, but not hide-all', () => {
    const storage = memoryStorage()
    const store = new LayoutStore(storage)
    store.setWidth('library', 300)
    store.setCollapsed('inspector', true)
    store.toggleGrid()
    store.setQuality('draft')
    store.setTheme('dark')
    store.setHidden(true)
    const saved = JSON.parse(storage.map.get(LAYOUT_KEY)!)
    expect(saved).toEqual({
      library: { width: 300, collapsed: false },
      inspector: { width: PANEL_WIDTH.inspector.initial, collapsed: true },
      grid: !DEFAULT_LAYOUT.grid,
      quality: 'draft',
      theme: 'dark',
    })
    const reloaded = new LayoutStore(storage).get()
    expect(reloaded.library.width).toBe(300)
    expect(reloaded.inspector.collapsed).toBe(true)
    expect(reloaded.theme).toBe('dark')
    expect(reloaded.hidden).toBe(false)
  })

  it('falls back to defaults for missing or broken data and clamps stored widths', () => {
    expect(parseLayout(null)).toEqual(DEFAULT_LAYOUT)
    expect(parseLayout('nope')).toEqual(DEFAULT_LAYOUT)
    const parsed = parseLayout({ library: { width: 5000, collapsed: 'yes' }, inspector: 'bad', theme: 'neon', quality: 'ultra' })
    expect(parsed.library).toEqual({ width: 420, collapsed: false })
    expect(parsed.inspector).toEqual(DEFAULT_LAYOUT.inspector)
    expect(parsed.theme).toBe('light')
    expect(parsed.quality).toBe('high')
    const broken = { getItem: () => '{not json', setItem: () => { throw new Error('quota') } }
    const store = new LayoutStore(broken)
    expect(store.get()).toEqual(DEFAULT_LAYOUT)
    expect(() => store.setWidth('library', 300)).not.toThrow()
    expect(store.get().library.width).toBe(300)
  })

  it('notifies subscribers once per change', () => {
    const store = new LayoutStore(memoryStorage())
    let calls = 0
    const off = store.subscribe(() => calls++)
    store.setWidth('library', PANEL_WIDTH.library.initial) // unchanged: no notification
    store.toggleCollapsed('library')
    store.toggleCollapsed('library')
    off()
    store.toggleCollapsed('library')
    expect(calls).toBe(2)
  })
})

describe('layout shortcuts', () => {
  it('maps [ ] ⌘. Ctrl+. and G', () => {
    expect(layoutShortcut(key('['))).toBe('toggle-library')
    expect(layoutShortcut(key(']'))).toBe('toggle-inspector')
    expect(layoutShortcut(key('.', { metaKey: true }))).toBe('toggle-hidden')
    expect(layoutShortcut(key('.', { ctrlKey: true }))).toBe('toggle-hidden')
    expect(layoutShortcut(key('g'))).toBe('toggle-grid')
    expect(layoutShortcut(key('.'))).toBeNull()
    expect(layoutShortcut(key('[', { metaKey: true }))).toBeNull()
    expect(layoutShortcut(key('g', { ctrlKey: true }))).toBeNull()
    expect(layoutShortcut(key('.', { metaKey: true, shiftKey: true }))).toBeNull()
  })

  it('hide-all toggles chrome on and off; [ and ] collapse their panels', () => {
    const store = new LayoutStore(memoryStorage())
    runLayoutShortcut(store, 'toggle-hidden')
    expect(store.get().hidden).toBe(true)
    runLayoutShortcut(store, 'toggle-hidden')
    expect(store.get().hidden).toBe(false)
    runLayoutShortcut(store, 'toggle-library')
    runLayoutShortcut(store, 'toggle-inspector')
    expect([store.get().library.collapsed, store.get().inspector.collapsed]).toEqual([true, true])
    runLayoutShortcut(store, 'toggle-grid')
    expect(store.get().grid).toBe(!DEFAULT_LAYOUT.grid)
  })
})
