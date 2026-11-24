import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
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
import { DiamondIcon, LoopIcon } from './timeline/icons'
import {
  Button,
  IconButton,
  IconChevronDown,
  IconChevronUp,
  IconClose,
  IconPause,
  IconPlay,
  IconStepBack,
  IconWarning,
  Menu,
  TooltipProvider,
  cx,
  type MenuEntry,
} from '../ui'

export interface TimelinePanelProps {
  file: SceneFile
  stage: Stage | null
  selected: string | null
  /** Saves an edit and records `label` in the undo history. */
  onCommit(next: SceneFile, label: string): void
  /** Controlled compact/expanded state (the app owns it so the canvas can follow the bar); omitted: kept here. */
  expanded?: boolean
  onExpandedChange?(expanded: boolean): void
}

/** Expanded height of the bar (control row + ruler + rows). */
export const TIMELINE_HEIGHT_PX = 196
/** Window event that expands the timeline and focuses its play button (the Render dialog's "Edit in timeline"). */
export const FOCUS_TIMELINE_EVENT = 'zee:focus-timeline'

const EXPANDED_KEY = 'zee.timeline.expanded'
const WARNING_MS = 6000

type InstanceProperty = 'position' | 'rotation' | 'scale'
const INSTANCE_KEYS: { property: InstanceProperty; label: string }[] = [
  { property: 'position', label: 'Position' },
  { property: 'rotation', label: 'Rotation' },
  { property: 'scale', label: 'Scale' },
]

/** The remembered compact/expanded state of the bar. */
export function readTimelineExpanded(): boolean {
  try {
    return localStorage.getItem(EXPANDED_KEY) === '1'
  } catch {
    return false
  }
}

function writeExpanded(v: boolean) {
  try {
    localStorage.setItem(EXPANDED_KEY, v ? '1' : '0')
  } catch {
    /* storage unavailable */
  }
}

const keyExists = (file: SceneFile, key: KeyRef): boolean =>
  file.timeline.tracks.some((tr) => tr.target === key.target && tr.keys.some((k) => sameKey(key, { target: tr.target, t: k.t })))

const copy3 = (v: Vec3): Vec3 => [v[0], v[1], v[2]]

/**
 * Timeline bar under a scene tab's viewport. Compact by default: play (Space), the time as
 * `mm:ss.ff / duration`, a scrubber with a tick per key that seeks the Stage live, a Key menu that
 * records the current value at the playhead (undo label `Keyframe`) and an expand button.
 * Expanded it adds go to start, the frame readout, duration / fps / loop (undo label `Timeline`),
 * the ruler and one row per track grouped by instance with a diamond per key. A key's popover
 * edits its ease or deletes it; a selected key also goes with Delete / Backspace.
 */
export function TimelinePanel({ file, stage, selected, onCommit, expanded: expandedProp, onExpandedChange }: TimelinePanelProps) {
  const { timeline } = file
  const { duration, fps } = timeline
  const { time, playing } = usePlayback(stage)
  const [expandedInner, setExpandedInner] = useState(readTimelineExpanded)
  const expanded = expandedProp ?? expandedInner
  const [selectedKeyRaw, setSelectedKey] = useState<KeyRef | null>(null)
  const [warning, setWarning] = useState<string | null>(null)
  const [lane, setLane] = useState<HTMLDivElement | null>(null)
  const laneWidth = useElementWidth(lane, 800)

  const selectedKey = selectedKeyRaw && keyExists(file, selectedKeyRaw) ? selectedKeyRaw : null
  const latest = useRef({ file, stage, selected, onCommit, selectedKey, time })
  latest.current = { file, stage, selected, onCommit, selectedKey, time }
  const expandedChange = useRef(onExpandedChange)
  expandedChange.current = onExpandedChange

  const setExpanded = useCallback((v: boolean) => {
    if (expandedChange.current) expandedChange.current(v)
    else setExpandedInner(v)
    writeExpanded(v)
  }, [])

  const playRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const onFocusRequest = () => {
      setExpanded(true)
      // After the closing dialog has handed focus back to its trigger.
      clearTimeout(timer)
      timer = setTimeout(() => playRef.current?.focus(), 60)
    }
    window.addEventListener(FOCUS_TIMELINE_EVENT, onFocusRequest)
    return () => {
      window.removeEventListener(FOCUS_TIMELINE_EVENT, onFocusRequest)
      clearTimeout(timer)
    }
  }, [setExpanded])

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
  const keyTimes = useMemo(() => [...new Set(file.timeline.tracks.flatMap((tr) => tr.keys.map((k) => k.t)))].sort((a, b) => a - b), [file.timeline.tracks])
  const shownTime = Math.min(Math.max(time, 0), duration)
  const frames = frameCount(duration, fps)
  const noStage = stage === null
  const keyHint = `at ${shownTime.toFixed(2)} s`

  const keyItems: MenuEntry[] = [
    { heading: selected ? `${selected}, ${keyHint}` : 'No instance selected' },
    ...INSTANCE_KEYS.map(({ property, label }): MenuEntry => ({
      label,
      icon: <DiamondIcon className="size-2.5 text-canvas-accent" />,
      disabled: selected === null,
      testId: `timeline-key-${property}`,
      onSelect: () => keyInstance(property),
    })),
    { separator: true },
    {
      label: 'Camera view',
      icon: <DiamondIcon className="size-2.5 text-axis-y" />,
      testId: 'timeline-key-camera',
      onSelect: keyCamera,
    },
  ]

  const scrubber = (compact: boolean) => (
    <Ruler
      duration={duration}
      fps={fps}
      time={shownTime}
      ticks={ticks}
      compact={compact}
      keyTimes={keyTimes}
      disabled={noStage}
      laneRef={setLane}
      onScrubStart={scrubStart}
      onSeek={seek}
    />
  )

  return (
    <TooltipProvider>
      <section
        data-testid="timeline"
        aria-label="Timeline"
        data-expanded={expanded || undefined}
        style={expanded ? { height: TIMELINE_HEIGHT_PX } : undefined}
        className="flex shrink-0 flex-col bg-card"
      >
        <div role="toolbar" aria-label="Timeline controls" className="flex h-11 shrink-0 items-center gap-2 px-2.5">
          {expanded && (
            <IconButton
              data-testid="timeline-start"
              label="Go to start"
              size="sm"
              disabled={noStage}
              icon={<IconStepBack size={14} />}
              onClick={() => goTo(0)}
            />
          )}
          <IconButton
            ref={playRef}
            data-testid="timeline-play"
            label={playing ? 'Pause' : 'Play'}
            variant="primary"
            size="sm"
            pressed={playing}
            shortcut="Space"
            disabled={noStage}
            icon={playing ? <IconPause size={14} /> : <IconPlay size={14} />}
            onClick={togglePlay}
            className="rounded-pill"
          />
          <span data-testid="timeline-time" className="min-w-[8.5rem] font-mono text-label text-fg tabular-nums">
            {formatTime(shownTime, duration, fps)}
          </span>
          {expanded && (
            <span data-testid="timeline-frame" title={`Frame at ${fps} fps`} className="min-w-14 font-mono text-label text-fg-muted tabular-nums">
              <span aria-hidden className="mr-1 font-sans text-caption font-medium text-fg-subtle">F</span>
              {frameAt(shownTime, fps)} / {frames}
            </span>
          )}

          {expanded ? (
            <div className="flex min-w-0 flex-1 justify-center px-1">
              {warning && (
                <div
                  role="status"
                  data-testid="timeline-warning"
                  className="flex h-6 min-w-0 items-center gap-1.5 rounded-inner bg-warning-soft pr-0.5 pl-2 text-label text-warning"
                >
                  <IconWarning size={14} className="shrink-0" />
                  <span className="truncate">{warning}</span>
                  <IconButton label="Dismiss" size="sm" tooltip={false} icon={<IconClose size={12} />} onClick={() => setWarning(null)} className="size-5 text-warning hover:text-warning" />
                </div>
              )}
            </div>
          ) : (
            scrubber(true)
          )}

          {expanded && (
            <>
              <DurationField value={duration} onCommit={setDuration} />
              <FpsToggle value={fps} onChange={(v: SceneTimeline['fps']) => commitTimeline(withFps(file, v))} />
              <IconButton
                data-testid="timeline-loop"
                label="Loop"
                size="sm"
                pressed={timeline.loop}
                icon={<LoopIcon className="size-3.5" />}
                onClick={() => commitTimeline(withLoop(file, !timeline.loop))}
              />
              <Separator />
            </>
          )}
          <Menu
            side="top"
            align="end"
            items={keyItems}
            trigger={
              <Button
                data-testid="timeline-key"
                aria-label="Key"
                size="sm"
                disabled={noStage}
                icon={<DiamondIcon className="size-2.5 text-canvas-accent" />}
                trailing={<IconChevronDown size={12} />}
              >
                Key
              </Button>
            }
          />
          <IconButton
            data-testid="timeline-collapse"
            label={expanded ? 'Collapse timeline' : 'Expand timeline'}
            aria-expanded={expanded}
            size="sm"
            icon={expanded ? <IconChevronDown size={14} /> : <IconChevronUp size={14} />}
            onClick={() => setExpanded(!expanded)}
          />
        </div>

        {expanded && (
          <div className="relative min-h-0 flex-1 overflow-x-hidden overflow-y-auto border-t border-line [scrollbar-gutter:stable]">
            <div className="relative min-h-full">
              <div className="sticky top-0 z-20 flex h-6 border-b border-line bg-card">
                <div className="flex shrink-0 items-center px-3 text-caption font-medium text-fg-subtle" style={{ width: LABEL_WIDTH_PX }}>
                  {groups.length === 0 ? 'Tracks' : `${groups.reduce((n, g) => n + g.rows.length, 0)} tracks`}
                </div>
                {scrubber(false)}
              </div>

              {/* second gridlines behind the rows */}
              <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 z-0" style={{ left: LABEL_WIDTH_PX }}>
                <div className={LANE_INSET_CLASS}>
                  {ticks.labels.map((l) => (
                    <span key={l.t} className="absolute inset-y-0 w-px bg-line/60" style={{ left: pct(l.t, duration) }} />
                  ))}
                </div>
              </div>

              {groups.length === 0 ? (
                <p className="relative m-0 px-3 py-3 text-label text-fg-muted">
                  No keyframes yet. Select an instance, move the playhead and open <b className="font-medium text-fg">Key</b> to record its{' '}
                  <b className="font-medium text-fg">Position</b>, <b className="font-medium text-fg">Rotation</b> or{' '}
                  <b className="font-medium text-fg">Scale</b>, or the <b className="font-medium text-fg">Camera view</b>.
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
                    className={cx('absolute inset-y-0 w-px -translate-x-1/2', noStage ? 'bg-fg-subtle' : 'bg-canvas-accent')}
                    style={{ left: pct(shownTime, duration) }}
                  />
                </div>
              </div>
            </div>
          </div>
        )}
      </section>
    </TooltipProvider>
  )
}

function Separator() {
  return <span aria-hidden className="mx-0.5 h-4 w-px shrink-0 bg-line" />
}
