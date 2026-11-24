import { useSyncExternalStore } from 'react'
import type { Theme } from '../ui/theme'

/**
 * Shell layout preferences: side column widths and collapsed state, grid, viewport quality and
 * theme. UI preferences, not asset state: they live in localStorage (`zee.layout.v1`), never in the
 * workspace. `hidden` (⌘. hides all chrome) is per session and is not persisted.
 */

export const LAYOUT_KEY = 'zee.layout.v1'

export type PanelId = 'library' | 'inspector'
export type ViewportQuality = 'high' | 'draft'

export const PANEL_WIDTH: Record<PanelId, { min: number; max: number; initial: number }> = {
  library: { min: 220, max: 420, initial: 264 },
  inspector: { min: 280, max: 480, initial: 320 },
}

export interface PanelLayout {
  width: number
  collapsed: boolean
}

export interface LayoutState {
  library: PanelLayout
  inspector: PanelLayout
  /** Editor grid in the viewport (never in renders). */
  grid: boolean
  /** `draft` renders the viewport at half resolution. */
  quality: ViewportQuality
  theme: Theme
  /** All chrome hidden (⌘. / Ctrl+.): canvas only. Not persisted. */
  hidden: boolean
}

export const DEFAULT_LAYOUT: LayoutState = {
  library: { width: PANEL_WIDTH.library.initial, collapsed: false },
  inspector: { width: PANEL_WIDTH.inspector.initial, collapsed: false },
  grid: true,
  quality: 'high',
  theme: 'light',
  hidden: false,
}

/** Rounds and clamps a column width to the panel's range; non-finite values give the initial width. */
export function clampPanelWidth(panel: PanelId, width: number): number {
  const { min, max, initial } = PANEL_WIDTH[panel]
  if (!Number.isFinite(width)) return initial
  return Math.min(max, Math.max(min, Math.round(width)))
}

function readPanel(panel: PanelId, raw: unknown): PanelLayout {
  const r = (raw ?? {}) as Partial<Record<keyof PanelLayout, unknown>>
  return {
    width: typeof r.width === 'number' ? clampPanelWidth(panel, r.width) : PANEL_WIDTH[panel].initial,
    collapsed: r.collapsed === true,
  }
}

/** Parses a stored layout; anything missing or malformed falls back to the default, widths are clamped. */
export function parseLayout(raw: unknown): LayoutState {
  if (raw === null || typeof raw !== 'object') return { ...DEFAULT_LAYOUT }
  const r = raw as Record<string, unknown>
  return {
    library: readPanel('library', r.library),
    inspector: readPanel('inspector', r.inspector),
    grid: typeof r.grid === 'boolean' ? r.grid : DEFAULT_LAYOUT.grid,
    quality: r.quality === 'draft' ? 'draft' : 'high',
    theme: r.theme === 'dark' ? 'dark' : 'light',
    hidden: false,
  }
}

type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>

function defaultStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

/** Observable layout with localStorage persistence (every access tolerates a missing or broken store). */
export class LayoutStore {
  private state: LayoutState
  private readonly listeners = new Set<() => void>()
  private readonly storage: Storage | null

  constructor(storage: Storage | null = defaultStorage()) {
    this.storage = storage
    let raw: unknown = null
    try {
      const text = storage?.getItem(LAYOUT_KEY)
      raw = text ? JSON.parse(text) : null
    } catch {
      raw = null
    }
    this.state = parseLayout(raw)
  }

  readonly subscribe = (cb: () => void): (() => void) => {
    this.listeners.add(cb)
    return () => this.listeners.delete(cb)
  }

  readonly get = (): LayoutState => this.state

  private set(next: LayoutState): void {
    if (next === this.state) return
    this.state = next
    const { hidden: _, ...persisted } = next
    try {
      this.storage?.setItem(LAYOUT_KEY, JSON.stringify(persisted))
    } catch {
      // Private mode or quota: the layout just is not remembered.
    }
    for (const cb of this.listeners) cb()
  }

  setWidth(panel: PanelId, width: number): void {
    const w = clampPanelWidth(panel, width)
    if (w === this.state[panel].width) return
    this.set({ ...this.state, [panel]: { ...this.state[panel], width: w } })
  }

  resetWidth(panel: PanelId): void {
    this.setWidth(panel, PANEL_WIDTH[panel].initial)
  }

  setCollapsed(panel: PanelId, collapsed: boolean): void {
    if (collapsed === this.state[panel].collapsed) return
    this.set({ ...this.state, [panel]: { ...this.state[panel], collapsed } })
  }

  toggleCollapsed(panel: PanelId): void {
    this.setCollapsed(panel, !this.state[panel].collapsed)
  }

  setHidden(hidden: boolean): void {
    if (hidden !== this.state.hidden) this.set({ ...this.state, hidden })
  }

  toggleHidden(): void {
    this.setHidden(!this.state.hidden)
  }

  toggleGrid(): void {
    this.set({ ...this.state, grid: !this.state.grid })
  }

  setQuality(quality: ViewportQuality): void {
    if (quality !== this.state.quality) this.set({ ...this.state, quality })
  }

  setTheme(theme: Theme): void {
    if (theme !== this.state.theme) this.set({ ...this.state, theme })
  }
}

export function useLayout(store: LayoutStore): LayoutState {
  return useSyncExternalStore(store.subscribe, store.get)
}

/** What a shell shortcut does; `null` when the key is not one. */
export type LayoutShortcut = 'toggle-library' | 'toggle-inspector' | 'toggle-hidden' | 'toggle-grid'

/**
 * Maps a keydown to a layout shortcut: `[` / `]` collapse the Library / Inspector, ⌘. / Ctrl+. hides
 * all chrome, `G` toggles the grid. The caller skips events from text fields.
 */
export function layoutShortcut(e: Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'>): LayoutShortcut | null {
  if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key === '.') return 'toggle-hidden'
  if (e.metaKey || e.ctrlKey || e.altKey) return null
  if (e.key === '[') return 'toggle-library'
  if (e.key === ']') return 'toggle-inspector'
  if (!e.shiftKey && (e.key === 'g' || e.key === 'G')) return 'toggle-grid'
  return null
}

/** Applies a shortcut to the store. */
export function runLayoutShortcut(store: LayoutStore, shortcut: LayoutShortcut): void {
  if (shortcut === 'toggle-library') store.toggleCollapsed('library')
  else if (shortcut === 'toggle-inspector') store.toggleCollapsed('inspector')
  else if (shortcut === 'toggle-hidden') store.toggleHidden()
  else store.toggleGrid()
}
