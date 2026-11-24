import { useState, type KeyboardEvent } from 'react'
import type { ObjectFile } from '@zee-tool/engine'
import { parseNumber, roundTo, scrubMultiplier, useGesture, useScrub, type ScrubModifiers } from '../state/gesture'
import { FIELD_CLASS, FIELD_INPUT_CLASS, SCRUB_HANDLE_CLASS } from './ParamField'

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

export function scrubStep(group: Group, mods: ScrubModifiers): number {
  return BASE_STEP[group] * scrubMultiplier(mods)
}

function format(v: number, group: Group): string {
  return String(roundTo(v, DISPLAY_DECIMALS[group]))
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

/**
 * Position / rotation (degrees) / scale fields. A gesture is a run of typed edits ended by Enter or
 * blur, or one pointer drag on an axis label (scrub: 0.01 units or 0.5° per px, Shift ×10, Alt ×0.1).
 */
export function TransformSection(props: TransformSectionProps) {
  const { value, disabled = false } = props
  const gesture = useGesture<Transform>({
    value,
    externalChange: props.externalChange,
    onChange: (t) => props.onChange(t),
    onCommit: (t) => props.onCommit(t),
    onReload: (t) => props.onReload(t),
    onGestureChange: (on) => props.onGestureChange?.(on),
    equals: sameTransform,
  })
  const { update, end } = gesture
  const { scrubbing, bind } = useScrub({ disabled, onEnd: () => end('commit') })
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const shown = gesture.live ?? value

  const clearDraft = (key: string) =>
    setDrafts((d) => {
      if (!(key in d)) return d
      const { [key]: _, ...rest } = d
      return rest
    })

  const onScrub = (group: Group, axis: number) => (dx: number, mods: ScrubModifiers) => {
    const base = gesture.current()
    const next = roundTo(base[group][axis]! + dx * scrubStep(group, mods), SCRUB_DECIMALS[group])
    update(withAxis(base, group, axis, next))
  }

  const onType = (key: string, group: Group, axis: number, text: string) => {
    setDrafts((d) => ({ ...d, [key]: text }))
    const n = parseNumber(text)
    if (n === null) return
    update(withAxis(gesture.current(), group, axis, n))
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
            const invalid = draft !== undefined && parseNumber(draft) === null
            return (
              <div
                key={axis}
                data-invalid={invalid || undefined}
                data-scrubbing={scrubbing === key || undefined}
                className={FIELD_CLASS}
              >
                <span
                  data-testid={`transform-${key}-scrub`}
                  aria-hidden
                  title={disabled ? undefined : `Drag to change ${label.toLowerCase()} ${axis.toUpperCase()} (Shift ×10, Alt ×0.1)`}
                  {...bind(key, onScrub(group, i))}
                  className={`${SCRUB_HANDLE_CLASS} ${AXIS_COLOR[axis]}`}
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
                  className={FIELD_INPUT_CLASS}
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
