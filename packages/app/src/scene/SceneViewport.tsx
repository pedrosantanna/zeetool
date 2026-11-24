import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Tooltip } from '@base-ui/react/tooltip'
import { Stage, type SceneReport } from '@zee-tool/engine/stage'
import type { SceneFile } from '@zee-tool/engine'
import { fetchObject, objectBaseUrl } from '../workspace/client'
import type { SceneTab } from '../state/tabs'
import { StatusBadge } from '../components/StatusBadge'
import { GIZMO_KEY, type GizmoMode } from './useSceneTab'

/** How long an inactive tab keeps its Stage (stopped) before releasing GPU resources (same as object tabs). */
const INACTIVE_DISPOSE_MS = 60_000

const SCENE_DEPS = { loadObject: fetchObject, objectBaseUrl }

/**
 * What `Stage.updateScene` cannot apply, so a change here needs a `setScene` rebuild (which keeps
 * the meshes of unchanged object files): the instance list, object paths, instance materials and
 * the environment kind/hdri. Everything else (transforms, visibility, lighting, environment
 * params, post, camera, timeline) goes through the cheap `updateScene`.
 */
export function sceneStructureKey(file: SceneFile): string {
  return JSON.stringify({
    id: file.id,
    instances: file.instances.map((i) => [i.id, i.object, i.materials ?? null]),
    environment: [file.environment.kind, file.environment.hdri ?? null],
  })
}

export interface SceneViewportProps {
  tab: SceneTab
  active: boolean
  /** Bumped on every object-changed / object-removed event: instances re-load their object files. */
  objectEventCount: number
  register(path: string, stage: Stage | null): void
  onReport(path: string, report: SceneReport): void
  /** The tab's selection (re-applied after each rebuild). */
  selected: string | null
  gizmoMode: GizmoMode
  onGizmoMode(mode: GizmoMode): void
}

/**
 * One scene tab's viewport: owns a Stage like an object tab (fresh canvas per Stage, stop when
 * inactive, dispose after 60 s) and keeps it in sync with the scene file: `setScene` when the
 * structure changes or an object file changed, `updateScene` otherwise.
 */
export function SceneViewport(props: SceneViewportProps) {
  const { tab, active, objectEventCount, register } = props
  const { path, scene } = tab
  const hostRef = useRef<HTMLDivElement>(null)
  const [stage, setStage] = useState<Stage | null>(null)
  const [released, setReleased] = useState(false)
  const [stageError, setStageError] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const hasCanvas = scene.status !== 'error' && !released
  const request = useRef(0)
  const latest = useRef(props)
  latest.current = props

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

  useEffect(() => {
    const canvas = hostRef.current?.querySelector('canvas')
    if (!canvas) return
    if (active) canvas.dataset.testid = 'viewport-canvas'
    else delete canvas.dataset.testid
  }, [active, stage])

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

  // No setProjection here: the Stage applies the file camera's projection (the O key edits it).

  // Scene → stage.
  const file = scene.status === 'ready' ? scene.file : null
  const latestFile = useRef<SceneFile | null>(file)
  latestFile.current = file
  const loaded = useRef<{ stage: Stage; key: string; objectEventCount: number } | null>(null)
  useEffect(() => {
    if (!stage || !file) return
    const key = sceneStructureKey(file)
    const current = loaded.current
    if (current?.stage === stage && current.key === key && current.objectEventCount === objectEventCount) {
      stage.updateScene(file)
      return
    }
    const id = ++request.current
    setLoadError(null)
    stage
      .setScene(file, path, SCENE_DEPS)
      .then((report) => {
        if (id !== request.current) return
        loaded.current = { stage, key, objectEventCount }
        latest.current.onReport(path, report)
        const newest = latestFile.current
        if (newest && newest !== file) stage.updateScene(newest) // edits made while it was loading
        stage.select(latest.current.selected)
      })
      .catch((err: unknown) => {
        if (id !== request.current) return
        loaded.current = null
        setLoadError(err instanceof Error ? err.message : String(err))
      })
  }, [stage, file, path, objectEventCount])

  return (
    <div
      ref={hostRef}
      hidden={!active}
      aria-hidden={!active}
      data-path={path}
      data-testid={active ? 'scene-viewport' : undefined}
      className="absolute inset-0"
    >
      {active && (
        <>
          {scene.status === 'error' && (
            <Centered>
              <ErrorText testId="scene-error" title={scene.kind === 'schema' ? 'Invalid scene file' : 'Cannot open scene'}>
                {scene.message}
              </ErrorText>
            </Centered>
          )}
          {scene.status === 'loading' && (
            <Centered>
              <span className="text-muted">Loading…</span>
            </Centered>
          )}
          {stageError && (
            <Centered>
              <ErrorText testId="stage-error" title="Cannot start the renderer">
                {stageError}
              </ErrorText>
            </Centered>
          )}
          {loadError && (
            <Centered>
              <ErrorText testId="scene-load-error" title="Cannot build the scene">
                {loadError}
              </ErrorText>
            </Centered>
          )}
          {scene.status === 'ready' && (
            <GizmoToolbar disabled={!stage} mode={props.gizmoMode} onMode={props.onGizmoMode} />
          )}
          {stage && <StatusBadge source={stage} />}
        </>
      )}
    </div>
  )
}

function Centered({ children }: { children: ReactNode }) {
  return <div className="pointer-events-none absolute inset-0 grid place-items-center p-6">{children}</div>
}

function ErrorText({ testId, title, children }: { testId: string; title: string; children: ReactNode }) {
  return (
    <div role="alert" className="max-w-lg rounded-md border border-danger/60 bg-danger-surface px-4 py-3 text-left">
      <p className="mb-1 font-semibold text-danger">{title}</p>
      <p data-testid={testId} className="font-mono text-[11px] break-words whitespace-pre-wrap text-foreground">
        {children}
      </p>
    </div>
  )
}

const MODES: { mode: GizmoMode; label: string; d: string }[] = [
  { mode: 'translate', label: 'Move', d: 'M8 1.5v13M1.5 8h13M8 1.5 6 3.5M8 1.5l2 2M8 14.5l-2-2M8 14.5l2-2M1.5 8l2-2M1.5 8l2 2M14.5 8l-2-2M14.5 8l-2 2' },
  { mode: 'rotate', label: 'Rotate', d: 'M13 8a5 5 0 1 1-1.5-3.6M13 2.5v2.5h-2.5' },
  { mode: 'scale', label: 'Scale', d: 'M2.5 13.5h6v-6h-6zM8.5 7.5l5-5M10 2.5h3.5V6' },
]

const TOOL_BUTTON =
  'grid size-6 place-items-center rounded-sm text-muted outline-none select-none hover:bg-panel-raised hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent active:bg-border disabled:pointer-events-none disabled:opacity-40 aria-pressed:bg-accent aria-pressed:text-accent-foreground'

function GizmoToolbar({ disabled, mode, onMode }: { disabled: boolean; mode: GizmoMode; onMode(m: GizmoMode): void }) {
  return (
    <Tooltip.Provider delay={500}>
      <div
        role="toolbar"
        aria-label="Gizmo"
        className="absolute top-2 left-2 flex flex-col items-center gap-0.5 rounded-md bg-panel/90 p-0.5 shadow-md ring-1 ring-border"
      >
        {MODES.map((m) => (
          <Tooltip.Root key={m.mode}>
            <Tooltip.Trigger
              data-testid={`gizmo-mode-${m.mode}`}
              aria-label={m.label}
              aria-pressed={mode === m.mode}
              disabled={disabled}
              onClick={() => onMode(m.mode)}
              className={TOOL_BUTTON}
            >
              <svg aria-hidden viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
                <path d={m.d} />
              </svg>
            </Tooltip.Trigger>
            <Tooltip.Portal>
              <Tooltip.Positioner side="right" sideOffset={6}>
                <Tooltip.Popup className="flex items-center gap-2 rounded-sm bg-panel-raised px-2 py-1 text-[11px] text-foreground shadow-lg ring-1 ring-border">
                  {m.label}
                  <kbd className="font-mono text-muted">{GIZMO_KEY[m.mode]}</kbd>
                </Tooltip.Popup>
              </Tooltip.Positioner>
            </Tooltip.Portal>
          </Tooltip.Root>
        ))}
      </div>
    </Tooltip.Provider>
  )
}
