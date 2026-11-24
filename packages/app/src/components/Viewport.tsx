import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Tooltip } from '@base-ui/react/tooltip'
import {
  CAMERA_PRESETS,
  MeshLoadError,
  Stage,
  type CameraPreset,
  type MaterialReport,
  type Projection,
  type SceneReport,
} from '@zee-tool/engine/stage'
import { setObjectOptions } from './viewportFraming'
import { isModuleMaterial, type ObjectFile } from '@zee-tool/engine'
import { objectBaseUrl } from '../workspace/client'
import { fileStateOf, type ObjectState, type ObjectTab, type OpenTab } from '../state/tabs'
import { SceneViewport } from '../scene/SceneViewport'
import type { GizmoMode } from '../scene/useSceneTab'
import type { Connection } from './Inventory'
import { StatusBadge } from './StatusBadge'

/** `1`–`7` map to the presets in this order. */
export const CAMERA_PRESET_ORDER = Object.keys(CAMERA_PRESETS) as CameraPreset[]
const PRESET_LABEL: Record<CameraPreset, string> = {
  front: 'Front',
  back: 'Back',
  left: 'Left',
  right: 'Right',
  top: 'Top',
  bottom: 'Bottom',
  iso: 'Iso',
}

/** How long an inactive tab keeps its Stage (stopped) before releasing GPU resources. */
export const INACTIVE_DISPOSE_MS = 60_000

// Lives in the client so SceneViewport can use it without importing this module back.
export { objectBaseUrl }

function basename(src: string): string {
  return src.split(/[\\/]/).pop() || src
}

export interface ViewportProps {
  connection: Connection
  tabs: OpenTab[]
  activePath: string | null
  /** Bumped on every WorkspaceEvent; a tab whose GLB was missing retries `setObject` when it changes. */
  workspaceEventCount: number
  /** Registry hook so the app can reach a tab's Stage (keyboard, transform edits). */
  onStage(path: string, stage: Stage | null): void
  /** Called after every `setObject` / `applyMaterials` this viewport runs, with the Stage's report. */
  onReport(path: string, report: MaterialReport): void
  onCameraPreset(preset: CameraPreset): void
  onToggleProjection(): void
  /** Bumped on every object-changed / object-removed event (scene tabs re-load their instances). */
  objectEventCount: number
  /** Bumped on every model-changed event: object tabs built from a `*.model.js` module rebuild the mesh. */
  modelEventCount?: number
  /** Called after every `setScene` a scene tab runs, with the Stage's report. */
  onSceneReport(path: string, report: SceneReport): void
  /** The active scene tab's selection and gizmo mode. */
  scene: { selected: string | null; gizmoMode: GizmoMode; onGizmoMode(mode: GizmoMode): void }
}

export function Viewport(props: ViewportProps) {
  const { connection, tabs, activePath } = props
  const [stages, setStages] = useState<Record<string, Stage>>({})
  const onStageRef = useRef(props.onStage)
  onStageRef.current = props.onStage
  const onReportRef = useRef(props.onReport)
  onReportRef.current = props.onReport
  const report = useRef((path: string, r: MaterialReport) => onReportRef.current(path, r)).current
  const onSceneReportRef = useRef(props.onSceneReport)
  onSceneReportRef.current = props.onSceneReport
  const sceneReport = useRef((path: string, r: SceneReport) => onSceneReportRef.current(path, r)).current

  const register = useRef((path: string, stage: Stage | null) => {
    setStages((s) => {
      const { [path]: _, ...rest } = s
      return stage ? { ...rest, [path]: stage } : rest
    })
    onStageRef.current(path, stage)
  }).current

  const active = tabs.find((t) => t.path === activePath) ?? null
  const activeStage = active ? (stages[active.path] ?? null) : null

  return (
    <div className="relative min-h-0 flex-1 overflow-hidden bg-background">
      {tabs.map((tab) =>
        tab.kind === 'scene' ? (
          <SceneViewport
            key={tab.path}
            tab={tab}
            active={tab.path === activePath}
            objectEventCount={props.objectEventCount}
            register={register}
            onReport={sceneReport}
            selected={tab.path === activePath ? props.scene.selected : null}
            gizmoMode={props.scene.gizmoMode}
            onGizmoMode={props.scene.onGizmoMode}
          />
        ) : (
          <TabViewport
            key={tab.path}
            tab={tab}
            active={tab.path === activePath}
            workspaceEventCount={props.workspaceEventCount}
            modelEventCount={props.modelEventCount ?? 0}
            register={register}
            report={report}
          />
        ),
      )}

      {!active && <EmptyState connection={connection} />}

      {active && fileStateOf(active).status !== 'error' && (
        <CameraToolbar
          disabled={!activeStage}
          projection={
            active.kind === 'scene' && active.scene.status === 'ready' ? active.scene.file.camera.projection : active.projection
          }
          onPreset={props.onCameraPreset}
          onToggleProjection={props.onToggleProjection}
        />
      )}
    </div>
  )
}

function EmptyState({ connection }: { connection: Connection }) {
  if (connection === 'loading') {
    return <Centered><span className="text-muted">Connecting to workspace…</span></Centered>
  }
  if (connection === 'disconnected') {
    return (
      <Centered>
        <p data-testid="workspace-disconnected" className="max-w-sm text-center text-muted">
          No workspace connected. Run <code className="font-mono text-foreground">npx zee-tool dev</code> from a
          folder with a zee/ workspace.
        </p>
      </Centered>
    )
  }
  return (
    <Centered>
      <p className="text-muted">Select a scene or an object in the inventory to open it.</p>
    </Centered>
  )
}

function Centered({ children }: { children: ReactNode }) {
  return <div className="pointer-events-none absolute inset-0 grid place-items-center p-6">{children}</div>
}

interface TabViewportProps {
  tab: ObjectTab
  active: boolean
  workspaceEventCount: number
  modelEventCount: number
  register(path: string, stage: Stage | null): void
  report(path: string, report: MaterialReport): void
}

/**
 * One tab's viewport. Owns one Stage, created on a fresh canvas after mount. Active: `start()`.
 * Inactive: `stop()` at once, `dispose()` after 60 s (cleared if reactivated; a disposed tab gets a
 * new canvas and Stage when it becomes active again). Tabs whose file failed to parse get no canvas.
 */
function TabViewport({ tab, active, workspaceEventCount, modelEventCount, register, report }: TabViewportProps) {
  const { path, object, projection } = tab
  const hostRef = useRef<HTMLDivElement>(null)
  const [stage, setStage] = useState<Stage | null>(null)
  const [released, setReleased] = useState(false)
  const [stageError, setStageError] = useState<string | null>(null)
  const [missing, setMissing] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const hasCanvas = object.status !== 'error' && !released
  /** Bumped per setObject call and when the Stage goes away, so stale load results are ignored. */
  const request = useRef(0)

  // Stage lifetime: a new canvas per Stage, so StrictMode's double mount and dispose → recreate never
  // share a GPU context between two renderers.
  useEffect(() => {
    const host = hostRef.current
    if (!hasCanvas || !host) return
    const canvas = document.createElement('canvas')
    canvas.className = 'absolute inset-0 block h-full w-full outline-none'
    canvas.tabIndex = -1
    host.prepend(canvas)
    let disposed = false
    let created: Stage | null = null
    let observer: ResizeObserver | null = null
    setStageError(null)
    Stage.create({ canvas })
      .then((s) => {
        if (disposed) {
          s.dispose()
          return
        }
        created = s
        s.resize(host.clientWidth, host.clientHeight)
        observer = new ResizeObserver(() => s.resize(host.clientWidth, host.clientHeight))
        observer.observe(host)
        setStage(s)
        register(path, s)
      })
      .catch((err: unknown) => {
        if (!disposed) setStageError(err instanceof Error ? err.message : String(err))
      })
    return () => {
      disposed = true
      request.current++
      observer?.disconnect()
      if (created) {
        register(path, null)
        created.dispose()
      }
      canvas.remove()
      setStage(null)
    }
  }, [hasCanvas, path, register])

  // Only the active tab's canvas carries the e2e marker, so `getByTestId('viewport-canvas')` is unique.
  useEffect(() => {
    const canvas = hostRef.current?.querySelector('canvas')
    if (!canvas) return
    if (active) canvas.dataset.testid = 'viewport-canvas'
    else delete canvas.dataset.testid
  }, [active, stage])

  // Render loop and GPU release timer.
  useEffect(() => {
    if (active) {
      setReleased(false)
      stage?.start()
      return
    }
    stage?.stop()
    if (!stage) return
    const timer = setTimeout(() => setReleased(true), INACTIVE_DISPOSE_MS)
    return () => clearTimeout(timer)
  }, [active, stage])

  useEffect(() => {
    stage?.setProjection(projection)
  }, [stage, projection])

  // Object → stage. Same mesh as last loaded: re-apply the transform, and the materials when they
  // changed; a rig, deformer or animation change goes through `setObject` again (the Stage keeps the
  // mesh and does not re-frame). A missing GLB retries on the next WorkspaceEvent (any type), so the placeholder goes away
  // once the file appears. With a shader module, every WorkspaceEvent re-applies the materials with
  // `moduleVersion = workspaceEventCount`, so edits to the module hot-reload. A code-modeled mesh (`*.model.js`)
  // folds `modelEventCount` into its mesh key and into the base URL's `v` query: a changed module gives the
  // Stage a new base URL, so it rebuilds the mesh instead of keeping it (loadMesh forwards `v` to the module).
  const loaded = useRef<{ stage: Stage; meshKey: string; rigKey: string; materialsKey: string; moduleVersion: number } | null>(null)
  /** Id of the object last loaded into this tab's Stage; a load of the same id keeps the camera. */
  const loadedId = useRef<{ stage: Stage; id: string } | null>(null)
  const latestFile = useRef<ObjectFile | null>(null)
  const file = object.status === 'ready' ? object.file : null
  latestFile.current = file
  const retryKey = missing !== null ? workspaceEventCount : -1
  const hasModule = file?.materials.some(isModuleMaterial) ?? false
  const moduleVersion = hasModule ? workspaceEventCount : -1
  /** Bumped per applyMaterials call, so a slower earlier report never overwrites a later one. */
  const materialRequest = useRef(0)
  const modelVersion = file?.mesh.kind === 'model' ? modelEventCount : -1
  useEffect(() => {
    if (!stage || !file) return
    const meshKey = JSON.stringify([file.mesh, modelVersion])
    const baseUrl = modelVersion >= 0 ? `${objectBaseUrl(path)}?v=${modelVersion}` : objectBaseUrl(path)
    const rigKey = JSON.stringify([file.rig, file.deformers, file.animations, file.activeAnimation])
    const materialsKey = JSON.stringify(file.materials)
    const current = loaded.current
    if (current?.stage === stage && current.meshKey === meshKey && current.rigKey === rigKey) {
      stage.applyTransform(file.transform)
      if (current.materialsKey === materialsKey && current.moduleVersion === moduleVersion) return
      current.materialsKey = materialsKey
      current.moduleVersion = moduleVersion
      const id = ++materialRequest.current
      const requestAtStart = request.current
      stage
        .applyMaterials(file.materials, moduleVersion >= 0 ? { moduleVersion } : undefined)
        .then(
          (r) => r,
          (err: unknown): MaterialReport => ({ warnings: [], error: err instanceof Error ? err.message : String(err) }),
        )
        .then((r) => {
          if (id === materialRequest.current && requestAtStart === request.current) report(path, r)
        })
      return
    }
    const id = ++request.current
    materialRequest.current++
    setLoadError(null)
    stage
      .setObject(file, baseUrl, setObjectOptions(loadedId.current?.stage === stage ? loadedId.current.id : null, file.id))
      .then((r) => {
        if (id !== request.current) return
        loadedId.current = { stage, id: file.id }
        loaded.current = { stage, meshKey, rigKey, materialsKey, moduleVersion }
        setMissing(null)
        report(path, r)
        const latest = latestFile.current
        if (latest) stage.applyTransform(latest.transform) // edits made while the mesh was loading
      })
      .catch((err: unknown) => {
        if (id !== request.current) return
        loaded.current = null
        if (err instanceof MeshLoadError) setMissing(basename(err.src))
        else setLoadError(err instanceof Error ? err.message : String(err))
      })
  }, [stage, file, path, retryKey, moduleVersion, modelVersion, report])

  return (
    <div
      ref={hostRef}
      hidden={!active}
      aria-hidden={!active}
      data-path={path}
      className="absolute inset-0"
    >
      {active && <TabOverlay object={object} stage={stage} stageError={stageError} missing={missing} loadError={loadError} />}
    </div>
  )
}

function TabOverlay(props: {
  object: ObjectState
  stage: Stage | null
  stageError: string | null
  missing: string | null
  loadError: string | null
}) {
  const { object, stage, stageError, missing, loadError } = props
  return (
    <>
      {object.status === 'error' && (
        <Centered>
          <ErrorText testId="object-error" title={object.kind === 'schema' ? 'Invalid object file' : 'Cannot open object'}>
            {object.message}
          </ErrorText>
        </Centered>
      )}
      {object.status === 'loading' && (
        <Centered>
          <span className="text-muted">Loading…</span>
        </Centered>
      )}
      {stageError && (
        <Centered>
          <ErrorText testId="stage-error" title="Cannot start the renderer">{stageError}</ErrorText>
        </Centered>
      )}
      {missing && (
        <Centered>
          <p
            data-testid="viewport-placeholder"
            className="rounded-md border border-dashed border-border bg-panel/80 px-4 py-3 text-center text-muted"
          >
            {`Missing file: ${missing}`}
          </p>
        </Centered>
      )}
      {loadError && (
        <Centered>
          <ErrorText testId="mesh-error" title="Cannot load mesh">{loadError}</ErrorText>
        </Centered>
      )}
      {stage && <StatusBadge source={stage} />}
    </>
  )
}

function ErrorText({ testId, title, children }: { testId: string; title: string; children: ReactNode }) {
  return (
    <div
      role="alert"
      className="max-w-lg rounded-md border border-danger/60 bg-danger-surface px-4 py-3 text-left"
    >
      <p className="mb-1 font-semibold text-danger">{title}</p>
      <p data-testid={testId} className="font-mono text-[11px] break-words whitespace-pre-wrap text-foreground">
        {children}
      </p>
    </div>
  )
}

interface CameraToolbarProps {
  disabled: boolean
  projection: Projection
  onPreset(p: CameraPreset): void
  onToggleProjection(): void
}

const TOOL_BUTTON =
  'h-6 rounded-sm px-1.5 text-[11px] text-muted outline-none select-none hover:bg-panel-raised hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent active:bg-border disabled:pointer-events-none disabled:opacity-40 aria-pressed:bg-accent aria-pressed:text-accent-foreground'

function CameraToolbar({ disabled, projection, onPreset, onToggleProjection }: CameraToolbarProps) {
  return (
    <Tooltip.Provider delay={500}>
      <div
        role="toolbar"
        aria-label="Camera"
        className="absolute top-2 left-1/2 flex -translate-x-1/2 items-center gap-0.5 rounded-md bg-panel/90 p-0.5 shadow-md ring-1 ring-border"
      >
        {CAMERA_PRESET_ORDER.map((preset, i) => (
          <Tip key={preset} label={`${PRESET_LABEL[preset]} view`} shortcut={String(i + 1)}>
            <Tooltip.Trigger
              data-testid={`camera-preset-${preset}`}
              disabled={disabled}
              onClick={() => onPreset(preset)}
              className={TOOL_BUTTON}
            >
              {PRESET_LABEL[preset]}
            </Tooltip.Trigger>
          </Tip>
        ))}
        <span aria-hidden className="mx-0.5 h-4 w-px bg-border" />
        <Tip label="Toggle perspective / orthographic" shortcut="O">
          <Tooltip.Trigger
            data-testid="projection-toggle"
            data-projection={projection}
            aria-pressed={projection === 'orthographic'}
            disabled={disabled}
            onClick={onToggleProjection}
            className={`${TOOL_BUTTON} w-20`}
          >
            {projection === 'perspective' ? 'Perspective' : 'Orthographic'}
          </Tooltip.Trigger>
        </Tip>
      </div>
    </Tooltip.Provider>
  )
}

function Tip({ label, shortcut, children }: { label: string; shortcut: string; children: ReactNode }) {
  return (
    <Tooltip.Root>
      {children}
      <Tooltip.Portal>
        <Tooltip.Positioner side="bottom" sideOffset={6}>
          <Tooltip.Popup className="flex items-center gap-2 rounded-sm bg-panel-raised px-2 py-1 text-[11px] text-foreground shadow-lg ring-1 ring-border">
            {label}
            <kbd className="font-mono text-muted">{shortcut}</kbd>
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  )
}
