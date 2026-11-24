import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { ObjectFile } from '@zee-tool/engine'

export type Transform = ObjectFile['transform']
type Group = keyof Transform
type Axis = 'x' | 'y' | 'z'

const GROUPS: { group: Group; label: string; unit: string }[] = [
  { group: 'position', label: 'Position', unit: '' },
  { group: 'rotation', label: 'Rotation', unit: '°' },
  { group: 'scale', label: 'Scale', unit: '' },
]
const AXES: Axis[] = ['x', 'y', 'z']
const AXIS_COLOR: Record<Axis, string> = { x: 'text-axis-x', y: 'text-axis-y', z: 'text-axis-z' }

/** Scrub step per pointer pixel: units for position/scale, degrees for rotation. */
const BASE_STEP: Record<Group, number> = { position: 0.01, rotation: 0.5, scale: 0.01 }
/** Decimals kept while scrubbing (smallest step is base × 0.1). */
const SCRUB_DECIMALS: Record<Group, number> = { position: 4, rotation: 3, scale: 4 }
/** Decimals shown in the field. */
const DISPLAY_DECIMALS: Record<Group, number> = { position: 3, rotation: 2, scale: 3 }

export function scrubStep(group: Group, mods: { shiftKey: boolean; altKey: boolean }): number {
  return BASE_STEP[group] * (mods.shiftKey ? 10 : 1) * (mods.altKey ? 0.1 : 1)
}

function roundTo(v: number, decimals: number): number {
  const f = 10 ** decimals
  return Math.round(v * f) / f
}

function format(v: number, group: Group): string {
  return String(roundTo(v, DISPLAY_DECIMALS[group]))
}

/** Accepts '1.5', '1,5', ' -2 '. Returns null for anything that is not a finite number. */
function parse(text: string): number | null {
  const t = text.trim().replace(',', '.')
  if (t === '' || t === '-' || t === '.') return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

function withAxis(t: Transform, group: Group, axis: number, v: number): Transform {
  const vec = [...t[group]] as Transform[Group]
  vec[axis] = v
  return { ...t, [group]: vec }
}

function sameTransform(a: Transform, b: Transform): boolean {
  return (['position', 'rotation', 'scale'] as const).every((g) => a[g].every((v, i) => v === b[g][i]))
}

export interface TransformSectionProps {
  /** Committed value (what is on disk, as far as the app knows). */
  value: Transform
  /** Every intermediate change during a gesture (the Viewport wires this to `stage.applyTransform`). */
  onChange(next: Transform): void
  /** Once per gesture, at pointer-up / blur / Enter, when the value changed (wired to `saveObject`). */
  onCommit(next: Transform): void
  /**
   * Called instead of `onCommit` when `externalChange` moved during the gesture: the file changed on
   * disk, so the app re-reads it and shows the disk values. `pending` is the gesture's last value.
   */
  onReload(pending: Transform): void
  /** Counter the app bumps on every `object-changed` event for this object's path. */
  externalChange: number
  /** Tells the app a gesture started or ended, so it can hold back re-fetches while one is active. */
  onGestureChange?(active: boolean): void
  disabled?: boolean
}

interface Gesture {
  start: Transform
  current: Transform
  externalAtStart: number
}

interface Scrub {
  pointerId: number
  lastX: number
  group: Group
  axis: number
}

/**
 * Position / rotation (degrees) / scale fields. A gesture is a run of typed edits ended by Enter or
 * blur, or one pointer drag on an axis label (scrub: 0.01 units or 0.5° per px, Shift ×10, Alt ×0.1).
 */
export function TransformSection(props: TransformSectionProps) {
  const { value, disabled = false } = props
  const latest = useRef(props)
  latest.current = props

  const gesture = useRef<Gesture | null>(null)
  const scrub = useRef<Scrub | null>(null)
  const [live, setLive] = useState<Transform | null>(null)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [scrubbing, setScrubbing] = useState<string | null>(null)
  const shown = live ?? value

  // Unmounted mid-gesture (tab closed or switched): drop the gesture, but release the app's hold.
  useEffect(
    () => () => {
      if (gesture.current) latest.current.onGestureChange?.(false)
      gesture.current = null
    },
    [],
  )

  const update = (next: Transform) => {
    if (!gesture.current) {
      const p = latest.current
      gesture.current = { start: p.value, current: p.value, externalAtStart: p.externalChange }
      p.onGestureChange?.(true)
    }
    gesture.current.current = next
    setLive(next)
    latest.current.onChange(next)
  }

  const end = (mode: 'commit' | 'cancel') => {
    const g = gesture.current
    if (!g) return
    gesture.current = null
    setLive(null)
    const p = latest.current
    p.onGestureChange?.(false)
    const external = p.externalChange !== g.externalAtStart
    if (mode === 'cancel') {
      if (external) p.onReload(g.start)
      else p.onChange(g.start)
      return
    }
    if (external) p.onReload(g.current)
    else if (!sameTransform(g.current, g.start)) p.onCommit(g.current)
  }

  const clearDraft = (key: string) =>
    setDrafts((d) => {
      if (!(key in d)) return d
      const { [key]: _, ...rest } = d
      return rest
    })

  const onScrubDown = (e: PointerEvent<HTMLSpanElement>, group: Group, axis: number) => {
    if (disabled || e.button !== 0) return
    e.preventDefault()
    // Finish a typed edit in another field before starting a drag (its blur commits it).
    const focused = document.activeElement
    if (focused instanceof HTMLElement && focused.tagName === 'INPUT') focused.blur()
    if (typeof e.currentTarget.setPointerCapture === 'function') e.currentTarget.setPointerCapture(e.pointerId)
    scrub.current = { pointerId: e.pointerId, lastX: e.clientX, group, axis }
    setScrubbing(`${group}-${AXES[axis]}`)
  }

  const onScrubMove = (e: PointerEvent<HTMLSpanElement>) => {
    const s = scrub.current
    if (!s || e.pointerId !== s.pointerId) return
    const dx = e.clientX - s.lastX
    if (dx === 0) return
    s.lastX = e.clientX
    const base = gesture.current?.current ?? latest.current.value
    const next = roundTo(base[s.group][s.axis]! + dx * scrubStep(s.group, e), SCRUB_DECIMALS[s.group])
    update(withAxis(base, s.group, s.axis, next))
  }

  const onScrubEnd = (e: PointerEvent<HTMLSpanElement>) => {
    const s = scrub.current
    if (!s || e.pointerId !== s.pointerId) return
    scrub.current = null
    setScrubbing(null)
    end('commit')
  }

  const onType = (key: string, group: Group, axis: number, text: string) => {
    setDrafts((d) => ({ ...d, [key]: text }))
    const n = parse(text)
    if (n === null) return
    const base = gesture.current?.current ?? latest.current.value
    update(withAxis(base, group, axis, n))
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>, key: string) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      clearDraft(key)
      end('commit')
      e.currentTarget.select()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      clearDraft(key)
      end('cancel')
    }
  }

  return (
    <div className="flex flex-col gap-1.5" aria-disabled={disabled || undefined}>
      {GROUPS.map(({ group, label, unit }, row) => (
        <div key={group} className="grid grid-cols-[56px_1fr_1fr_1fr] items-center gap-1">
          <span className="truncate text-muted">{label}</span>
          {AXES.map((axis, i) => {
            const key = `${group}-${axis}`
            const draft = drafts[key]
            const invalid = draft !== undefined && parse(draft) === null
            return (
              <div
                key={axis}
                data-invalid={invalid || undefined}
                data-scrubbing={scrubbing === key || undefined}
                className="group/field flex h-6 min-w-0 items-center rounded-sm border border-transparent bg-panel-raised hover:border-border focus-within:border-accent data-[invalid]:border-danger data-[scrubbing]:border-accent has-[:disabled]:opacity-40 has-[:disabled]:hover:border-transparent"
              >
                <span
                  data-testid={`transform-${key}-scrub`}
                  aria-hidden
                  title={disabled ? undefined : `Drag to change ${label.toLowerCase()} ${axis.toUpperCase()} (Shift ×10, Alt ×0.1)`}
                  onPointerDown={(e) => onScrubDown(e, group, i)}
                  onPointerMove={onScrubMove}
                  onPointerUp={onScrubEnd}
                  onPointerCancel={onScrubEnd}
                  onLostPointerCapture={onScrubEnd}
                  className={`grid h-full w-5 shrink-0 cursor-ew-resize touch-none place-items-center text-[10px] font-semibold uppercase select-none ${AXIS_COLOR[axis]} hover:bg-border/60 active:bg-border group-has-[:disabled]/field:cursor-default`}
                >
                  {axis}
                </span>
                <input
                  data-testid={`transform-${key}`}
                  aria-label={`${label} ${axis.toUpperCase()}`}
                  aria-invalid={invalid || undefined}
                  inputMode="decimal"
                  autoComplete="off"
                  spellCheck={false}
                  disabled={disabled}
                  tabIndex={0}
                  data-row={row}
                  value={draft ?? format(shown[group][i]!, group)}
                  onChange={(e) => onType(key, group, i, e.target.value)}
                  onKeyDown={(e) => onKeyDown(e, key)}
                  onFocus={(e) => e.currentTarget.select()}
                  onBlur={() => {
                    clearDraft(key)
                    end('commit')
                  }}
                  className="h-full w-full min-w-0 bg-transparent pr-1 tabular-nums text-foreground outline-none disabled:cursor-not-allowed"
                />
                {unit && <span className="pr-1 text-muted select-none">{unit}</span>}
              </div>
            )
          })}
        </div>
      ))}
    </div>
  )
}
