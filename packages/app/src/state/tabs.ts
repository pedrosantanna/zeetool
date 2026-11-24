import { createContext, createElement, useContext, useReducer, type Dispatch, type ReactNode } from 'react'
import type { ObjectFile, SceneFile } from '@zee-tool/engine'
import type { Projection } from '@zee-tool/engine/stage'

/** What a tab knows about its file. `status: 'loading'` only before the first fetch finishes. */
export type FileState<F> =
  | { status: 'loading' }
  | { status: 'ready'; file: F }
  | { status: 'error'; kind: 'schema' | 'not-found' | 'other'; message: string }

export type ObjectState = FileState<ObjectFile>
export type SceneState = FileState<SceneFile>

export type TabKind = 'object' | 'scene'

interface TabBase {
  /** POSIX path relative to the workspace root; also the tab's id. */
  path: string
  projection: Projection
}

/** A tab showing one object file. */
export interface ObjectTab extends TabBase {
  kind: 'object'
  object: ObjectState
}

/** A tab showing one scene file. */
export interface SceneTab extends TabBase {
  kind: 'scene'
  scene: SceneState
}

/** One open tab. Tabs are keyed by file path (POSIX, relative to the workspace root). */
export type OpenTab = ObjectTab | SceneTab

export interface TabsState {
  tabs: OpenTab[]
  activePath: string | null
}

export type TabsAction =
  | { type: 'open'; path: string; kind?: TabKind }
  | { type: 'activate'; path: string }
  | { type: 'close'; path: string }
  | { type: 'set-projection'; path: string; projection: Projection }
  | { type: 'set-object'; path: string; object: ObjectState }
  | { type: 'set-scene'; path: string; scene: SceneState }

/**
 * The pinned Home tab: always first, never closed and never in `tabs`; it is "active" when
 * `activePath` is this id. Closing the last file tab falls back to it.
 */
export const HOME_PATH = 'zee:home'

export const initialTabsState: TabsState = { tabs: [], activePath: HOME_PATH }

/** The tab's file state, whatever its kind. */
export function fileStateOf(tab: OpenTab): FileState<ObjectFile | SceneFile> {
  return tab.kind === 'object' ? tab.object : tab.scene
}

/** Pure reducer: opening an open path activates it; closing the active tab activates its right, else left, neighbour. */
export function tabsReducer(state: TabsState, action: TabsAction): TabsState {
  switch (action.type) {
    case 'open': {
      if (state.tabs.some((t) => t.path === action.path)) return { ...state, activePath: action.path }
      const base = { path: action.path, projection: 'perspective' as const }
      const tab: OpenTab =
        action.kind === 'scene'
          ? { ...base, kind: 'scene', scene: { status: 'loading' } }
          : { ...base, kind: 'object', object: { status: 'loading' } }
      return { tabs: [...state.tabs, tab], activePath: action.path }
    }
    case 'activate':
      if (action.path !== HOME_PATH && !state.tabs.some((t) => t.path === action.path)) return state
      return { ...state, activePath: action.path }
    case 'close': {
      const idx = state.tabs.findIndex((t) => t.path === action.path)
      if (idx < 0) return state
      const tabs = state.tabs.filter((_, i) => i !== idx)
      const activePath =
        state.activePath === action.path ? (tabs[idx]?.path ?? tabs[idx - 1]?.path ?? HOME_PATH) : state.activePath
      return { tabs, activePath }
    }
    case 'set-projection':
      if (!state.tabs.some((t) => t.path === action.path)) return state // closed while a fetch was in flight
      return {
        ...state,
        tabs: state.tabs.map((t) => (t.path === action.path ? { ...t, projection: action.projection } : t)),
      }
    case 'set-object':
      if (!state.tabs.some((t) => t.path === action.path && t.kind === 'object')) return state
      return {
        ...state,
        tabs: state.tabs.map((t) => (t.path === action.path && t.kind === 'object' ? { ...t, object: action.object } : t)),
      }
    case 'set-scene':
      if (!state.tabs.some((t) => t.path === action.path && t.kind === 'scene')) return state
      return {
        ...state,
        tabs: state.tabs.map((t) => (t.path === action.path && t.kind === 'scene' ? { ...t, scene: action.scene } : t)),
      }
  }
}

interface TabsContextValue {
  state: TabsState
  dispatch: Dispatch<TabsAction>
}

const TabsContext = createContext<TabsContextValue | null>(null)

export function TabsProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(tabsReducer, initialTabsState)
  return createElement(TabsContext.Provider, { value: { state, dispatch } }, children)
}

export function useTabs(): TabsContextValue {
  const ctx = useContext(TabsContext)
  if (!ctx) throw new Error('useTabs must be used inside <TabsProvider>')
  return ctx
}

/** Display name for a file path: 'objects/hero.object.json' -> 'hero', 'scenes/shot.scene.json' -> 'shot'. */
export function basenameOf(path: string): string {
  const file = path.split('/').pop() ?? path
  return file.replace(/\.(object|scene)\.json$/, '')
}
