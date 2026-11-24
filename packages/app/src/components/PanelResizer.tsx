import { useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { cx } from '../ui'

export const RESIZE_STEP = 16
export const RESIZE_STEP_LARGE = 64

export interface PanelResizerProps {
  /** Accessible name, e.g. "Resize library". */
  label: string
  /** Which edge of the panel the handle sits on: `end` for a left column, `start` for a right one. */
  edge: 'start' | 'end'
  width: number
  min: number
  max: number
  onWidthChange(width: number): void
  /** Double-click or Enter. */
  onReset(): void
  className?: string
}

/**
 * Drag handle on a side column's inner edge (a vertical `separator` with a value). Pointer drag
 * resizes; ArrowLeft/ArrowRight move the edge by 16 px (64 px with Shift), Home/End go to the
 * minimum/maximum, Enter and double-click restore the default width.
 */
export function PanelResizer({ label, edge, width, min, max, onWidthChange, onReset, className }: PanelResizerProps) {
  const drag = useRef<{ pointerId: number; startX: number; startWidth: number } | null>(null)
  // Moving the handle right grows a left column (`end` edge) and shrinks a right one.
  const sign = edge === 'end' ? 1 : -1

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    e.preventDefault()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    drag.current = { pointerId: e.pointerId, startX: e.clientX, startWidth: width }
  }
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || d.pointerId !== e.pointerId) return
    onWidthChange(d.startWidth + sign * (e.clientX - d.startX))
  }
  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.pointerId === e.pointerId) drag.current = null
  }
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? RESIZE_STEP_LARGE : RESIZE_STEP
    let next: number | null = null
    if (e.key === 'ArrowLeft') next = width - sign * step
    else if (e.key === 'ArrowRight') next = width + sign * step
    else if (e.key === 'Home') next = min
    else if (e.key === 'End') next = max
    else if (e.key === 'Enter') {
      e.preventDefault()
      onReset()
      return
    }
    if (next === null) return
    e.preventDefault()
    onWidthChange(Math.min(max, Math.max(min, next)))
  }

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={width}
      tabIndex={0}
      data-testid={`resizer-${label.toLowerCase().replace(/^resize /, '')}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onKeyDown={onKeyDown}
      onDoubleClick={onReset}
      className={cx(
        'group/resizer absolute inset-y-0 z-20 w-2 cursor-col-resize touch-none outline-none',
        edge === 'end' ? '-right-1' : '-left-1',
        className,
      )}
    >
      <span
        aria-hidden
        className="absolute inset-y-3 left-1/2 w-px -translate-x-1/2 rounded-pill bg-transparent transition-colors duration-150 ease-zee group-hover/resizer:bg-line-strong group-focus-visible/resizer:w-0.5 group-focus-visible/resizer:bg-ring group-active/resizer:bg-fg-subtle"
      />
    </div>
  )
}
