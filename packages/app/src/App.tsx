import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Tooltip } from '@base-ui/react/tooltip'
import {
  SchemaError,
  isModuleMaterial,
  parseObjectFile,
  serializeObjectFile,
  type MaterialSpec,
  type ObjectFile,
  type ObjectIndexEntry,
  type ParamDef,
  type RenderPreset,
  type WorkspaceEvent,
} from '@zee-tool/engine'
import type { CameraPreset, MaterialReport, Stage } from '@zee-tool/engine/stage'
import { NotFoundError, fetchIndex, fetchObject, fetchText, saveBinary, saveObject, saveText, subscribe } from './workspace/client'
import { TabsProvider, basenameOf, useTabs, type ObjectState } from './state/tabs'
import { History, type HistoryResult } from './state/history'
import { isTypingTarget } from './keyboard'
import { Inventory, INVENTORY_WIDTH, type Connection } from './components/Inventory'
import { TabStrip, type TabStripItem } from './components/TabStrip'
import { CAMERA_PRESET_ORDER, Viewport } from './components/Viewport'
import { Drawer, type DrawerSection } from './components/Drawer'
import { TransformSection, type Transform } from './components/TransformSection'
import { MaterialSection, sameMaterials } from './components/MaterialSection'
import { RenderDialog } from './components/RenderDialog'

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

const IS_MAC = typeof navigator !== 'undefined' && navigator.platform.includes('Mac')

function HistoryButtons({ history, onUndo, onRedo }: { history: History; onUndo(): void; onRedo(): void }) {
  useSyncExternalStore(history.subscribe, history.getVersion)
  const undoLabel = `Undo${history.nextUndo ? ` ${history.nextUndo.label}` : ''} (${IS_MAC ? '⌘Z' : 'Ctrl+Z'})`
  const redoLabel = `Redo${history.nextRedo ? ` ${history.nextRedo.label}` : ''} (${IS_MAC ? '⇧⌘Z' : 'Ctrl+Y'})`
  const button =
    'grid size-6 place-items-center rounded-sm text-foreground hover:bg-panel-raised disabled:opacity-40 disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-accent'
  const icon = (d: string) => (
    <svg aria-hidden viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  )
  return (
    <Tooltip.Provider delay={500}>
      <div className="flex shrink-0 items-center gap-0.5 border-b border-border px-2 py-1">
        {[
          { id: 'undo', label: undoLabel, enabled: history.canUndo, click: onUndo, d: 'M6 3 3 6l3 3M3 6h6a4 4 0 0 1 0 8H7' },
          { id: 'redo', label: redoLabel, enabled: history.canRedo, click: onRedo, d: 'm10 3 3 3-3 3M13 6H7a4 4 0 0 0 0 8h2' },
        ].map((b) => (
          <Tooltip.Root key={b.id}>
            <Tooltip.Trigger
              data-testid={b.id}
              aria-label={b.label}
              disabled={!b.enabled}
              onClick={b.click}
              className={button}
            >
              {icon(b.d)}
            </Tooltip.Trigger>
            <Tooltip.Portal>
              <Tooltip.Positioner side="bottom" sideOffset={6}>
                <Tooltip.Popup className="rounded-sm bg-panel-raised px-2 py-1 text-[11px] text-foreground shadow-lg ring-1 ring-border">
                  {b.label}
                </Tooltip.Popup>
              </Tooltip.Positioner>
            </Tooltip.Portal>
          </Tooltip.Root>
        ))}
      </div>
    </Tooltip.Provider>
  )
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
  /** per path: the Stage's last MaterialReport and the active shader module's params */
  const [materialReports, setMaterialReports] = useState<
    Record<string, { report: MaterialReport; moduleParams: ParamDef[] | null }>
  >({})
  const workspaceEventCountRef = useRef(workspaceEventCount)
  workspaceEventCountRef.current = workspaceEventCount

  const stages = useRef(new Map<string, Stage>())
  /** paths with a TransformSection gesture in progress: their re-fetch waits for the gesture's end */
  const gestures = useRef(new Set<string>())
  /** last file this app saved per path, to tell our own write's echo from an outside edit */
  const lastSaved = useRef(new Map<string, ObjectFile>())
  /** per path: bumped per live applyMaterials, so a slower earlier report never overwrites a later one */
  const liveMaterialRequest = useRef(new Map<string, number>())
  const history = useRef<History | null>(null)
  history.current ??= new History({ read: fetchText, write: saveText })
  const [renderOpen, setRenderOpen] = useState(false)
  const renderOpenRef = useRef(false)
  renderOpenRef.current = renderOpen
  const [notice, setNotice] = useState<string | null>(null)
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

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
      setMaterialReports(({ [path]: _, ...rest }) => rest)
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

  const onReport = useCallback((path: string, report: MaterialReport) => {
    const moduleParams = stages.current.get(path)?.currentModuleParams() ?? null
    setMaterialReports((m) => ({ ...m, [path]: { report, moduleParams } }))
  }, [])

  /** Live material edit (drawer gesture): straight to the Stage, not the file. */
  const applyMaterialsLive = useCallback(
    (path: string, materials: MaterialSpec[]) => {
      const stage = stages.current.get(path)
      if (!stage) return
      const id = (liveMaterialRequest.current.get(path) ?? 0) + 1
      liveMaterialRequest.current.set(path, id)
      // Same module version as the Viewport's last apply, so a live edit never re-imports an older module.
      const opts = materials.some(isModuleMaterial) ? { moduleVersion: workspaceEventCountRef.current } : undefined
      stage
        .applyMaterials(materials, opts)
        .then(
          (r) => r,
          (err: unknown): MaterialReport => ({ warnings: [], error: err instanceof Error ? err.message : String(err) }),
        )
        .then((r) => {
          if (liveMaterialRequest.current.get(path) === id) onReport(path, r)
        })
    },
    [onReport],
  )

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

  const runHistory = useCallback(
    async (kind: 'undo' | 'redo') => {
      const h = history.current!
      let result: HistoryResult
      try {
        result = await (kind === 'undo' ? h.undo() : h.redo())
      } catch {
        return
      }
      if (result.status === 'skipped') {
        const name = basenameOf(result.entry.path)
        setNotice(`${kind === 'undo' ? 'Undo' : 'Redo'} skipped: ${name} changed outside Zee Tool`)
        clearTimeout(noticeTimer.current)
        noticeTimer.current = setTimeout(() => setNotice(null), 4000)
      } else if (result.status === 'applied') {
        const { path } = result.entry
        const text = kind === 'undo' ? result.entry.before : result.entry.after
        try {
          lastSaved.current.set(path, parseObjectFile(JSON.parse(text), path))
        } catch {
          lastSaved.current.delete(path)
        }
        setExternalChange((m) => ({ ...m, [path]: (m[path] ?? 0) + 1 }))
        if (stateRef.current.tabs.some((t) => t.path === path)) void loadObject(path)
      }
    },
    [loadObject],
  )
  useEffect(() => () => clearTimeout(noticeTimer.current), [])

  // Document-level shortcuts (Cmd/Ctrl+W lives in TabStrip).
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || isTypingTarget(e.target) || renderOpenRef.current) return
      const key = e.key.toLowerCase()
      if ((e.metaKey || e.ctrlKey) && key === 'z') {
        e.preventDefault()
        void runHistory(e.shiftKey ? 'redo' : 'undo')
        return
      }
      if (e.ctrlKey && !e.metaKey && key === 'y') {
        e.preventDefault()
        void runHistory('redo')
        return
      }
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
  }, [cameraPreset, toggleProjection, runHistory])

  /** Save an object file and record the edit in the undo history. */
  const commitObject = useCallback(
    (path: string, next: ObjectFile, label: string) => {
      const tab = stateRef.current.tabs.find((t) => t.path === path)
      if (tab?.object.status === 'ready') {
        history.current!.push({
          path,
          label,
          before: serializeObjectFile(tab.object.file),
          after: serializeObjectFile(next),
        })
      }
      dispatch({ type: 'set-object', path, object: { status: 'ready', file: next } })
      lastSaved.current.set(path, next)
      setSaveErrors(({ [path]: _, ...rest }) => rest)
      saveObject(path, next).catch((err: unknown) => {
        setSaveErrors((m) => ({ ...m, [path]: err instanceof Error ? err.message : String(err) }))
      })
    },
    [dispatch],
  )

  const commitTransform = useCallback(
    (path: string, transform: Transform, base?: ObjectFile) => {
      const tab = stateRef.current.tabs.find((t) => t.path === path)
      const current = base ?? (tab?.object.status === 'ready' ? tab.object.file : null)
      if (!current) return
      commitObject(path, { ...current, transform }, 'Transform')
    },
    [commitObject],
  )

  // The file changed on disk during a gesture: re-read it and show the disk values (disk wins).
  // Exception: when disk holds exactly what this app saved last, the event was the echo of our own
  // previous write (the watcher reports it ~100 ms later), so the gesture is kept and saved.
  const reloadTransform = useCallback(
    async (path: string, pending: Transform) => {
      const saved = lastSaved.current.get(path)
      const disk = await loadObject(path)
      if (disk && saved && sameTransform(disk.transform, saved.transform) && !sameTransform(disk.transform, pending)) {
        commitTransform(path, pending, disk)
      }
    },
    [commitTransform, loadObject],
  )

  const commitMaterials = useCallback(
    (path: string, materials: MaterialSpec[], base?: ObjectFile) => {
      const tab = stateRef.current.tabs.find((t) => t.path === path)
      const current = base ?? (tab?.object.status === 'ready' ? tab.object.file : null)
      if (!current) return
      commitObject(path, { ...current, materials }, 'Material')
    },
    [commitObject],
  )

  // Same rule as reloadTransform. When disk wins, the Stage still shows the gesture's live materials,
  // and the Viewport only re-applies when the file's materials change, so re-apply the disk ones here.
  const reloadMaterials = useCallback(
    async (path: string, pending: MaterialSpec[]) => {
      const saved = lastSaved.current.get(path)
      const disk = await loadObject(path)
      if (!disk) return
      if (saved && sameMaterials(disk.materials, saved.materials) && !sameMaterials(disk.materials, pending)) {
        commitMaterials(path, pending, disk)
      } else {
        applyMaterialsLive(path, disk.materials)
      }
    },
    [applyMaterialsLive, commitMaterials, loadObject],
  )

  const activeTab = state.tabs.find((t) => t.path === state.activePath) ?? null
  const renderable = activeTab?.object.status === 'ready' ? activeTab : null

  const renderActive = useCallback(async (preset: RenderPreset) => {
    const stage = stateRef.current.activePath ? stages.current.get(stateRef.current.activePath) : undefined
    if (!stage) throw new Error('The viewport for this object is not ready yet')
    return stage.renderImage(preset)
  }, [])

  const saveRender = useCallback(async (fileName: string, blob: Blob) => {
    const path = `renders/${fileName}`
    await saveBinary(path, blob)
    return path
  }, [])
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
    const materialState = materialReports[path]
    const objectWarnings = materialState?.report.warnings ?? []
    sections.push(
      {
        id: 'object',
        title: 'Object',
        render: () => (
          <>
            <dl className="grid grid-cols-[56px_1fr] gap-x-1 gap-y-1">
              <dt className="text-muted">Name</dt>
              <dd className="truncate">{file.name}</dd>
              <dt className="text-muted">ID</dt>
              <dd className="truncate font-mono text-[11px]">{file.id}</dd>
              <dt className="text-muted">Mesh</dt>
              <dd className="truncate">
                {file.mesh.kind === 'glb' ? file.mesh.src : file.mesh.kind === 'primitive' ? file.mesh.primitive : 'Procedural'}
              </dd>
            </dl>
            {objectWarnings.length > 0 && (
              <ul data-testid="object-warnings" className="mt-2 flex flex-col gap-0.5 text-[11px] text-muted">
                {objectWarnings.map((w, i) => (
                  <li key={i} className="break-words before:mr-1 before:text-danger before:content-['⚠']">
                    {w}
                  </li>
                ))}
              </ul>
            )}
          </>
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
      {
        id: 'material',
        title: 'Material',
        render: () => (
          <MaterialSection
            key={path}
            value={file.materials}
            moduleParams={materialState?.moduleParams ?? null}
            warnings={materialState?.report.warnings ?? []}
            error={materialState?.report.error ?? null}
            externalChange={externalChange[path] ?? 0}
            onChange={(m) => applyMaterialsLive(path, m)}
            onCommit={(m) => commitMaterials(path, m)}
            onReload={(pending) => void reloadMaterials(path, pending)}
            onGestureChange={(on) => (on ? gestures.current.add(path) : gestures.current.delete(path))}
          />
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
        <TabStrip
          tabs={tabItems}
          activeId={state.activePath}
          onSelect={selectTab}
          onClose={closeTab}
          actions={
            <button
              type="button"
              data-testid="render-open"
              disabled={!renderable}
              onClick={() => setRenderOpen(true)}
              className="h-6 rounded-sm px-2 text-foreground outline-none hover:bg-panel-raised focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-40 disabled:hover:bg-transparent"
            >
              Render…
            </button>
          }
        />
        <Viewport
          connection={connection}
          tabs={viewTabs}
          activePath={state.activePath}
          workspaceEventCount={workspaceEventCount}
          onStage={onStage}
          onReport={onReport}
          onCameraPreset={cameraPreset}
          onToggleProjection={toggleProjection}
        />
      </main>
      <Drawer
        header={
          <>
            <HistoryButtons
              history={history.current}
              onUndo={() => void runHistory('undo')}
              onRedo={() => void runHistory('redo')}
            />
            {notice && (
              <p role="status" data-testid="history-notice" className="border-b border-border px-3 py-1.5 text-[11px] text-muted">
                {notice}
              </p>
            )}
          </>
        }
        sections={sections}
        emptyMessage={
          activeTab?.object.status === 'error'
            ? 'This object has errors. Fix the file to edit it.'
            : activeTab
              ? 'Loading…'
              : undefined
        }
      />
      <RenderDialog
        open={renderOpen && renderable !== null}
        onOpenChange={setRenderOpen}
        objectId={renderable?.object.status === 'ready' ? renderable.object.file.id : ''}
        render={renderActive}
        save={saveRender}
      />
    </div>
  )
}
