import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  SCENE_FILE_SUFFIX,
  SchemaError,
  defaultSceneFile,
  isModuleMaterial,
  parseObjectFile,
  parseSceneFile,
  serializeObjectFile,
  serializeSceneFile,
  type ExportFormat,
  type MaterialSpec,
  type ObjectFile,
  type ObjectIndexEntry,
  type ParamDef,
  type RenderPreset,
  type VideoPreset,
  type SceneFile,
  type SceneIndexEntry,
  type WorkspaceEvent,
} from '@zee-tool/engine'
import type { CameraPreset, MaterialReport, SceneReport, Stage } from '@zee-tool/engine/stage'
import {
  NotFoundError,
  fetchConfig,
  fetchIndex,
  fetchObject,
  fetchScene,
  fetchText,
  objectBaseUrl,
  saveBinary,
  saveObject,
  saveScene,
  saveText,
  subscribe,
} from './workspace/client'
import { HOME_PATH, TabsProvider, basenameOf, fileStateOf, useTabs, type FileState, type OpenTab } from './state/tabs'
import { History, type HistoryResult } from './state/history'
import { isTypingTarget } from './keyboard'
import { Library, type Connection } from './components/Library'
import type { TabStripItem } from './components/TabStrip'
import { TopBar } from './components/TopBar'
import { CAMERA_PRESET_ORDER, Viewport } from './components/Viewport'
import { Inspector, type InspectorSection } from './components/Inspector'
import { PanelResizer } from './components/PanelResizer'
import { LayoutStore, PANEL_WIDTH, layoutShortcut, runLayoutShortcut, useLayout, type PanelId } from './state/layout'
import { useThumbnails } from './home/useThumbnails'
import { IconButton, IconMaximize, TooltipProvider, cx } from './ui'
import { TransformSection, type Transform } from './components/TransformSection'
import { MaterialSection, sameMaterials } from './components/MaterialSection'
import { CharacterPanel, newCharacterFile } from './components/CharacterPanel'
import { AnimationSection } from './components/AnimationSection'
import { DeformerSection } from './components/DeformerSection'
import type { ObjectSectionProps } from './components/objectSections'
import { RenderDialog } from './components/RenderDialog'
import { ConfigBanner } from './components/ConfigBanner'
import type { ConfigResponse } from './extend/loadConfig'
import { bannerMessages } from './extend/presets'
import { ExportDialog, type ExportRequestOptions } from './components/ExportDialog'
import { sameScene, toKebabId, uniqueId, useSceneTab, type SceneTabApi } from './scene/useSceneTab'
import { sceneSections, type SceneSectionProps } from './scene/sections'
import { TimelinePanel } from './scene/TimelinePanel'
import { HomeView } from './home/HomeView'

export function App() {
  return (
    <TabsProvider>
      <Shell />
    </TabsProvider>
  )
}

function toErrorState(err: unknown): FileState<never> {
  const message = err instanceof Error ? err.message : String(err)
  if (err instanceof SchemaError) return { status: 'error', kind: 'schema', message }
  if (err instanceof NotFoundError) return { status: 'error', kind: 'not-found', message }
  return { status: 'error', kind: 'other', message }
}

function sameTransform(a: Transform, b: Transform): boolean {
  return (['position', 'rotation', 'scale'] as const).every((g) => a[g].every((v, i) => v === b[g][i]))
}

/** A file as this app last saved it (`lastSaved`) or as a tab holds it. */
type SavedFile = { kind: 'object'; file: ObjectFile } | { kind: 'scene'; file: SceneFile }

function serializeFile(f: SavedFile): string {
  return f.kind === 'object' ? serializeObjectFile(f.file) : serializeSceneFile(f.file)
}

function parseFile(path: string, text: string): SavedFile {
  const json: unknown = JSON.parse(text)
  return isScenePath(path) ? { kind: 'scene', file: parseSceneFile(json, path) } : { kind: 'object', file: parseObjectFile(json, path) }
}

function readyFile(tab: OpenTab | undefined): SavedFile | null {
  if (tab?.kind === 'object' && tab.object.status === 'ready') return { kind: 'object', file: tab.object.file }
  if (tab?.kind === 'scene' && tab.scene.status === 'ready') return { kind: 'scene', file: tab.scene.file }
  return null
}

function isScenePath(path: string): boolean {
  return path.endsWith(SCENE_FILE_SUFFIX)
}

function Shell() {
  const { state, dispatch } = useTabs()
  const stateRef = useRef(state)
  stateRef.current = state

  const [connection, setConnection] = useState<Connection>('loading')
  const [entries, setEntries] = useState<ObjectIndexEntry[]>([])
  const [scenes, setScenes] = useState<SceneIndexEntry[]>([])
  const layoutStore = useRef<LayoutStore | null>(null)
  layoutStore.current ??= new LayoutStore()
  const layout = useLayout(layoutStore.current)
  const [workspaceEventCount, setWorkspaceEventCount] = useState(0)
  /** per path: bumped on every object-changed / scene-changed event (TransformSection's `externalChange`) */
  const [externalChange, setExternalChange] = useState<Record<string, number>>({})
  const [saveErrors, setSaveErrors] = useState<Record<string, string>>({})
  /** per path: the Stage's last MaterialReport and the active shader module's params */
  const [materialReports, setMaterialReports] = useState<
    Record<string, { report: MaterialReport; moduleParams: ParamDef[] | null }>
  >({})
  /** per scene path: the Stage's last SceneReport */
  const [sceneReports, setSceneReports] = useState<Record<string, SceneReport>>({})
  /** bumped on every object-changed / object-removed event, so scene tabs re-load their instances */
  const [objectEventCount, setObjectEventCount] = useState(0)
  /** bumped on every model-changed event (a `*.model.js` module changed): model-built object tabs rebuild */
  const [modelEventCount, setModelEventCount] = useState(0)
  /** the Stages as state, so the active scene tab can subscribe to its Stage's events */
  const [stageMap, setStageMap] = useState<Record<string, Stage>>({})
  const workspaceEventCountRef = useRef(workspaceEventCount)
  workspaceEventCountRef.current = workspaceEventCount

  const stages = useRef(new Map<string, Stage>())
  /** paths with a drawer or gizmo gesture in progress: their re-fetch waits for the gesture's end */
  const gestures = useRef(new Set<string>())
  /** last file this app saved per path, to tell our own write's echo from an outside edit */
  const lastSaved = useRef(new Map<string, SavedFile>())
  /** per path: bumped per live applyMaterials, so a slower earlier report never overwrites a later one */
  const liveMaterialRequest = useRef(new Map<string, number>())
  const history = useRef<History | null>(null)
  history.current ??= new History({ read: fetchText, write: saveText })
  /** Element over the viewport area that the Material section's node view is portaled into. */
  const [nodeViewHost, setNodeViewHost] = useState<HTMLDivElement | null>(null)
  const [renderOpen, setRenderOpen] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const renderOpenRef = useRef(false)
  renderOpenRef.current = renderOpen
  const exportOpenRef = useRef(false)
  exportOpenRef.current = exportOpen
  const [notice, setNotice] = useState<string | null>(null)
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  /** `zee.config.ts` as the dev server validated it; null until fetched (or without a dev server). */
  const [workspaceConfig, setWorkspaceConfig] = useState<ConfigResponse | null>(null)
  const configMessages = useMemo(() => bannerMessages(workspaceConfig), [workspaceConfig])

  const refreshConfig = useCallback(async () => {
    try {
      setWorkspaceConfig(await fetchConfig())
    } catch {
      // No /__zee API: keep the defaults.
    }
  }, [])

  const refreshIndex = useCallback(async () => {
    try {
      const index = await fetchIndex()
      setEntries(index.objects)
      setScenes(index.scenes ?? [])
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

  const loadScene = useCallback(
    async (path: string): Promise<SceneFile | null> => {
      try {
        const file = await fetchScene(path)
        dispatch({ type: 'set-scene', path, scene: { status: 'ready', file } })
        return file
      } catch (err) {
        dispatch({ type: 'set-scene', path, scene: toErrorState(err) })
        return null
      }
    },
    [dispatch],
  )

  const loadFile = useCallback(
    (path: string): Promise<ObjectFile | SceneFile | null> => (isScenePath(path) ? loadScene(path) : loadObject(path)),
    [loadObject, loadScene],
  )

  const closeTab = useCallback(
    (path: string) => {
      gestures.current.delete(path)
      setMaterialReports(({ [path]: _, ...rest }) => rest)
      setSceneReports(({ [path]: _, ...rest }) => rest)
      dispatch({ type: 'close', path })
    },
    [dispatch],
  )

  useEffect(() => {
    void refreshIndex()
    void refreshConfig()
  }, [refreshIndex, refreshConfig])

  useEffect(
    () =>
      subscribe((event: WorkspaceEvent) => {
        setWorkspaceEventCount((n) => n + 1)
        void refreshIndex()
        if (event.type === 'index-changed') void refreshConfig()
        if (event.type === 'object-changed' || event.type === 'object-removed') setObjectEventCount((n) => n + 1)
        if (event.type === 'model-changed') setModelEventCount((n) => n + 1)
        if (event.type === 'object-removed' || event.type === 'scene-removed') {
          closeTab(event.path)
          return
        }
        if (event.type !== 'object-changed' && event.type !== 'scene-changed') return
        const { path } = event
        if (!stateRef.current.tabs.some((t) => t.path === path)) return
        setExternalChange((m) => ({ ...m, [path]: (m[path] ?? 0) + 1 }))
        if (!gestures.current.has(path)) void loadFile(path)
      }),
    [closeTab, loadFile, refreshIndex, refreshConfig],
  )

  const openObject = useCallback(
    (path: string) => {
      const isOpen = stateRef.current.tabs.some((t) => t.path === path)
      dispatch({ type: 'open', path })
      if (!isOpen) void loadObject(path)
    },
    [dispatch, loadObject],
  )

  const openScene = useCallback(
    (path: string) => {
      const isOpen = stateRef.current.tabs.some((t) => t.path === path)
      dispatch({ type: 'open', path, kind: 'scene' })
      if (!isOpen) void loadScene(path)
    },
    [dispatch, loadScene],
  )

  const selectTab = useCallback((path: string) => dispatch({ type: 'activate', path }), [dispatch])

  const onStage = useCallback((path: string, stage: Stage | null) => {
    if (stage) stages.current.set(path, stage)
    else stages.current.delete(path)
    setStageMap(({ [path]: _, ...rest }) => (stage ? { ...rest, [path]: stage } : rest))
  }, [])

  const onSceneReport = useCallback((path: string, report: SceneReport) => {
    setSceneReports((m) => ({ ...m, [path]: report }))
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

  /** The active scene tab's editing API (set below; read by callbacks defined before it). */
  const sceneRef = useRef<SceneTabApi | null>(null)

  const toggleProjection = useCallback(() => {
    const active = stateRef.current.tabs.find((t) => t.path === stateRef.current.activePath)
    if (!active || fileStateOf(active).status === 'error') return
    if (active.kind === 'scene') {
      // A scene's projection is its camera's, stored in the file (the Stage applies it from there).
      const file = sceneRef.current?.file
      if (!file) return
      const projection = file.camera.projection === 'perspective' ? 'orthographic' : 'perspective'
      sceneRef.current!.commit({ ...file, camera: { ...file.camera, projection } }, 'Projection')
      return
    }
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
          lastSaved.current.set(path, parseFile(path, text))
        } catch {
          lastSaved.current.delete(path)
        }
        setExternalChange((m) => ({ ...m, [path]: (m[path] ?? 0) + 1 }))
        if (stateRef.current.tabs.some((t) => t.path === path)) void loadFile(path)
      }
    },
    [loadFile],
  )
  useEffect(() => () => clearTimeout(noticeTimer.current), [])

  // Document-level shortcuts (Cmd/Ctrl+W lives in TabStrip).
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || isTypingTarget(e.target) || renderOpenRef.current || exportOpenRef.current) return
      const key = e.key.toLowerCase()
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && !e.altKey && key === 'h') {
        e.preventDefault()
        dispatch({ type: 'activate', path: HOME_PATH })
        return
      }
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
      const shortcut = layoutShortcut(e)
      if (shortcut) {
        e.preventDefault()
        runLayoutShortcut(layoutStore.current!, shortcut)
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
  }, [cameraPreset, toggleProjection, runHistory, dispatch])

  /**
   * Save an object or scene file and record the edit in the undo history (`before` is `base` when
   * given, else the tab's file). `lastSaved` remembers it, so the watcher's echo of this write is not
   * mistaken for an outside edit at the end of a gesture.
   */
  const commitFile = useCallback(
    (path: string, next: SavedFile, label: string, base?: SavedFile) => {
      const before = base ?? readyFile(stateRef.current.tabs.find((t) => t.path === path))
      if (before && before.kind === next.kind) {
        history.current!.push({ path, label, before: serializeFile(before), after: serializeFile(next) })
      }
      if (next.kind === 'object') dispatch({ type: 'set-object', path, object: { status: 'ready', file: next.file } })
      else dispatch({ type: 'set-scene', path, scene: { status: 'ready', file: next.file } })
      lastSaved.current.set(path, next)
      setSaveErrors(({ [path]: _, ...rest }) => rest)
      const save = next.kind === 'object' ? saveObject(path, next.file) : saveScene(path, next.file)
      save.catch((err: unknown) => {
        setSaveErrors((m) => ({ ...m, [path]: err instanceof Error ? err.message : String(err) }))
      })
    },
    [dispatch],
  )

  /** Save an object file and record the edit in the undo history. */
  const commitObject = useCallback(
    (path: string, next: ObjectFile, label: string) => commitFile(path, { kind: 'object', file: next }, label),
    [commitFile],
  )

  /** Save a scene file and record the edit in the undo history. */
  const commitScene = useCallback(
    (path: string, next: SceneFile, label: string, base?: SceneFile) =>
      commitFile(path, { kind: 'scene', file: next }, label, base && { kind: 'scene', file: base }),
    [commitFile],
  )

  // A scene gesture ended after a scene-changed event: re-read the file (disk wins), unless disk
  // holds exactly what this app saved last (the watcher's echo of our own write), in which case the
  // gesture's result is saved on top of it, as reloadTransform does for objects.
  const reloadScene = useCallback(
    async (path: string, pending: SceneFile | null, label: string) => {
      const saved = lastSaved.current.get(path)
      const disk = await loadScene(path)
      if (!disk || !pending || saved?.kind !== 'scene') return
      if (sameScene(disk, saved.file) && !sameScene(disk, pending)) commitScene(path, pending, label, disk)
    },
    [commitScene, loadScene],
  )

  const onSceneGesture = useCallback((path: string, active: boolean) => {
    if (active) gestures.current.add(path)
    else gestures.current.delete(path)
  }, [])

  const savedObject = (path: string): ObjectFile | undefined => {
    const saved = lastSaved.current.get(path)
    return saved?.kind === 'object' ? saved.file : undefined
  }

  const commitTransform = useCallback(
    (path: string, transform: Transform, base?: ObjectFile) => {
      const tab = stateRef.current.tabs.find((t) => t.path === path)
      const current = base ?? (tab?.kind === 'object' && tab.object.status === 'ready' ? tab.object.file : null)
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
      const saved = savedObject(path)
      const disk = await loadObject(path)
      if (disk && saved && sameTransform(disk.transform, saved.transform) && !sameTransform(disk.transform, pending)) {
        commitTransform(path, pending, disk)
      }
    },
    [commitTransform, loadObject],
  )

  const commitMaterials = useCallback(
    (path: string, materials: MaterialSpec[], base?: ObjectFile, label = 'Material') => {
      const tab = stateRef.current.tabs.find((t) => t.path === path)
      const current = base ?? (tab?.kind === 'object' && tab.object.status === 'ready' ? tab.object.file : null)
      if (!current) return
      commitObject(path, { ...current, materials }, label)
    },
    [commitObject],
  )

  // Same rule as reloadTransform. When disk wins, the Stage still shows the gesture's live materials,
  // and the Viewport only re-applies when the file's materials change, so re-apply the disk ones here.
  const reloadMaterials = useCallback(
    async (path: string, pending: MaterialSpec[]) => {
      const saved = savedObject(path)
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

  // Same rule as reloadTransform, for the whole-file edits of the Character, Animation and Deformers sections.
  const reloadObjectFile = useCallback(
    async (path: string, pending: ObjectFile, label: string) => {
      const saved = savedObject(path)
      const disk = await loadObject(path)
      if (!disk || !saved) return
      const text = serializeObjectFile(disk)
      if (text === serializeObjectFile(saved) && text !== serializeObjectFile(pending)) {
        commitFile(path, { kind: 'object', file: pending }, label, { kind: 'object', file: disk })
      }
    },
    [commitFile, loadObject],
  )

  const activeTab = state.tabs.find((t) => t.path === state.activePath) ?? null
  const activeFile = readyFile(activeTab ?? undefined)
  const renderable = activeFile !== null

  const sceneTab = activeTab?.kind === 'scene' ? activeTab : null
  const scene = useSceneTab({
    path: sceneTab?.path ?? null,
    file: sceneTab?.scene.status === 'ready' ? sceneTab.scene.file : null,
    stage: sceneTab ? (stageMap[sceneTab.path] ?? null) : null,
    externalChange: sceneTab ? (externalChange[sceneTab.path] ?? 0) : 0,
    commit: commitScene,
    reload: (path, pending, label) => void reloadScene(path, pending, label),
    onGestureChange: onSceneGesture,
    keyboard: !renderOpen && !exportOpen,
  })
  sceneRef.current = scene

  const createScene = useCallback(
    async (name: string) => {
      const taken = scenes.flatMap((e) => (e.id ? [e.id, basenameOf(e.path)] : [basenameOf(e.path)]))
      const id = uniqueId(toKebabId(name), taken)
      const path = `scenes/${id}${SCENE_FILE_SUFFIX}`
      const file = defaultSceneFile(id, name)
      await saveText(path, serializeSceneFile(file))
      lastSaved.current.set(path, { kind: 'scene', file })
      dispatch({ type: 'open', path, kind: 'scene' })
      dispatch({ type: 'set-scene', path, scene: { status: 'ready', file } })
      void refreshIndex()
    },
    [dispatch, refreshIndex, scenes],
  )

  const createCharacter = useCallback(
    async (name: string) => {
      const taken = entries.flatMap((e) => (e.id ? [e.id, basenameOf(e.path)] : [basenameOf(e.path)]))
      const id = uniqueId(toKebabId(name, 'character'), taken)
      const path = `objects/${id}.object.json`
      const file = newCharacterFile(id, name)
      await saveText(path, serializeObjectFile(file))
      lastSaved.current.set(path, { kind: 'object', file })
      dispatch({ type: 'open', path })
      dispatch({ type: 'set-object', path, object: { status: 'ready', file } })
      void refreshIndex()
    },
    [dispatch, entries, refreshIndex],
  )

  const renderActive = useCallback(async (preset: RenderPreset) => {
    const stage = stateRef.current.activePath ? stages.current.get(stateRef.current.activePath) : undefined
    if (!stage) throw new Error('The viewport for this object is not ready yet')
    return stage.renderImage(preset)
  }, [])

  const renderActiveVideo = useCallback(
    async (preset: VideoPreset, opts: { onProgress?(done: number, total: number): void; signal?: AbortSignal }) => {
      const stage = stateRef.current.activePath ? stages.current.get(stateRef.current.activePath) : undefined
      if (!stage) throw new Error('The viewport for this scene is not ready yet')
      return stage.renderVideo(preset, opts)
    },
    [],
  )

  const exportActive = useCallback(async (format: ExportFormat, opts: ExportRequestOptions) => {
    const stage = stateRef.current.activePath ? stages.current.get(stateRef.current.activePath) : undefined
    if (!stage) throw new Error('The viewport for this object is not ready yet')
    // animations undefined = the Stage's own clips; [] = none
    return stage.exportCurrent(format, { optimize: opts.optimize, animations: opts.animations ? undefined : [] })
  }, [])

  const saveExport = useCallback(async (fileName: string, blob: Blob) => {
    const path = `exports/${fileName}`
    await saveBinary(path, blob)
    return path
  }, [])

  const saveRender = useCallback(async (fileName: string, blob: Blob) => {
    const path = `renders/${fileName}`
    await saveBinary(path, blob)
    return path
  }, [])
  const namesByPath = useMemo(
    () => new Map([...entries, ...scenes].map((e) => [e.path, e.name])),
    [entries, scenes],
  )

  // A file that fails to parse reports its precise error in the index (e.g. the JSON parser's
  // position); show that text in the tab rather than the client's generic SchemaError.
  const viewTabs = useMemo(() => {
    const indexErrors = new Map(
      [...entries, ...scenes].filter((e) => e.error !== null).map((e) => [e.path, e.error!]),
    )
    return state.tabs.map((t): OpenTab => {
      const indexError = indexErrors.get(t.path)
      const fs = fileStateOf(t)
      if (fs.status !== 'error' || fs.kind !== 'schema' || !indexError) return t
      const withMessage = { ...fs, message: indexError }
      return t.kind === 'object' ? { ...t, object: withMessage } : { ...t, scene: withMessage }
    })
  }, [state.tabs, entries, scenes])

  const tabItems: TabStripItem[] = state.tabs.map((t) => {
    const fs = fileStateOf(t)
    return {
      id: t.path,
      title: (fs.status === 'ready' ? fs.file.name : null) ?? namesByPath.get(t.path) ?? basenameOf(t.path),
      error: fs.status === 'error',
    }
  })

  const sections: InspectorSection[] = []
  if (activeTab?.kind === 'scene' && scene.file) {
    const sectionProps: SceneSectionProps = {
      scenePath: activeTab.path,
      file: scene.file,
      selected: scene.selected,
      report: sceneReports[activeTab.path] ?? null,
      stage: stageMap[activeTab.path] ?? null,
      onChange: scene.change,
      onCommit: scene.commit,
      onReload: scene.reload,
      externalChange: externalChange[activeTab.path] ?? 0,
    }
    for (const { id, title, Component } of sceneSections) {
      sections.push({ id, title, render: () => <Component {...sectionProps} /> })
    }
  }
  if (activeTab?.kind === 'object' && activeTab.object.status === 'ready') {
    const { path } = activeTab
    const file = activeTab.object.file
    const saveError = saveErrors[path]
    const materialState = materialReports[path]
    // Rig problems (RF4) are listed with the mesh and material warnings.
    const objectWarnings = [...(materialState?.report.warnings ?? []), ...(materialState?.report.problems ?? [])]
    const objectProps: ObjectSectionProps = {
      file,
      externalChange: externalChange[path] ?? 0,
      onCommit: (next, label) => commitObject(path, next, label),
      onReload: (pending, label) => void reloadObjectFile(path, pending, label),
      onLive: (next) => void stages.current.get(path)?.setObject(next, objectBaseUrl(path), { keepCamera: true }).catch(() => {}),
      onGestureChange: (on) => (on ? gestures.current.add(path) : gestures.current.delete(path)),
    }
    if (file.mesh.kind === 'character') {
      sections.push({ id: 'character', title: 'Character', render: () => <CharacterPanel key={path} {...objectProps} /> })
    }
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
                {file.mesh.kind === 'glb'
                  ? file.mesh.src
                  : file.mesh.kind === 'primitive'
                    ? file.mesh.primitive
                    : file.mesh.kind === 'character'
                      ? `Character (${file.mesh.style})`
                      : file.mesh.kind === 'model'
                        ? file.mesh.module
                        : 'Procedural'}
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
            errorNodeId={materialState?.report.errorNodeId ?? null}
            nodeViewHost={nodeViewHost}
            customPresets={workspaceConfig?.config.presets?.materials}
            externalChange={externalChange[path] ?? 0}
            onChange={(m) => applyMaterialsLive(path, m)}
            onCommit={(m, label) => commitMaterials(path, m, undefined, label)}
            onReload={(pending) => void reloadMaterials(path, pending)}
            onGestureChange={(on) => (on ? gestures.current.add(path) : gestures.current.delete(path))}
          />
        ),
      },
      {
        id: 'animation',
        title: 'Animation',
        render: () => <AnimationSection key={path} {...objectProps} stage={stageMap[path] ?? null} glbClips={stageMap[path]?.glbClipNames() ?? []} />,
      },
      { id: 'deformers', title: 'Deformers', render: () => <DeformerSection key={path} {...objectProps} /> },
    )
  }

  const store = layoutStore.current
  const isHome = state.activePath === HOME_PATH
  const thumbnails = useThumbnails({ connection, entries, scenes })
  const showLibrary = !layout.hidden && !layout.library.collapsed
  const showInspector = !layout.hidden && !layout.inspector.collapsed && !isHome
  const activeTitle = activeTab ? (tabItems.find((t) => t.id === activeTab.path)?.title ?? basenameOf(activeTab.path)) : undefined
  const activeKind =
    activeTab?.kind === 'scene'
      ? 'Scene'
      : activeTab?.object.status === 'ready' && activeTab.object.file.mesh.kind === 'character'
        ? 'Character'
        : activeTab?.object.status === 'ready' && activeTab.object.file.mesh.kind === 'model'
          ? 'Illustration'
          : activeTab
            ? 'Object'
            : undefined

  useEffect(() => {
    document.documentElement.dataset.theme = layout.theme
  }, [layout.theme])

  const column = (panel: PanelId, label: string, edge: 'start' | 'end', body: ReactNode) => (
    <div style={{ width: layout[panel].width }} className="relative flex h-full shrink-0 flex-col" data-testid={`${panel}-column`}>
      {body}
      <PanelResizer
        label={label}
        edge={edge}
        width={layout[panel].width}
        min={PANEL_WIDTH[panel].min}
        max={PANEL_WIDTH[panel].max}
        onWidthChange={(w) => store.setWidth(panel, w)}
        onReset={() => store.resetWidth(panel)}
      />
    </div>
  )

  return (
    <TooltipProvider>
    <div className="flex h-full w-full flex-col overflow-hidden bg-chrome font-sans text-body text-fg" data-ui-hidden={layout.hidden || undefined}>
      {!layout.hidden && (
        <TopBar
          pinned={{ id: HOME_PATH, title: 'Home' }}
          tabs={tabItems}
          activeId={state.activePath}
          onSelect={selectTab}
          onClose={closeTab}
          history={history.current}
          onUndo={() => void runHistory('undo')}
          onRedo={() => void runHistory('redo')}
          canRender={renderable}
          onRender={() => setRenderOpen(true)}
          onExport={() => setExportOpen(true)}
          libraryCollapsed={layout.library.collapsed}
          inspectorCollapsed={layout.inspector.collapsed}
          onToggleLibrary={() => store.toggleCollapsed('library')}
          onToggleInspector={() => store.toggleCollapsed('inspector')}
          theme={layout.theme}
          onTheme={(t) => store.setTheme(t)}
        />
      )}
      <div className={cx('flex min-h-0 flex-1', layout.hidden ? 'p-2' : 'pr-2 pb-2', !layout.hidden && !showLibrary && 'pl-2')}>
        {showLibrary &&
          column(
            'library',
            'Resize library',
            'end',
            <Library
              connection={connection}
              entries={entries}
              scenes={scenes}
              selectedPath={state.activePath}
              thumbs={thumbnails.thumbs}
              onOpen={openObject}
              onOpenScene={openScene}
              onNewScene={createScene}
              onNewCharacter={createCharacter}
              canAddToScene={scene.file !== null}
              onAddToScene={(entry) => scene.addInstance(entry.path, entry.id ?? basenameOf(entry.path))}
            />,
          )}
        <main className="relative flex min-w-0 flex-1 flex-col gap-2">
          <ConfigBanner messages={configMessages} />
          <div
            data-testid="canvas-card"
            className="relative min-h-0 flex-1 overflow-hidden rounded-card bg-card shadow-card ring-1 ring-line"
          >
            <Viewport
              connection={connection}
              tabs={viewTabs}
              activePath={state.activePath}
              workspaceEventCount={workspaceEventCount}
              onStage={onStage}
              onReport={onReport}
              onCameraPreset={cameraPreset}
              onToggleProjection={toggleProjection}
              objectEventCount={objectEventCount}
              modelEventCount={modelEventCount}
              onSceneReport={onSceneReport}
              scene={{ selected: scene.selected, gizmoMode: scene.gizmoMode, onGizmoMode: scene.setGizmoMode }}
              grid={layout.grid}
              quality={layout.quality}
              onQuality={(q) => store.setQuality(q)}
              keyboard={!renderOpen && !exportOpen}
            />
            <HomeView
              connection={connection}
              entries={entries}
              scenes={scenes}
              active={isHome}
              shared={thumbnails}
              onOpenObject={openObject}
              onOpenScene={openScene}
              onNewScene={createScene}
              onNewCharacter={createCharacter}
            />
            {layout.hidden && (
              <IconButton
                variant="secondary"
                size="sm"
                data-testid="show-interface"
                label="Show interface"
                shortcut={[navigator.platform.includes('Mac') ? '⌘' : 'Ctrl', '.']}
                tooltipSide="left"
                onClick={() => store.setHidden(false)}
                icon={<IconMaximize size={14} />}
                className="absolute top-3 right-24 z-20"
              />
            )}
          </div>
          {activeTab?.kind === 'scene' && scene.file && (
            <div className="shrink-0 overflow-hidden rounded-card bg-card shadow-card ring-1 ring-line">
              <TimelinePanel
                file={scene.file}
                stage={stageMap[activeTab.path] ?? null}
                selected={scene.selected}
                onCommit={scene.commit}
              />
            </div>
          )}
          <div ref={setNodeViewHost} className="contents" />
        </main>
        {showInspector &&
          column(
            'inspector',
            'Resize inspector',
            'start',
            <Inspector
              title={activeTitle}
              subtitle={activeKind}
              notices={
                <>
                  {notice && (
                    <p role="status" data-testid="history-notice" className="mx-3 mb-2 rounded-control bg-warning-soft px-3 py-2 text-label text-warning">
                      {notice}
                    </p>
                  )}
                  {activeTab?.kind === 'scene' && saveErrors[activeTab.path] && (
                    <p role="alert" data-testid="save-error" className="mx-3 mb-2 rounded-control bg-danger-soft px-3 py-2 text-label text-danger">
                      Could not save: {saveErrors[activeTab.path]}
                    </p>
                  )}
                </>
              }
              sections={sections}
              emptyMessage={
                activeTab && fileStateOf(activeTab).status === 'error'
                  ? `This ${activeTab.kind} has errors. Fix the file to edit it.`
                  : activeTab
                    ? 'Loading…'
                    : undefined
              }
            />,
          )}
      </div>
      <ExportDialog
        open={exportOpen && renderable}
        onOpenChange={setExportOpen}
        objectId={activeFile?.file.id ?? ''}
        exportObject={exportActive}
        save={saveExport}
      />
      <RenderDialog
        open={renderOpen && renderable}
        onOpenChange={setRenderOpen}
        objectId={activeFile?.file.id ?? ''}
        render={renderActive}
        save={saveRender}
        scene={sceneTab?.scene.status === 'ready' ? sceneTab.scene.file.timeline : null}
        renderVideo={renderActiveVideo}
        extraRenderPresets={workspaceConfig?.config.presets?.render}
        extraVideoPresets={workspaceConfig?.config.presets?.video}
        onEditTimeline={() => {
          setRenderOpen(false)
          window.dispatchEvent(new Event('zee:focus-timeline'))
        }}
      />
    </div>
    </TooltipProvider>
  )
}
