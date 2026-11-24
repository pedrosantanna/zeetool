import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Tooltip } from '@base-ui/react/tooltip'
import { frameCount, type Ease, type SceneFile, type SceneTimeline, type Vec3 } from '@zee-tool/engine'
import type { Stage } from '@zee-tool/engine/stage'
import { isTypingTarget } from '../keyboard'
import {
  formatTime,
  frameAt,
  rulerTicks,
  snapToFrame,
  trackGroups,
  withDuration,
  withFps,
  withKeyEase,
  withKeys,
  withLoop,
  withoutKey,
} from './timeline/model'
import { LANE_INSET_CLASS, pct, Ruler } from './timeline/Ruler'
import { LABEL_WIDTH_PX, sameKey, TrackLanes, type KeyRef } from './timeline/TrackLanes'
import { DurationField, FpsToggle } from './timeline/controls'
import { useElementWidth, usePlayback } from './timeline/usePlayback'
import { ICON_BUTTON, TEXT_BUTTON, Tip } from './timeline/Tip'
import { ChevronIcon, CloseIcon, DiamondIcon, LoopIcon, PauseIcon, PlayIcon, StartIcon, WarningIcon } from './timeline/icons'

export interface TimelinePanelProps {
  file: SceneFile
  stage: Stage | null
  selected: string | null
  /** Saves an edit and records `label` in the undo history. */
  onCommit(next: SceneFile, label: string): void
}

/** Expanded height of the panel (toolbar + ruler + rows). */
export const TIMELINE_HEIGHT_PX = 160
/** Window event that expands the timeline and focuses its play button (the Render dialog's "Edit in timeline"). */
export const FOCUS_TIMELINE_EVENT = 'zee:focus-timeline'

const COLLAPSED_KEY = 'zee.timeline.collapsed'
const WARNING_MS = 6000

type InstanceProperty = 'position' | 'rotation' | 'scale'
const INSTANCE_KEYS: { property: InstanceProperty; label: string }[] = [
  { property: 'position', label: 'Position' },
  { property: 'rotation', label: 'Rotation' },
  { property: 'scale', label: 'Scale' },
]

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === '1'
  } catch {
    return false
  }
}

function writeCollapsed(v: boolean) {
  try {
    localStorage.setItem(COLLAPSED_KEY, v ? '1' : '0')
  } catch {
    /* storage unavailable */
  }
}

const keyExists = (file: SceneFile, key: KeyRef): boolean =>
  file.timeline.tracks.some((tr) => tr.target === key.target && tr.keys.some((k) => sameKey(key, { target: tr.target, t: k.t })))

const copy3 = (v: Vec3): Vec3 => [v[0], v[1], v[2]]

/**
 * Timeline under a scene tab's viewport: playback (Space), go to start, time and frame readouts,
 * a ruler that scrubs the Stage live, duration / fps / loop (undo label `Timeline`), one row per
 * track grouped by instance with a diamond per key, and Key buttons that record the current value
 * at the playhead (undo label `Keyframe`). A key's popover edits its ease or deletes it; a
 * selected key also goes with Delete / Backspace.
 */
export function TimelinePanel({ file, stage, selected, onCommit }: TimelinePanelProps) {
  const { timeline } = file
  const { duration, fps } = timeline
  const { time, playing } = usePlayback(stage)
  const [collapsed, setCollapsedState] = useState(readCollapsed)
  const [selectedKeyRaw, setSelectedKey] = useState<KeyRef | null>(null)
  const [warning, setWarning] = useState<string | null>(null)
  const [lane, setLane] = useState<HTMLDivElement | null>(null)
  const laneWidth = useElementWidth(lane, 800)

  const selectedKey = selectedKeyRaw && keyExists(file, selectedKeyRaw) ? selectedKeyRaw : null
  const latest = useRef({ file, stage, selected, onCommit, selectedKey, time })
  latest.current = { file, stage, selected, onCommit, selectedKey, time }

  const setCollapsed = (v: boolean) => {
    setCollapsedState(v)
    writeCollapsed(v)
  }

  const playRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const onFocusRequest = () => {
      setCollapsedState(false)
      writeCollapsed(false)
      // After the closing dialog has handed focus back to its trigger.
      clearTimeout(timer)
      timer = setTimeout(() => playRef.current?.focus(), 60)
    }
    window.addEventListener(FOCUS_TIMELINE_EVENT, onFocusRequest)
    return () => {
      window.removeEventListener(FOCUS_TIMELINE_EVENT, onFocusRequest)
      clearTimeout(timer)
    }
  }, [])

  useEffect(() => {
    if (!warning) return
    const timer = setTimeout(() => setWarning(null), WARNING_MS)
    return () => clearTimeout(timer)
  }, [warning])

  // ------------------------------------------------------------------ playback
  const togglePlay = useCallback(() => {
    const s = latest.current.stage
    if (!s) return
    if (s.playing) s.pause()
    else s.play()
  }, [])

  const scrubStart = useCallback(() => {
    const s = latest.current.stage
    if (s?.playing) s.pause()
  }, [])

  const seek = useCallback((t: number) => latest.current.stage?.setTime(t), [])

  const goTo = useCallback(
    (t: number) => {
      scrubStart()
      seek(t)
    },
    [scrubStart, seek],
  )

  /** Playhead snapped to the frame grid: where Key buttons record. */
  const keyTime = () => {
    const { stage: s, file: f } = latest.current
    return snapToFrame(s?.time ?? 0, f.timeline.fps, f.timeline.duration)
  }

  // ------------------------------------------------------------------ edits
  const commitTimeline = (next: SceneFile) => onCommit(next, 'Timeline')

  const keyInstance = (property: InstanceProperty) => {
    const { stage: s, file: f, selected: id } = latest.current
    if (!s || !id) return
    const inst = f.instances.find((i) => i.id === id)
    const transform = s.instanceTransform(id) ?? inst?.transform
    if (!transform) return
    onCommit(withKeys(f, keyTime(), [[`instance:${id}.${property}`, copy3(transform[property])]]), 'Keyframe')
  }

  const keyCamera = () => {
    const { stage: s, file: f } = latest.current
    if (!s) return
    const view = s.cameraFromView()
    onCommit(
      withKeys(f, keyTime(), [
        ['camera.position', copy3(view.position)],
        ['camera.target', copy3(view.target)],
      ]),
      'Keyframe',
    )
  }

  const deleteKey = useCallback((key: KeyRef) => {
    const { file: f, onCommit: commit } = latest.current
    setSelectedKey(null)
    commit(withoutKey(f, key.target, key.t), 'Keyframe')
  }, [])

  const setEase = useCallback((key: KeyRef, ease: Ease) => {
    const { file: f, onCommit: commit } = latest.current
    commit(withKeyEase(f, key.target, key.t, ease), 'Keyframe')
  }, [])

  const setDuration = (seconds: number) => {
    const { file: next, moved } = withDuration(file, seconds)
    setWarning(moved > 0 ? `Moved ${moved} ${moved === 1 ? 'key' : 'keys'} to the new end` : null)
    commitTimeline(next)
  }

  // ------------------------------------------------------------------ keyboard
  // Capture phase, so a handled Delete is already `defaultPrevented` when the scene tab's own
  // Delete (remove the selected instance) sees it, and Space never reaches a focused button.
  useEffect(() => {
    const ignored = (e: KeyboardEvent) =>
      e.defaultPrevented ||
      e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      isTypingTarget(e.target) ||
      (e.target instanceof Element && e.target.closest('[role="dialog"]:not([data-timeline-popover])') !== null)
    let spaceHandled = false
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.code === 'Space') {
        if (ignored(e) || e.shiftKey) return
        e.preventDefault()
        spaceHandled = true
        if (!e.repeat) togglePlay()
        return
      }
      const key = latest.current.selectedKey
      if ((e.key === 'Delete' || e.key === 'Backspace') && key && !ignored(e)) {
        e.preventDefault()
        deleteKey(key)
      }
    }
    const onKeyUp = (e: KeyboardEvent) => {
      if ((e.key === ' ' || e.code === 'Space') && spaceHandled) {
        spaceHandled = false
        e.preventDefault() // no button activation on keyup (Firefox)
      }
    }
    document.addEventListener('keydown', onKeyDown, true)
    document.addEventListener('keyup', onKeyUp, true)
    return () => {
      document.removeEventListener('keydown', onKeyDown, true)
      document.removeEventListener('keyup', onKeyUp, true)
    }
  }, [togglePlay, deleteKey])

  // ------------------------------------------------------------------ render
  const groups = useMemo(() => trackGroups(file), [file])
  const ticks = useMemo(() => rulerTicks(duration, fps, laneWidth), [duration, fps, laneWidth])
  const shownTime = Math.min(Math.max(time, 0), duration)
  const frames = frameCount(duration, fps)
  const noStage = stage === null
  const keyHint = `at ${shownTime.toFixed(2)} s`

  return (
    <Tooltip.Provider delay={500}>
      <section
        data-testid="timeline"
        aria-label="Timeline"
        style={collapsed ? undefined : { height: TIMELINE_HEIGHT_PX }}
        className="flex shrink-0 flex-col border-t border-border bg-panel"
      >
        <div role="toolbar" aria-label="Timeline controls" className="@container flex h-8 shrink-0 items-center gap-1 border-b border-border px-1.5">
          <Tip label={collapsed ? 'Show timeline' : 'Hide timeline'}>
            <button
              type="button"
              data-testid="timeline-collapse"
              aria-label={collapsed ? 'Show timeline' : 'Hide timeline'}
              aria-expanded={!collapsed}
              onClick={() => setCollapsed(!collapsed)}
              className={ICON_BUTTON}
            >
              <ChevronIcon className={`size-3 transition-transform ${collapsed ? 'rotate-180' : ''}`} />
            </button>
          </Tip>
          <Separator />
          <Tip label="Go to start">
            <button type="button" data-testid="timeline-start" aria-label="Go to start" disabled={noStage} onClick={() => goTo(0)} className={ICON_BUTTON}>
              <StartIcon />
            </button>
          </Tip>
          <Tip label={playing ? 'Pause' : 'Play'} kbd="Space">
            <button
              type="button"
              ref={playRef}
              data-testid="timeline-play"
              aria-label={playing ? 'Pause' : 'Play'}
              aria-pressed={playing}
              disabled={noStage}
              onClick={togglePlay}
              className={`${ICON_BUTTON} aria-pressed:bg-accent aria-pressed:text-accent-foreground aria-pressed:hover:bg-accent/85`}
            >
              {playing ? <PauseIcon /> : <PlayIcon />}
            </button>
          </Tip>
          <span data-testid="timeline-time" className="ml-1 min-w-[88px] font-mono text-[11px] text-foreground tabular-nums">
            {formatTime(shownTime, duration)}
          </span>
          <span data-testid="timeline-frame" title={`Frame at ${fps} fps`} className="hidden min-w-[64px] font-mono text-[11px] text-muted tabular-nums @[40rem]:inline">
            <span aria-hidden className="mr-1 text-[10px] font-sans font-semibold uppercase">F</span>
            {frameAt(shownTime, fps)} / {frames}
          </span>

          <div className="flex min-w-0 flex-1 justify-center px-1">
            {warning && (
              <div
                role="status"
                data-testid="timeline-warning"
                className="flex h-6 min-w-0 items-center gap-1.5 rounded-sm bg-[#3a2f17] pr-0.5 pl-2 text-[11px] text-[#f5c46b] ring-1 ring-[#f5c46b]/30"
              >
                <WarningIcon className="size-3.5 shrink-0" />
                <span className="truncate">{warning}</span>
                <button
                  type="button"
                  aria-label="Dismiss"
                  onClick={() => setWarning(null)}
                  className="grid size-5 shrink-0 place-items-center rounded-xs outline-none hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-accent active:bg-white/15"
                >
                  <CloseIcon />
                </button>
              </div>
            )}
          </div>

          <div role="group" aria-label="Keyframes" className="flex shrink-0 items-center gap-0.5">
            <span className="mr-1 hidden max-w-24 truncate text-muted @[52rem]:inline" title={selected ?? undefined}>
              {selected ?? 'No selection'}
            </span>
            {INSTANCE_KEYS.map(({ property, label }) => (
              <Tip key={property} label={selected ? `Key ${selected} ${property} ${keyHint}` : `Select an instance to key its ${property}`}>
                <button
                  type="button"
                  data-testid={`timeline-key-${property}`}
                  aria-label={`Key ${property}`}
                  disabled={noStage || selected === null}
                  onClick={() => keyInstance(property)}
                  className={TEXT_BUTTON}
                >
                  <DiamondIcon className="size-2.5 text-accent" />
                  <span className="hidden @[46rem]:inline">{label}</span>
                </button>
              </Tip>
            ))}
            <Tip label={`Key the camera view (position and target) ${keyHint}`}>
              <button type="button" data-testid="timeline-key-camera" aria-label="Key camera" disabled={noStage} onClick={keyCamera} className={TEXT_BUTTON}>
                <DiamondIcon className="size-2.5 text-axis-y" />
                <span className="hidden @[46rem]:inline">Camera</span>
              </button>
            </Tip>
          </div>
          <Separator />
          <DurationField value={duration} onCommit={setDuration} />
          <FpsToggle value={fps} onChange={(v: SceneTimeline['fps']) => commitTimeline(withFps(file, v))} />
          <Tip label={timeline.loop ? 'Looping' : 'Play once'}>
            <button
              type="button"
              data-testid="timeline-loop"
              aria-label="Loop"
              aria-pressed={timeline.loop}
              onClick={() => commitTimeline(withLoop(file, !timeline.loop))}
              className={ICON_BUTTON}
            >
              <LoopIcon />
            </button>
          </Tip>
        </div>

        {!collapsed && (
          <div className="relative min-h-0 flex-1 overflow-x-hidden overflow-y-auto [scrollbar-gutter:stable]">
            <div className="relative min-h-full">
              <div className="sticky top-0 z-20 flex h-5 border-b border-border bg-panel">
                <div className="flex shrink-0 items-center px-2 text-[10px] text-muted uppercase" style={{ width: LABEL_WIDTH_PX }}>
                  {groups.length === 0 ? 'Tracks' : `${groups.reduce((n, g) => n + g.rows.length, 0)} tracks`}
                </div>
                <Ruler
                  duration={duration}
                  fps={fps}
                  time={shownTime}
                  ticks={ticks}
                  disabled={noStage}
                  laneRef={setLane}
                  onScrubStart={scrubStart}
                  onSeek={seek}
                />
              </div>

              {/* second gridlines behind the rows */}
              <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 z-0" style={{ left: LABEL_WIDTH_PX }}>
                <div className={LANE_INSET_CLASS}>
                  {ticks.labels.map((l) => (
                    <span key={l.t} className="absolute inset-y-0 w-px bg-border/35" style={{ left: pct(l.t, duration) }} />
                  ))}
                </div>
              </div>

              {groups.length === 0 ? (
                <p className="relative m-0 px-3 py-3 text-muted">
                  No keyframes yet. Select an instance, move the playhead and press <b className="font-medium text-foreground">Position</b>,{' '}
                  <b className="font-medium text-foreground">Rotation</b> or <b className="font-medium text-foreground">Scale</b>, or key the{' '}
                  <b className="font-medium text-foreground">Camera</b> view.
                </p>
              ) : (
                <div className="relative">
                  <TrackLanes
                    groups={groups}
                    duration={duration}
                    selectedInstance={selected}
                    selectedKey={selectedKey}
                    onSelectKey={setSelectedKey}
                    onEase={setEase}
                    onDelete={deleteKey}
                    onGoTo={goTo}
                    canSeek={!noStage}
                  />
                </div>
              )}

              {/* playhead line across the ruler and every row */}
              <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 z-30" style={{ left: LABEL_WIDTH_PX }}>
                <div className={LANE_INSET_CLASS}>
                  <span
                    className={`absolute inset-y-0 w-px -translate-x-1/2 ${noStage ? 'bg-muted/60' : 'bg-accent'}`}
                    style={{ left: pct(shownTime, duration) }}
                  />
                </div>
              </div>
            </div>
          </div>
        )}
      </section>
    </Tooltip.Provider>
  )
}

function Separator() {
  return <span aria-hidden className="mx-0.5 h-4 w-px shrink-0 bg-border" />
}
