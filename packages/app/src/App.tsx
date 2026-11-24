import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { SchemaError, type ObjectFile, type ObjectIndexEntry, type WorkspaceEvent } from '@zee-tool/engine'
import type { CameraPreset, Stage } from '@zee-tool/engine/stage'
import { NotFoundError, fetchIndex, fetchObject, saveObject, subscribe } from './workspace/client'
import { TabsProvider, basenameOf, useTabs, type ObjectState } from './state/tabs'
import { isTypingTarget } from './keyboard'
import { Inventory, INVENTORY_WIDTH, type Connection } from './components/Inventory'
import { TabStrip, type TabStripItem } from './components/TabStrip'
import { CAMERA_PRESET_ORDER, Viewport } from './components/Viewport'
import { Drawer, type DrawerSection } from './components/Drawer'
import { TransformSection, type Transform } from './components/TransformSection'

export function App() {
  return (
    <TabsProvider>
      <Shell />
    </TabsProvider>
  )
}

function toErrorState(err: unknown): ObjectState {
  const message = err instanceof Error ? err.message : String(err)
  if (err instanceof SchemaError) return { status: 'error', kind: 'schema', message }
  if (err instanceof NotFoundError) return { status: 'error', kind: 'not-found', message }
  return { status: 'error', kind: 'other', message }
}

function sameTransform(a: Transform, b: Transform): boolean {
  return (['position', 'rotation', 'scale'] as const).every((g) => a[g].every((v, i) => v === b[g][i]))
}

function Shell() {
  const { state, dispatch } = useTabs()
  const stateRef = useRef(state)
  stateRef.current = state

  const [connection, setConnection] = useState<Connection>('loading')
  const [entries, setEntries] = useState<ObjectIndexEntry[]>([])
  const [inventoryWidth, setInventoryWidth] = useState<number>(INVENTORY_WIDTH.initial)
  const [workspaceEventCount, setWorkspaceEventCount] = useState(0)
  /** per path: bumped on every object-changed event (TransformSection's `externalChange`) */
  const [externalChange, setExternalChange] = useState<Record<string, number>>({})
  const [saveErrors, setSaveErrors] = useState<Record<string, string>>({})

  const stages = useRef(new Map<string, Stage>())
  /** paths with a TransformSection gesture in progress: their re-fetch waits for the gesture's end */
  const gestures = useRef(new Set<string>())
  /** last transform this app saved per path, to tell our own write's echo from an outside edit */
  const lastSaved = useRef(new Map<string, Transform>())

  const refreshIndex = useCallback(async () => {
    try {
      const index = await fetchIndex()
      setEntries(index.objects)
      setConnection('connected')
    } catch {
      // No /__zee API (plain `vite` without the workspace plugin) answers with HTML or a 404.
      setConnection('disconnected')
    }
  }, [])

  const loadObject = useCallback(
    async (path: string): Promise<ObjectFile | null> => {
      try {
        const file = await fetchObject(path)
        dispatch({ type: 'set-object', path, object: { status: 'ready', file } })
        return file
      } catch (err) {
        dispatch({ type: 'set-object', path, object: toErrorState(err) })
        return null
      }
    },
    [dispatch],
  )

  const closeTab = useCallback(
    (path: string) => {
      gestures.current.delete(path)
      dispatch({ type: 'close', path })
    },
    [dispatch],
  )

  useEffect(() => {
    void refreshIndex()
  }, [refreshIndex])

  useEffect(
    () =>
      subscribe((event: WorkspaceEvent) => {
        setWorkspaceEventCount((n) => n + 1)
        void refreshIndex()
        if (event.type === 'object-removed') {
          closeTab(event.path)
          return
        }
        if (event.type !== 'object-changed') return
        const { path } = event
        if (!stateRef.current.tabs.some((t) => t.path === path)) return
        setExternalChange((m) => ({ ...m, [path]: (m[path] ?? 0) + 1 }))
        if (!gestures.current.has(path)) void loadObject(path)
      }),
    [closeTab, loadObject, refreshIndex],
  )

  const openObject = useCallback(
    (path: string) => {
      const isOpen = stateRef.current.tabs.some((t) => t.path === path)
      dispatch({ type: 'open', path })
      if (!isOpen) void loadObject(path)
    },
    [dispatch, loadObject],
  )

  const selectTab = useCallback((path: string) => dispatch({ type: 'activate', path }), [dispatch])

  const onStage = useCallback((path: string, stage: Stage | null) => {
    if (stage) stages.current.set(path, stage)
    else stages.current.delete(path)
  }, [])

  const cameraPreset = useCallback((preset: CameraPreset) => {
    const path = stateRef.current.activePath
    if (path) stages.current.get(path)?.setCameraPreset(preset)
  }, [])

  const toggleProjection = useCallback(() => {
    const active = stateRef.current.tabs.find((t) => t.path === stateRef.current.activePath)
    if (!active || active.object.status === 'error') return
    const projection = active.projection === 'perspective' ? 'orthographic' : 'perspective'
    dispatch({ type: 'set-projection', path: active.path, projection })
  }, [dispatch])

  // Document-level viewport shortcuts (Cmd/Ctrl+W lives in TabStrip; Cmd/Ctrl+Z is reserved for Task 1.9).
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return
      const presetIndex = e.key.length === 1 ? '1234567'.indexOf(e.key) : -1
      if (presetIndex >= 0) {
        e.preventDefault()
        cameraPreset(CAMERA_PRESET_ORDER[presetIndex]!)
      } else if (e.key === 'o' || e.key === 'O') {
        e.preventDefault()
        toggleProjection()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [cameraPreset, toggleProjection])

  const commitTransform = useCallback(
    (path: string, transform: Transform, base?: ObjectFile) => {
      const tab = stateRef.current.tabs.find((t) => t.path === path)
      const current = base ?? (tab?.object.status === 'ready' ? tab.object.file : null)
      if (!current) return
      const file: ObjectFile = { ...current, transform }
      dispatch({ type: 'set-object', path, object: { status: 'ready', file } })
      lastSaved.current.set(path, transform)
      setSaveErrors(({ [path]: _, ...rest }) => rest)
      saveObject(path, file).catch((err: unknown) => {
        setSaveErrors((m) => ({ ...m, [path]: err instanceof Error ? err.message : String(err) }))
      })
    },
    [dispatch],
  )

  // The file changed on disk during a gesture: re-read it and show the disk values (disk wins).
  // Exception: when disk holds exactly what this app saved last, the event was the echo of our own
  // previous write (the watcher reports it ~100 ms later), so the gesture is kept and saved.
  const reloadTransform = useCallback(
    async (path: string, pending: Transform) => {
      const saved = lastSaved.current.get(path)
      const disk = await loadObject(path)
      if (disk && saved && sameTransform(disk.transform, saved) && !sameTransform(disk.transform, pending)) {
        commitTransform(path, pending, disk)
      }
    },
    [commitTransform, loadObject],
  )

  const activeTab = state.tabs.find((t) => t.path === state.activePath) ?? null
  const namesByPath = useMemo(() => new Map(entries.map((e) => [e.path, e.name])), [entries])

  // A file that fails to parse reports its precise error in the index (e.g. the JSON parser's
  // position); show that text in the tab rather than the client's generic SchemaError.
  const viewTabs = useMemo(() => {
    const indexErrors = new Map(entries.filter((e) => e.error !== null).map((e) => [e.path, e.error!]))
    return state.tabs.map((t) => {
      const indexError = indexErrors.get(t.path)
      if (t.object.status !== 'error' || t.object.kind !== 'schema' || !indexError) return t
      return { ...t, object: { ...t.object, message: indexError } }
    })
  }, [state.tabs, entries])

  const tabItems: TabStripItem[] = state.tabs.map((t) => ({
    id: t.path,
    title:
      (t.object.status === 'ready' ? t.object.file.name : null) ?? namesByPath.get(t.path) ?? basenameOf(t.path),
    error: t.object.status === 'error',
  }))

  const sections: DrawerSection[] = []
  if (activeTab?.object.status === 'ready') {
    const { path } = activeTab
    const file = activeTab.object.file
    const saveError = saveErrors[path]
    sections.push(
      {
        id: 'object',
        title: 'Object',
        render: () => (
          <dl className="grid grid-cols-[56px_1fr] gap-x-1 gap-y-1">
            <dt className="text-muted">Name</dt>
            <dd className="truncate">{file.name}</dd>
            <dt className="text-muted">ID</dt>
            <dd className="truncate font-mono text-[11px]">{file.id}</dd>
            <dt className="text-muted">Mesh</dt>
            <dd className="truncate">{file.mesh.kind === 'glb' ? file.mesh.src : file.mesh.primitive}</dd>
          </dl>
        ),
      },
      {
        id: 'transform',
        title: 'Transform',
        render: () => (
          <>
            <TransformSection
              key={path}
              value={file.transform}
              externalChange={externalChange[path] ?? 0}
              onChange={(t) => stages.current.get(path)?.applyTransform(t)}
              onCommit={(t) => commitTransform(path, t)}
              onReload={(pending) => void reloadTransform(path, pending)}
              onGestureChange={(on) => (on ? gestures.current.add(path) : gestures.current.delete(path))}
            />
            {saveError && (
              <p role="alert" data-testid="save-error" className="mt-2 text-danger">
                Could not save: {saveError}
              </p>
            )}
          </>
        ),
      },
    )
  }

  return (
    <div className="flex h-full w-full overflow-hidden">
      <Inventory
        connection={connection}
        entries={entries}
        selectedPath={state.activePath}
        onOpen={openObject}
        width={inventoryWidth}
        onWidthChange={setInventoryWidth}
      />
      <main className="flex min-w-0 flex-1 flex-col">
        <TabStrip tabs={tabItems} activeId={state.activePath} onSelect={selectTab} onClose={closeTab} />
        <Viewport
          connection={connection}
          tabs={viewTabs}
          activePath={state.activePath}
          workspaceEventCount={workspaceEventCount}
          onStage={onStage}
          onCameraPreset={cameraPreset}
          onToggleProjection={toggleProjection}
        />
      </main>
      <Drawer
        sections={sections}
        emptyMessage={
          activeTab?.object.status === 'error'
            ? 'This object has errors. Fix the file to edit it.'
            : activeTab
              ? 'Loading…'
              : undefined
        }
      />
    </div>
  )
}
