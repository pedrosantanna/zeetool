import { createContext, createElement, useContext, useReducer, type Dispatch, type ReactNode } from 'react'
import type { ObjectFile } from '@zee-tool/engine'
import type { Projection } from '@zee-tool/engine/stage'

/** What a tab knows about its object file. `status: 'loading'` only before the first fetch finishes. */
export type ObjectState =
  | { status: 'loading' }
  | { status: 'ready'; file: ObjectFile }
  | { status: 'error'; kind: 'schema' | 'not-found' | 'other'; message: string }

/** One open tab. Tabs are keyed by object path (POSIX, relative to the workspace root). */
export interface OpenTab {
  path: string
  projection: Projection
  object: ObjectState
}

export interface TabsState {
  tabs: OpenTab[]
  activePath: string | null
}

export type TabsAction =
  | { type: 'open'; path: string }
  | { type: 'activate'; path: string }
  | { type: 'close'; path: string }
  | { type: 'set-projection'; path: string; projection: Projection }
  | { type: 'set-object'; path: string; object: ObjectState }

export const initialTabsState: TabsState = { tabs: [], activePath: null }

/** Pure reducer: opening an open path activates it; closing the active tab activates its right, else left, neighbour. */
export function tabsReducer(state: TabsState, action: TabsAction): TabsState {
  switch (action.type) {
    case 'open': {
      if (state.tabs.some((t) => t.path === action.path)) return { ...state, activePath: action.path }
      const tab: OpenTab = { path: action.path, projection: 'perspective', object: { status: 'loading' } }
      return { tabs: [...state.tabs, tab], activePath: action.path }
    }
    case 'activate':
      if (!state.tabs.some((t) => t.path === action.path)) return state
      return { ...state, activePath: action.path }
    case 'close': {
      const idx = state.tabs.findIndex((t) => t.path === action.path)
      if (idx < 0) return state
      const tabs = state.tabs.filter((_, i) => i !== idx)
      const activePath =
        state.activePath === action.path ? (tabs[idx]?.path ?? tabs[idx - 1]?.path ?? null) : state.activePath
      return { tabs, activePath }
    }
    case 'set-projection':
    case 'set-object': {
      if (!state.tabs.some((t) => t.path === action.path)) return state // closed while a fetch was in flight
      const patch = action.type === 'set-projection' ? { projection: action.projection } : { object: action.object }
      return { ...state, tabs: state.tabs.map((t) => (t.path === action.path ? { ...t, ...patch } : t)) }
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

/** Display name for an object path: 'objects/hero.object.json' -> 'hero'. */
export function basenameOf(path: string): string {
  const file = path.split('/').pop() ?? path
  return file.replace(/\.object\.json$/, '')
}
