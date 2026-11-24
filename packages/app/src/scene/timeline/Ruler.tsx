import { memo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { clampTime, frameAt, snapToFrame, type RulerTicks } from './model'

/** Horizontal inset of every lane (ruler, track rows, playhead) so keys at 0 and at the end stay whole. */
export const LANE_INSET_PX = 10
export const LANE_INSET_CLASS = 'absolute inset-y-0 left-[10px] right-[10px]'

export const pct = (t: number, duration: number): string => `${(clampTime(t, duration) / duration) * 100}%`

export interface RulerProps {
  duration: number
  fps: number
  time: number
  ticks: RulerTicks
  disabled: boolean
  /** The lane box, measured by the panel for tick density. */
  laneRef(el: HTMLDivElement | null): void
  /** A scrub (pointer or keyboard) begins: the panel pauses playback. */
  onScrubStart(): void
  /** Seek to `t` (already snapped to a frame). */
  onSeek(t: number): void
}

/**
 * Seconds labels, frame ticks and the playhead handle. The whole ruler is the scrubber: press and
 * drag to seek live (pointer capture keeps the drag when the pointer leaves it); arrow keys step a
 * frame (Shift: a second), Home/End jump to the ends.
 */
export function Ruler({ duration, fps, time, ticks, disabled, laneRef, onScrubStart, onSeek }: RulerProps) {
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
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endScrub}
      onPointerCancel={endScrub}
      onKeyDown={onKeyDown}
      className="group/ruler relative h-full min-w-0 flex-1 cursor-ew-resize touch-none overflow-hidden outline-none select-none hover:bg-panel-raised/40 focus-visible:bg-accent/10 aria-disabled:cursor-default aria-disabled:hover:bg-transparent data-[scrubbing]:bg-accent/10"
    >
      <div
        data-lane
        ref={(el) => {
          lane.current = el
          laneRef(el)
        }}
        className={LANE_INSET_CLASS}
      >
        <TickLayer ticks={ticks} duration={duration} />
        <span
          aria-hidden
          style={{ left: pct(shown, duration) }}
          className="pointer-events-none absolute top-0 h-[9px] w-[11px] -translate-x-1/2 rounded-b-[3px] bg-accent shadow-[0_1px_2px_rgba(0,0,0,0.5)] group-data-[scrubbing]/ruler:scale-110 group-aria-disabled/ruler:bg-muted"
        />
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
          className={`pointer-events-none absolute bottom-0 w-px ${isMajor(t) ? 'h-2 bg-muted/70' : 'h-1 bg-border'}`}
        />
      ))}
      {ticks.labels.map((l, i) => {
        const atEnd = i > 0 && duration - l.t < step * 0.35
        return (
          <span
            key={l.t}
            data-testid="timeline-ruler-label"
            style={{ left: pct(l.t, duration) }}
            className={`pointer-events-none absolute top-[3px] text-[10px] leading-none text-muted tabular-nums ${atEnd ? '-translate-x-full pr-[3px]' : 'pl-[3px]'}`}
          >
            {l.label}
          </span>
        )
      })}
    </>
  )
})
