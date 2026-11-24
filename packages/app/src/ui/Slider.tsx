import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { parseNumber, roundTo, scrubMultiplier, type ScrubModifiers } from '../state/gesture'
import { cx } from './theme'

export interface SliderProps {
  /** Visible label inside the track, and the slider's accessible name. */
  label: string
  value: number
  /** Every live change (drag, key press, typed value on Enter). */
  onChange(v: number): void
  /**
   * End of a gesture, once: pointer-up after a drag, key-up after arrow keys (one commit per held
   * key), Enter or blur after typing. Called only when the gesture emitted at least one `onChange`,
   * with the gesture's final value (which may equal the start value; compare if that matters).
   */
  onCommit?(v: number): void
  /** Track range. Without both, the slider is an unbounded scrub field (no fill). */
  min?: number
  max?: number
  /** Value per arrow key, and per pixel of drag when unbounded. Default 1 for integers, else 0.01. */
  step?: number
  integer?: boolean
  /** Suffix after the value (`°`, `m`, `%`). */
  unit?: string
  /** Custom value text (overrides the default rounding and unit). */
  format?(v: number): string
  disabled?: boolean
  /** `true` marks the field invalid; a string also shows the message under it. */
  error?: boolean | string
  hideLabel?: boolean
  /**
   * `track` (default): label and value inside a filled track. `field`: a bordered 32 px numeric field,
   * value right-aligned with its unit, for "label left · control right" rows (label hidden; still the
   * accessible name). Both scrub by dragging and share the keyboard and commit rules.
   */
  variant?: 'track' | 'field'
  testId?: string
  className?: string
}

const KEY_DELTA: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 }
/** Pixels of movement before a press becomes a drag (so a double-click never nudges the value). */
const DRAG_THRESHOLD = 3

export function decimalsOf(step: number): number {
  const s = String(step)
  const exp = /e-(\d+)$/.exec(s)
  if (exp) return Number(exp[1])
  return s.split('.')[1]?.length ?? 0
}

interface Drag {
  pointerId: number
  startX: number
  lastX: number
  moved: boolean
  changed: boolean
  acc: number
  emitted: number
}

/**
 * Inspector slider: a track with the label on the left, the value on the right and the filled range
 * behind both. Drag anywhere on it to scrub (Shift ×10, Alt ×0.1, relative so it never jumps);
 * arrow keys step (same modifiers), PageUp/PageDown ×10, Home/End go to min/max; double-click or
 * Enter types a value (Enter commits, Escape cancels).
 */
export function Slider({
  label,
  value,
  onChange,
  onCommit,
  min,
  max,
  step: stepProp,
  integer = false,
  unit = '',
  format,
  disabled = false,
  error,
  hideLabel: hideLabelProp = false,
  variant = 'track',
  testId,
  className,
}: SliderProps) {
  const id = useId()
  const root = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  /** Value during a run of key presses (so repeats accumulate before the parent re-renders). */
  const keyRun = useRef<number | null>(null)
  const [scrubbing, setScrubbing] = useState(false)
  const [draft, setDraftState] = useState<string | null>(null)
  /** Mirrors `draft` synchronously: Enter's refocus blurs the input before React re-renders. */
  const draftRef = useRef<string | null>(null)
  const setDraft = (d: string | null) => {
    draftRef.current = d
    setDraftState(d)
  }

  const isField = variant === 'field'
  const hideLabel = hideLabelProp || isField
  const step = stepProp ?? (integer ? 1 : 0.01)
  const decimals = decimalsOf(step)
  const bounded = min !== undefined && max !== undefined && max > min
  const clamp = (n: number) => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n))
  /** Snap to the value grid: integers, or one decimal finer than `step` (so Alt still moves). */
  const quantize = (n: number) => (integer ? Math.round(clamp(n)) : roundTo(clamp(n), decimals + 1))
  /** Letters get a space ("3 px"); symbols attach ("45°", "5%"). */
  const suffix = unit && /^[a-z]/i.test(unit) ? ` ${unit}` : unit
  const text = (v: number) => (format ? format(v) : `${integer ? Math.round(v) : roundTo(v, decimals)}${suffix}`)
  const pct = bounded ? ((clamp(value) - min) / (max - min)) * 100 : 0
  const invalidDraft = draft !== null && parseNumber(draft) === null
  const invalid = Boolean(error) || invalidDraft
  const message = typeof error === 'string' ? error : invalidDraft ? 'Enter a number' : null

  // --- pointer scrub -------------------------------------------------------------------------
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (disabled || draft !== null || e.button !== 0) return
    e.preventDefault()
    root.current?.focus({ preventScroll: true })
    if (typeof e.currentTarget.setPointerCapture === 'function') e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { pointerId: e.pointerId, startX: e.clientX, lastX: e.clientX, moved: false, changed: false, acc: value, emitted: value }
  }

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || e.pointerId !== d.pointerId) return
    if (!d.moved) {
      if (Math.abs(e.clientX - d.startX) < DRAG_THRESHOLD) return
      d.moved = true
      d.lastX = d.startX
      setScrubbing(true)
    }
    const dx = e.clientX - d.lastX
    if (dx === 0) return
    d.lastX = e.clientX
    const width = root.current?.getBoundingClientRect().width ?? 0
    const perPx = bounded && width > 0 ? (max - min) / width : step
    d.acc = clamp(d.acc + dx * perPx * scrubMultiplier(e))
    const next = quantize(d.acc)
    if (next === d.emitted) return
    d.emitted = next
    d.changed = true
    onChange(next)
  }

  const endDrag = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || e.pointerId !== d.pointerId) return
    drag.current = null
    setScrubbing(false)
    if (d.changed) onCommit?.(d.emitted)
  }

  // --- keyboard ------------------------------------------------------------------------------
  const finishKeyRun = () => {
    const v = keyRun.current
    if (v === null) return
    keyRun.current = null
    onCommit?.(v)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (disabled || draft !== null) return
    if (e.key === 'Enter' || e.key === 'F2') {
      e.preventDefault()
      setDraft(String(integer ? Math.round(value) : roundTo(value, decimals)))
      return
    }
    let next: number | null = null
    const from = keyRun.current ?? value
    if (e.key in KEY_DELTA) {
      const mods: ScrubModifiers = { shiftKey: e.shiftKey, altKey: e.altKey }
      const unitStep = integer ? Math.max(1, step * scrubMultiplier(mods)) : step * scrubMultiplier(mods)
      next = quantize(from + KEY_DELTA[e.key]! * unitStep)
    } else if (e.key === 'Home' && min !== undefined) next = min
    else if (e.key === 'End' && max !== undefined) next = max
    else return
    e.preventDefault()
    if (next === from) return
    keyRun.current = next
    onChange(next)
  }

  const onKeyUp = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key in KEY_DELTA || e.key === 'Home' || e.key === 'End') finishKeyRun()
  }

  // --- typed value ---------------------------------------------------------------------------
  const commitDraft = () => {
    const current = draftRef.current
    if (current === null) return
    const n = parseNumber(current)
    if (n === null) return false
    setDraft(null)
    const next = quantize(n)
    if (next !== value) {
      onChange(next)
      onCommit?.(next)
    }
    root.current?.focus({ preventScroll: true })
    return true
  }

  const valueText = text(value)

  return (
    <div className={cx('flex min-w-0 flex-col gap-1', isField && 'w-full', className)}>
      <div
        ref={root}
        role={isField ? 'spinbutton' : 'slider'}
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-valuenow={value}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuetext={valueText}
        aria-orientation={isField ? undefined : 'horizontal'}
        aria-disabled={disabled || undefined}
        aria-invalid={invalid || undefined}
        aria-describedby={message ? `${id}-msg` : undefined}
        data-testid={testId}
        data-scrubbing={scrubbing || undefined}
        data-invalid={invalid || undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onLostPointerCapture={endDrag}
        onKeyDown={onKeyDown}
        onKeyUp={onKeyUp}
        onBlur={finishKeyRun}
        onDoubleClick={() => !disabled && setDraft(String(integer ? Math.round(value) : roundTo(value, decimals)))}
        className={cx(
          'group/slider relative flex min-w-0 cursor-ew-resize touch-none items-center overflow-hidden rounded-control select-none zee-focus zee-transition',
          isField
            ? 'h-8 border border-line bg-card text-body shadow-xs hover:border-line-strong data-scrubbing:border-line-strong'
            : 'h-7 bg-field text-label hover:bg-field-hover data-scrubbing:bg-field-hover',
          'data-invalid:border-danger data-invalid:ring-1 data-invalid:ring-danger data-invalid:ring-inset',
          disabled && 'pointer-events-none cursor-default opacity-40',
        )}
      >
        {bounded && !isField && (
          <span
            aria-hidden
            className="pointer-events-none absolute inset-y-0 left-0 bg-fill transition-[background-color] duration-120 group-hover/slider:bg-fill-strong group-data-scrubbing/slider:bg-fill-strong"
            style={{ width: `${pct}%` }}
          />
        )}
        {!hideLabel && <span className="relative min-w-0 flex-1 truncate pl-2.5 text-fg-muted group-hover/slider:text-fg">{label}</span>}
        {draft === null ? (
          <span className={cx('relative shrink-0 pr-2.5 text-fg zee-numeric', hideLabel && 'flex-1 pl-2.5 text-right')}>{valueText}</span>
        ) : (
          <input
            autoFocus
            aria-label={`${label} value`}
            aria-invalid={invalidDraft || undefined}
            inputMode="decimal"
            autoComplete="off"
            spellCheck={false}
            value={draft}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => setDraft(e.target.value)}
            onPointerDown={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              e.stopPropagation()
              if (e.key === 'Enter') {
                e.preventDefault()
                commitDraft()
              } else if (e.key === 'Escape') {
                e.preventDefault()
                setDraft(null)
                root.current?.focus({ preventScroll: true })
              }
            }}
            onBlur={() => {
              if (commitDraft() === false) setDraft(null)
            }}
            className={cx(
              'relative mr-1 h-5 min-w-0 cursor-text rounded-[4px] bg-card px-1.5 text-right text-fg ring-1 ring-ring outline-none zee-numeric aria-invalid:ring-danger',
              hideLabel ? 'ml-1 flex-1' : 'w-20',
            )}
          />
        )}
      </div>
      {message && (
        <span id={`${id}-msg`} className="px-0.5 text-caption text-danger">
          {message}
        </span>
      )}
    </div>
  )
}

/** Bordered numeric field ("3 px", "5%") for label-left rows: a `field` Slider (scrub, keys, typing). */
export function NumberField(props: Omit<SliderProps, 'variant' | 'hideLabel'>) {
  return <Slider {...props} variant="field" />
}
