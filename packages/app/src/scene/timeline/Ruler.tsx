import { memo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { cx } from '../../ui'
import { clampTime, frameAt, snapToFrame, type RulerTicks } from './model'

/** Horizontal inset of every lane (ruler, track rows, playhead) so keys at 0 and at the end stay whole. */
export const LANE_INSET_PX = 10
export const LANE_INSET_CLASS = 'absolute inset-y-0 left-[10px] right-[10px]'

export const pct = (t: number, duration: number): string => `${(clampTime(t, duration) / duration) * 100}%`

export interface RulerProps {
  duration: number
  fps: number
  time: number
  /** Seconds labels and frame ticks (the expanded ruler). */
  ticks: RulerTicks
  /** Compact scrubber: a slim track with a tick per key instead of labels. */
  compact?: boolean
  /** Times of every key, drawn as ticks on the compact track. */
  keyTimes?: number[]
  disabled: boolean
  /** The lane box, measured by the panel for tick density. */
  laneRef(el: HTMLDivElement | null): void
  /** A scrub (pointer or keyboard) begins: the panel pauses playback. */
  onScrubStart(): void
  /** Seek to `t` (already snapped to a frame). */
  onSeek(t: number): void
}

/**
 * The scrubber. Press and drag to seek live (pointer capture keeps the drag when the pointer
 * leaves it); arrow keys step a frame (Shift: a second), Home/End jump to the ends. Expanded it is
 * the ruler (seconds labels, frame ticks, playhead handle); compact it is a slim track with a tick
 * per key.
 */
export function Ruler({ duration, fps, time, ticks, compact = false, keyTimes = [], disabled, laneRef, onScrubStart, onSeek }: RulerProps) {
  const lane = useRef<HTMLDivElement | null>(null)
  const [scrubbing, setScrubbing] = useState<number | null>(null)

  const timeAt = (clientX: number): number | null => {
    const rect = lane.current?.getBoundingClientRect()
    if (!rect || rect.width <= 0) return null
    return snapToFrame(((clientX - rect.left) / rect.width) * duration, fps, duration)
  }

  const seekTo = (clientX: number) => {
    const t = timeAt(clientX)
    if (t !== null) onSeek(t)
  }

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (disabled || e.button !== 0) return
    e.preventDefault()
    e.currentTarget.focus()
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      /* not supported (jsdom) */
    }
    setScrubbing(e.pointerId)
    onScrubStart()
    seekTo(e.clientX)
  }
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (scrubbing === e.pointerId) seekTo(e.clientX)
  }
  const endScrub = (e: PointerEvent<HTMLDivElement>) => {
    if (scrubbing !== e.pointerId) return
    setScrubbing(null)
    try {
      e.currentTarget.releasePointerCapture(e.pointerId)
    } catch {
      /* not captured */
    }
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (disabled || e.metaKey || e.ctrlKey || e.altKey) return
    const frame = frameAt(time, fps)
    const second = e.shiftKey ? fps : 1
    let next: number | null = null
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = (frame + second) / fps
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = (frame - second) / fps
    else if (e.key === 'PageUp') next = (frame + fps) / fps
    else if (e.key === 'PageDown') next = (frame - fps) / fps
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = duration
    if (next === null) return
    e.preventDefault()
    onScrubStart()
    onSeek(snapToFrame(next, fps, duration))
  }

  const shown = clampTime(time, duration)
  return (
    <div
      data-testid="timeline-scrubber"
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label="Playhead"
      aria-orientation="horizontal"
      aria-valuemin={0}
      aria-valuemax={duration}
      aria-valuenow={shown}
      aria-valuetext={`${shown.toFixed(2)} s, frame ${frameAt(shown, fps)}`}
      aria-disabled={disabled || undefined}
      data-scrubbing={scrubbing !== null || undefined}
      data-compact={compact || undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endScrub}
      onPointerCancel={endScrub}
      onKeyDown={onKeyDown}
      className={cx(
        'group/ruler relative min-w-0 flex-1 cursor-ew-resize touch-none overflow-hidden zee-focus select-none aria-disabled:cursor-default',
        compact ? 'h-7 rounded-control hover:bg-hover aria-disabled:hover:bg-transparent' : 'h-full hover:bg-hover/60 aria-disabled:hover:bg-transparent',
      )}
    >
      <div
        data-lane
        ref={(el) => {
          lane.current = el
          laneRef(el)
        }}
        className={LANE_INSET_CLASS}
      >
        {compact ? (
          <>
            <span aria-hidden className="pointer-events-none absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-pill bg-field" />
            <span
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-0 h-1 -translate-y-1/2 rounded-pill bg-fill-strong"
              style={{ width: pct(shown, duration) }}
            />
            {keyTimes.map((t) => (
              <span
                key={t}
                aria-hidden
                data-testid="timeline-key-tick"
                style={{ left: pct(t, duration) }}
                className="pointer-events-none absolute top-1/2 size-[7px] -translate-x-1/2 -translate-y-1/2 rotate-45 rounded-[1.5px] border border-card bg-fg-muted"
              />
            ))}
            <span
              aria-hidden
              style={{ left: pct(shown, duration) }}
              className="pointer-events-none absolute top-1/2 h-4 w-[3px] -translate-x-1/2 -translate-y-1/2 rounded-pill bg-canvas-accent shadow-xs group-data-[scrubbing]/ruler:h-[18px] group-aria-disabled/ruler:bg-fg-subtle"
            />
          </>
        ) : (
          <>
            <TickLayer ticks={ticks} duration={duration} />
            <span
              aria-hidden
              style={{ left: pct(shown, duration) }}
              className="pointer-events-none absolute top-0 h-[9px] w-[11px] -translate-x-1/2 rounded-b-[3px] bg-canvas-accent shadow-xs group-data-[scrubbing]/ruler:scale-110 group-aria-disabled/ruler:bg-fg-subtle"
            />
          </>
        )}
      </div>
    </div>
  )
}

const TickLayer = memo(function TickLayer({ ticks, duration }: { ticks: RulerTicks; duration: number }) {
  const step = ticks.labelStep
  const isMajor = (t: number) => Math.abs(t / step - Math.round(t / step)) < 1e-6
  return (
    <>
      {ticks.ticks.map((t) => (
        <span
          key={t}
          aria-hidden
          style={{ left: pct(t, duration) }}
          className={`pointer-events-none absolute bottom-0 w-px ${isMajor(t) ? 'h-2 bg-fg-subtle' : 'h-1 bg-line'}`}
        />
      ))}
      {ticks.labels.map((l, i) => {
        const atEnd = i > 0 && duration - l.t < step * 0.35
        return (
          <span
            key={l.t}
            data-testid="timeline-ruler-label"
            style={{ left: pct(l.t, duration) }}
            className={`pointer-events-none absolute top-[3px] text-caption leading-none text-fg-muted tabular-nums ${atEnd ? '-translate-x-full pr-[3px]' : 'pl-[3px]'}`}
          >
            {l.label}
          </span>
        )
      })}
    </>
  )
})
