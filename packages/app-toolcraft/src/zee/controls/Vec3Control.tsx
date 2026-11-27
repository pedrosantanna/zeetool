import * as React from 'react'
import { Input } from '@/toolcraft/ui'
import type { ToolcraftCustomControlRenderer } from '@/toolcraft/runtime/react'
import { FIELD_LABEL_CLASS } from './FieldRow'

export type Vec3 = [number, number, number]
export type Vec3Phase = 'live' | 'end' | 'cancel' | 'discrete'
const AXES = ['x', 'y', 'z'] as const

function round(n: number, precision: number): number {
  const f = 10 ** precision
  return Math.round(n * f) / f
}

interface Scrub {
  axis: number
  startX: number
  start: Vec3
  last: Vec3
  moved: boolean
}

/** Three-axis number control: type, Enter or blur commits; dragging an axis letter scrubs (live, end at pointer up);
 *  arrow keys step by `step` (Shift x10); Escape cancels to the start value. */
export function Vec3Field({
  label, value, step = 0.01, precision = 3, disabled, testId, onEdit,
}: {
  label: string
  value: readonly [number, number, number]
  step?: number
  precision?: number
  disabled?: boolean
  testId: string
  onEdit(v: Vec3, phase: Vec3Phase): void
}): React.JSX.Element {
  const fmt = (n: number) => String(round(n, precision))
  const [texts, setTexts] = React.useState<string[]>(() => value.map(fmt))
  const dirty = React.useRef<boolean[]>([false, false, false])
  const scrub = React.useRef<Scrub | null>(null)
  const valueRef = React.useRef(value)
  valueRef.current = value
  const onEditRef = React.useRef(onEdit)
  onEditRef.current = onEdit

  React.useEffect(() => {
    setTexts(value.map(fmt))
    dirty.current = [false, false, false]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value[0], value[1], value[2], precision])

  const withAxis = (i: number, n: number): Vec3 => {
    const next = [...valueRef.current] as Vec3
    next[i] = n
    return next
  }

  const commit = (i: number) => {
    if (!dirty.current[i]) return
    dirty.current[i] = false
    const raw = texts[i]!.trim()
    const n = raw === '' ? NaN : Number(raw)
    if (!Number.isFinite(n)) {
      setTexts((t) => t.map((x, j) => (j === i ? fmt(valueRef.current[i]!) : x)))
      return
    }
    onEdit(withAxis(i, round(n, precision)), 'discrete')
  }

  const endScrub = (phase: 'end' | 'cancel') => {
    const s = scrub.current
    scrub.current = null
    document.removeEventListener('keydown', onDocKey, true)
    if (!s || !s.moved) return
    onEditRef.current(phase === 'cancel' ? s.start : s.last, phase)
  }
  function onDocKey(e: KeyboardEvent) {
    if (e.key === 'Escape' && scrub.current) endScrub('cancel')
  }
  React.useEffect(() => () => document.removeEventListener('keydown', onDocKey, true), []) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div
      aria-disabled={disabled || undefined}
      className="flex w-full min-w-0 items-center gap-1"
      data-testid={testId}
      data-zee-vec3=""
    >
      <span className={FIELD_LABEL_CLASS}>{label}</span>
      {AXES.map((axis, i) => (
        <label
          className="flex min-w-0 flex-1 items-center gap-1 rounded-md bg-[color:color-mix(in_oklab,var(--foreground)_6%,transparent)] pl-1.5 data-[focus-visible]:ring-1 data-[focus-visible]:ring-[color:var(--ring,currentColor)]"
          key={axis}
        >
          <span
            className={`w-3 select-none text-[11px] font-medium text-[color:color-mix(in_oklab,var(--foreground)_55%,transparent)] ${disabled ? 'cursor-not-allowed' : 'cursor-ew-resize'}`}
            data-testid={`${testId}-${axis}-scrub`}
            onPointerCancel={() => endScrub('cancel')}
            onPointerDown={(e) => {
              if (disabled) return
              try { e.currentTarget.setPointerCapture?.(e.pointerId) } catch { /* not capturable */ }
              scrub.current = { axis: i, startX: e.clientX, start: [...valueRef.current] as Vec3, last: [...valueRef.current] as Vec3, moved: false }
              document.addEventListener('keydown', onDocKey, true)
            }}
            onPointerMove={(e) => {
              const s = scrub.current
              if (!s) return
              const delta = (e.clientX - s.startX) * step * (e.shiftKey ? 10 : 1)
              const next = [...s.start] as Vec3
              next[s.axis] = round(s.start[s.axis]! + delta, precision)
              s.last = next
              s.moved = true
              onEdit(next, 'live')
            }}
            onPointerUp={() => endScrub('end')}
          >
            {axis.toUpperCase()}
          </span>
          <Input
            aria-label={`${label} ${axis.toUpperCase()}`}
            className="h-7 min-w-0 border-0 bg-transparent px-1 text-xs tabular-nums shadow-none"
            data-testid={`${testId}-${axis}`}
            disabled={disabled}
            inputMode="decimal"
            onBlur={(e) => {
              e.currentTarget.parentElement?.removeAttribute('data-focus-visible')
              commit(i)
            }}
            onChange={(e) => {
              const v = e.target.value
              dirty.current[i] = true
              setTexts((t) => t.map((x, j) => (j === i ? v : x)))
            }}
            onFocus={(e) => e.currentTarget.parentElement?.setAttribute('data-focus-visible', '')}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                commit(i)
              } else if (e.key === 'Escape') {
                dirty.current[i] = false
                setTexts((t) => t.map((x, j) => (j === i ? fmt(valueRef.current[i]!) : x)))
              } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                e.preventDefault()
                const dir = e.key === 'ArrowUp' ? 1 : -1
                dirty.current[i] = false
                onEdit(withAxis(i, round(valueRef.current[i]! + dir * step * (e.shiftKey ? 10 : 1), precision)), 'discrete')
              }
            }}
            value={texts[i]}
          />
        </label>
      ))}
    </div>
  )
}

/** Vec3Field bound to the runtime's `setValue(value, { phase })`; a discrete edit sends no phase. */
export const Vec3Control: ToolcraftCustomControlRenderer = ({ value, setValue, control }) => {
  const v = (Array.isArray(value) && value.length === 3 ? value : [0, 0, 0]) as Vec3
  const label = typeof control.label === 'string' ? control.label : control.target
  return (
    <Vec3Field
      label={label}
      onEdit={(next, phase) => (phase === 'discrete' ? setValue(next) : setValue(next, { phase }))}
      testId={`zee-vec3-${control.target}`}
      value={v}
    />
  )
}
