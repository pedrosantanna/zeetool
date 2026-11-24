import { useEffect, useRef, useState } from 'react'
import type { ObjectFile, SceneFile } from '@zee-tool/engine'
import type { CameraPreset, Projection, Stage } from '@zee-tool/engine/stage'
import { isTypingTarget } from '../keyboard'
import type { ViewportQuality } from '../state/layout'
import type { GizmoMode } from '../scene/useSceneTab'
import { GIZMO_KEY } from '../scene/useSceneTab'
import {
  IconButton,
  IconFrame,
  IconMove,
  IconPan,
  IconPause,
  IconPlay,
  IconReset,
  IconRotate,
  IconScale,
  IconZoom,
  OverlayPill,
  PillDivider,
  Segmented,
  Select,
  ShortcutSheet,
  cx,
  type Shortcut,
} from '../ui'
import { FpsChip } from './FpsChip'
import { ViewMenu } from './ViewMenu'
import { canFrame, canSetGrid, canSetNavigateTool, frameView, setGridVisible, setNavigateTool, viewBasis, type NavigateTool } from './stageView'

const MOD = typeof navigator !== 'undefined' && navigator.platform.includes('Mac') ? '⌘' : 'Ctrl'

export const SHORTCUT_GROUPS: { heading: string; items: Shortcut[] }[] = [
  {
    heading: 'View',
    items: [
      { label: 'Frame content', keys: 'F' },
      { label: 'Camera presets', keys: ['1', '–', '7'] },
      { label: 'Perspective / orthographic', keys: 'O' },
      { label: 'Toggle grid', keys: 'G' },
    ],
  },
  {
    heading: 'Interface',
    items: [
      { label: 'Toggle library', keys: '[' },
      { label: 'Toggle inspector', keys: ']' },
      { label: 'Hide interface', keys: [MOD, '.'] },
      { label: 'Home', keys: [MOD, '⇧', 'H'] },
      { label: 'Close tab', keys: [MOD, 'W'] },
      { label: 'Shortcuts', keys: '?' },
    ],
  },
  {
    heading: 'Edit',
    items: [
      { label: 'Undo', keys: [MOD, 'Z'] },
      { label: 'Redo', keys: [MOD, '⇧', 'Z'] },
      { label: 'Move / rotate / scale (scenes)', keys: [GIZMO_KEY.translate, GIZMO_KEY.rotate, GIZMO_KEY.scale] },
    ],
  },
]

export interface CanvasControlsProps {
  stage: Stage | null
  /** The active tab's file (object or scene): play state, framing. */
  object: ObjectFile | null
  scene: SceneFile | null
  projection: Projection
  onPreset(preset: CameraPreset): void
  onToggleProjection(): void
  grid: boolean
  quality: ViewportQuality
  onQuality(q: ViewportQuality): void
  /** Scene tabs: the gizmo mode pill. */
  gizmo?: { mode: GizmoMode; onMode(m: GizmoMode): void }
  /** False while a dialog owns the keyboard (F and ? are ignored). */
  keyboard: boolean
}

interface Snapshot {
  canPlay: boolean
  playing: boolean
}

/**
 * The canvas corners: top-left playback, quality and frame rate; top-right the axis gizmo (click an
 * axis to look along it); bottom-left the navigate tools (and the scene gizmo modes); bottom-right the
 * camera view, projection, zoom and frame. Keys: F frames, ? opens the shortcut sheet.
 */
export function CanvasControls(props: CanvasControlsProps) {
  const { stage, object, scene, projection, grid, quality, keyboard } = props
  const [tool, setTool] = useState<NavigateTool>('orbit')
  const [preset, setPreset] = useState<CameraPreset | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [snap, setSnap] = useState<Snapshot>({ canPlay: false, playing: false })
  const [basis, setBasis] = useState<ReturnType<typeof viewBasis> | null>(null)
  /** Camera distance that reads as 100 % (the framed view). */
  const [baseline, setBaseline] = useState<number | null>(null)
  const latest = useRef(props)
  latest.current = props

  useEffect(() => {
    if (stage) setGridVisible(stage, grid)
  }, [stage, grid])

  useEffect(() => {
    if (stage) setNavigateTool(stage, tool)
  }, [stage, tool])

  // Object tabs: 100 % is the distance the Stage framed the object at (read once it has settled).
  const contentKey = object ? JSON.stringify([object.id, object.mesh]) : null
  useEffect(() => {
    setBaseline(null)
    if (!stage || !contentKey) return
    const t = setTimeout(() => setBaseline(safeDistance(stage)), 800)
    return () => clearTimeout(t)
  }, [stage, contentKey])

  // Camera basis every frame while it changes (axis gizmo, zoom %).
  useEffect(() => {
    if (!stage) {
      setBasis(null)
      return
    }
    let raf = 0
    let last = ''
    const tick = () => {
      let b: ReturnType<typeof viewBasis>
      try {
        b = viewBasis(stage)
      } catch {
        return // no camera yet (or a test double without one)
      }
      const key = [...b.right, ...b.up, b.distance].map((v) => v.toFixed(3)).join()
      if (key !== last) {
        last = key
        setBasis(b)
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [stage])

  // Playback state, 4× per second.
  useEffect(() => {
    if (!stage) return
    const read = () => {
      const s = latest.current
      const next: Snapshot =
        stage.mode === 'scene'
          ? { canPlay: (s.scene?.timeline.duration ?? 0) > 0, playing: stage.playing }
          : { canPlay: (stage.animations?.length ?? 0) > 0, playing: stage.animationPlaying === true }
      setSnap((p) => (p.canPlay === next.canPlay && p.playing === next.playing ? p : next))
    }
    read()
    const id = setInterval(read, 250)
    return () => clearInterval(id)
  }, [stage])

  const fit = () => {
    if (!stage) return
    if (frameView(stage, latest.current.scene) && stage.mode !== 'scene') {
      requestAnimationFrame(() => setBaseline(safeDistance(stage)))
    }
  }

  const reset = () => {
    if (!stage) return
    if (stage.mode !== 'scene') {
      stage.setCameraPreset('iso')
      setPreset('iso')
    } else setPreset(null)
    fit()
    setTool('orbit')
  }

  const applyPreset = (p: CameraPreset) => {
    setPreset(p)
    props.onPreset(p)
  }

  const togglePlay = () => {
    if (!stage) return
    if (stage.mode === 'scene') {
      if (stage.playing) stage.pause()
      else stage.play()
    } else if (stage.animationPlaying) stage.pauseAnimation()
    else stage.playAnimation(object?.activeAnimation ?? stage.animations[0]?.id ?? null)
    setSnap((s) => ({ ...s, playing: !s.playing }))
  }

  useEffect(() => {
    if (!keyboard) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return
      if (e.key === '?') {
        e.preventDefault()
        setSheetOpen((o) => !o)
      } else if ((e.key === 'f' || e.key === 'F') && !e.shiftKey) {
        e.preventDefault()
        fit()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  })

  // Any camera move that is not a preset leaves the preset label.
  const presetBasis = useRef<string | null>(null)
  useEffect(() => {
    if (!basis) return
    const key = [...basis.right, ...basis.up].map((v) => v.toFixed(2)).join()
    if (presetBasis.current === null || preset === null) {
      presetBasis.current = key
      return
    }
    if (key !== presetBasis.current) setPreset(null)
  }, [basis, preset])
  useEffect(() => {
    presetBasis.current = null
  }, [preset])

  const sceneDistance = scene
    ? Math.hypot(...([0, 1, 2] as const).map((i) => scene.camera.position[i] - scene.camera.target[i]))
    : null
  const reference = scene ? sceneDistance : baseline
  const zoom = basis && reference ? Math.round((reference / basis.distance) * 100) : null
  const off = !stage
  const gridOk = stage ? canSetGrid(stage) : false
  const navOk = stage ? canSetNavigateTool(stage) : false
  const frameOk = stage ? canFrame(stage) : false

  return (
    <div className="pointer-events-none absolute inset-3 z-[5] flex flex-col justify-between" data-testid="canvas-controls" data-grid={gridOk ? String(grid) : undefined}>
      <div className="flex items-start justify-between gap-3">
        <OverlayPill aria-label="Playback">
          <IconButton
            size="sm"
            data-testid="viewport-play"
            label={snap.playing ? 'Pause' : 'Play'}
            disabled={off || !snap.canPlay}
            onClick={togglePlay}
            icon={snap.playing ? <IconPause size={14} /> : <IconPlay size={14} />}
          />
          <PillDivider />
          <Select<ViewportQuality>
            label="Viewport quality"
            testId="viewport-quality"
            size="sm"
            quiet
            value={quality}
            onChange={props.onQuality}
            options={[
              { value: 'high', label: 'High quality' },
              { value: 'draft', label: 'Draft' },
            ]}
          />
          <PillDivider />
          {stage ? <FpsChip source={stage} /> : <span className="px-2 text-label text-fg-subtle">Starting…</span>}
        </OverlayPill>
        <AxisGizmo basis={basis} disabled={off} onPick={applyPreset} />
      </div>
      <div className="flex items-end justify-between gap-3">
        <div className="flex items-end gap-2">
          <OverlayPill aria-label="Navigate">
            {(
              [
                { id: 'orbit', label: 'Orbit', icon: <IconRotate size={14} /> },
                { id: 'pan', label: 'Pan', icon: <IconPan size={14} /> },
                { id: 'zoom', label: 'Zoom', icon: <IconZoom size={14} /> },
              ] as const
            ).map((t) => (
              <IconButton
                key={t.id}
                size="sm"
                data-testid={`navigate-${t.id}`}
                label={t.label}
                tooltipSide="top"
                pressed={tool === t.id}
                disabled={off || !navOk}
                onClick={() => setTool(t.id)}
                icon={t.icon}
              />
            ))}
            <PillDivider />
            <IconButton size="sm" data-testid="view-reset" label="Reset view" tooltipSide="top" disabled={off || !frameOk} onClick={reset} icon={<IconReset size={14} />} />
          </OverlayPill>
          {props.gizmo && (
            <OverlayPill aria-label="Gizmo">
              {(
                [
                  { mode: 'translate', label: 'Move', icon: <IconMove size={14} /> },
                  { mode: 'rotate', label: 'Rotate', icon: <IconRotate size={14} /> },
                  { mode: 'scale', label: 'Scale', icon: <IconScale size={14} /> },
                ] as const
              ).map((m) => (
                <IconButton
                  key={m.mode}
                  size="sm"
                  data-testid={`gizmo-mode-${m.mode}`}
                  label={m.label}
                  shortcut={GIZMO_KEY[m.mode]}
                  tooltipSide="top"
                  pressed={props.gizmo!.mode === m.mode}
                  disabled={off}
                  onClick={() => props.gizmo!.onMode(m.mode)}
                  icon={m.icon}
                />
              ))}
            </OverlayPill>
          )}
        </div>
        <div className="flex items-end gap-2">
          <OverlayPill aria-label="Camera">
            <ViewMenu current={preset} disabled={off} onPreset={applyPreset} />
            <PillDivider />
            <Segmented<Projection>
              label="Projection"
              size="sm"
              value={projection}
              disabled={off}
              onChange={() => props.onToggleProjection()}
              options={[
                { value: 'perspective', label: 'Persp' },
                { value: 'orthographic', label: 'Ortho' },
              ]}
              className="!h-7 bg-transparent p-0"
            />
            <span data-testid="projection-toggle" data-projection={projection} hidden />
            <PillDivider />
            <button
              type="button"
              data-testid="viewport-zoom"
              title="Zoom (click to frame, F)"
              disabled={off || !frameOk}
              onClick={fit}
              className="h-7 min-w-12 rounded-inner px-1.5 text-label font-medium text-fg-muted zee-numeric zee-focus zee-transition hover:bg-hover hover:text-fg disabled:pointer-events-none disabled:opacity-40"
            >
              {zoom === null ? '—' : `${zoom}%`}
            </button>
            <IconButton size="sm" data-testid="view-frame" label="Frame content" shortcut="F" tooltipSide="top" disabled={off || !frameOk} onClick={fit} icon={<IconFrame size={14} />} />
          </OverlayPill>
          <ShortcutSheet groups={SHORTCUT_GROUPS} open={sheetOpen} onOpenChange={setSheetOpen} />
        </div>
      </div>
    </div>
  )
}

function safeDistance(stage: Stage): number | null {
  try {
    return viewBasis(stage).distance
  } catch {
    return null
  }
}

const AXES = [
  { label: 'X', dir: [1, 0, 0], color: 'var(--zee-axis-x)', positive: 'right', negative: 'left' },
  { label: 'Y', dir: [0, 1, 0], color: 'var(--zee-axis-y)', positive: 'top', negative: 'bottom' },
  { label: 'Z', dir: [0, 0, 1], color: 'var(--zee-axis-z)', positive: 'front', negative: 'back' },
] as const

const R = 26

/** Axis gizmo from the camera basis; clicking an axis end looks along it (Right/Top/Front and opposites). */
function AxisGizmo({ basis, disabled, onPick }: { basis: ReturnType<typeof viewBasis> | null; disabled: boolean; onPick(p: CameraPreset): void }) {
  const ends = AXES.flatMap((a) => {
    const sx = basis ? a.dir[0] * basis.right[0] + a.dir[1] * basis.right[1] + a.dir[2] * basis.right[2] : 0
    const sy = basis ? a.dir[0] * basis.up[0] + a.dir[1] * basis.up[1] + a.dir[2] * basis.up[2] : 0
    // Depth toward the viewer = right × up · dir (the component along the view direction, reversed).
    const toward = basis
      ? (() => {
          const [r, u] = [basis.right, basis.up]
          const n = [r[1] * u[2] - r[2] * u[1], r[2] * u[0] - r[0] * u[2], r[0] * u[1] - r[1] * u[0]]
          return a.dir[0] * n[0] + a.dir[1] * n[1] + a.dir[2] * n[2]
        })()
      : 0
    return [
      { key: `${a.label}+`, label: a.label, color: a.color, x: sx * R, y: -sy * R, z: toward, preset: a.positive as CameraPreset, main: true },
      { key: `${a.label}-`, label: a.label, color: a.color, x: -sx * R, y: sy * R, z: -toward, preset: a.negative as CameraPreset, main: false },
    ]
  }).sort((p, q) => p.z - q.z)
  return (
    <svg
      width="72"
      height="72"
      viewBox="-36 -36 72 72"
      role="group"
      aria-label="Axis gizmo"
      data-testid="axis-gizmo"
      className={cx('pointer-events-auto shrink-0 overflow-visible', (disabled || !basis) && 'opacity-40')}
    >
      {ends
        .filter((e) => e.main)
        .map((e) => (
          <line key={`l${e.key}`} x1="0" y1="0" x2={e.x * 0.7} y2={e.y * 0.7} stroke={e.color} strokeWidth="1.75" strokeLinecap="round" />
        ))}
      {ends.map((e) => (
        <g
          key={e.key}
          role="button"
          tabIndex={disabled || !basis ? -1 : 0}
          aria-label={`Look from ${e.preset}`}
          onClick={() => !disabled && basis && onPick(e.preset)}
          onKeyDown={(ev) => {
            if (!disabled && basis && (ev.key === 'Enter' || ev.key === ' ')) {
              ev.preventDefault()
              onPick(e.preset)
            }
          }}
          className="cursor-pointer outline-none [&:focus-visible>circle]:stroke-[var(--zee-ring)] [&:focus-visible>circle]:stroke-2"
        >
          {e.main ? (
            <>
              <circle cx={e.x} cy={e.y} r="7.5" fill={e.color} />
              <text x={e.x} y={e.y + 3.3} textAnchor="middle" fontSize="9" fontWeight="600" fill="#fff" className="pointer-events-none select-none">
                {e.label}
              </text>
            </>
          ) : (
            <circle cx={e.x} cy={e.y} r="5" fill={e.color} fillOpacity="0.25" stroke={e.color} strokeOpacity="0.6" strokeWidth="1" />
          )}
        </g>
      ))}
    </svg>
  )
}
