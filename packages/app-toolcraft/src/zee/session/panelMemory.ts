// Panel offsets, section collapse and scroll survive a root remount (and a reload) through
// localStorage. Every storage access is wrapped: a throwing or corrupt store means defaults.
import type { ToolcraftInitialState, ToolcraftPanelsState } from '@/toolcraft/runtime/state/types'
import type { ToolcraftScrollMemory } from '@/toolcraft/runtime/react/controls-panel/layout/use-controls-panel-scroll'
import type { InspectorTab } from '../bridge/types'

export const PANEL_MEMORY_KEY = 'zee.panels.v1'
const MAX_PATHS = 50

export interface PanelMemory {
  /** Offsets, snapped edges, collapsed and hidden: one record for the app. */
  panels(): ToolcraftInitialState['panels']
  /** Per document path: section id -> collapsed. */
  sections(path: string): Record<string, boolean>
  scroll(path: string, tab: InspectorTab): ToolcraftScrollMemory
  save(update: { panels?: ToolcraftPanelsState; path?: string; sections?: Record<string, boolean> }): void
}

interface Data {
  panels: NonNullable<ToolcraftInitialState['panels']>
  sections: Record<string, Record<string, boolean>>
  scroll: Record<string, number>
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

function read(storage: Pick<Storage, 'getItem'> | undefined): Data {
  const empty: Data = { panels: {}, sections: {}, scroll: {} }
  try {
    const raw = storage?.getItem(PANEL_MEMORY_KEY)
    if (!raw) return empty
    const json: unknown = JSON.parse(raw)
    if (!isRecord(json)) return empty
    return {
      panels: isRecord(json.panels) ? (json.panels as Data['panels']) : {},
      sections: isRecord(json.sections) ? (json.sections as Data['sections']) : {},
      scroll: isRecord(json.scroll) ? (json.scroll as Data['scroll']) : {},
    }
  } catch {
    return empty
  }
}

function trim<T>(rec: Record<string, T>): void {
  const keys = Object.keys(rec)
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX_PATHS))) delete rec[k]
}

export function createPanelMemory(storage?: Pick<Storage, 'getItem' | 'setItem'>): PanelMemory {
  const store = storage ?? (() => { try { return globalThis.localStorage } catch { return undefined } })()
  const data = read(store)

  function write(): void {
    try {
      store?.setItem(PANEL_MEMORY_KEY, JSON.stringify(data))
    } catch {
      /* private mode, quota, blocked storage: memory stays in this session only */
    }
  }

  return {
    panels: () => data.panels,
    sections: (path) => ({ ...(data.sections[path] ?? {}) }),
    scroll(path, tab) {
      const key = `${path}|${tab}`
      return {
        initialTop: typeof data.scroll[key] === 'number' ? data.scroll[key]! : 0,
        onScroll(top) {
          if (data.scroll[key] === top) return
          delete data.scroll[key] // most recent last
          data.scroll[key] = top
          trim(data.scroll)
          write()
        },
      }
    },
    save(update) {
      if (update.panels) {
        // Collapse and scroll of the controls panel are per document; the rest is one record.
        const { collapsedSections: _c, scrollTop: _s, ...controls } = update.panels.controls
        data.panels = { ...update.panels, controls }
      }
      if (update.path !== undefined && update.sections) {
        delete data.sections[update.path]
        data.sections[update.path] = { ...update.sections }
        trim(data.sections)
      }
      write()
    },
  }
}
