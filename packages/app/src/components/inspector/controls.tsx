import type { ReactNode } from 'react'
import { BUILTIN_TEXTURES, type ParamDef, type ParamValue } from '@zee-tool/engine'
import { useGesture } from '../../state/gesture'
import { NumberField, Row, Select, Switch } from '../../ui'

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

export interface EditOptions<T> {
  /** Committed value (the file's). */
  value: T
  /** The app's per-path counter of outside changes (disk wins at a gesture's end). */
  externalChange: number
  /** Live value during a gesture: to the Stage, not the file. */
  live(v: T): void
  /** End of a gesture or a discrete edit: saves the file (one undo entry). */
  commit(v: T): void
  /** End of a gesture after the file changed on disk: the app re-reads it. */
  reload(v: T): void
  onGestureChange?(active: boolean): void
}

export interface Edit<T> {
  /** The value as shown: the gesture's live value, else the file's. */
  shown: T
  /** Live edit (starts a gesture); `patch` builds on the latest value. */
  update(patch: (base: T) => T): void
  /** Ends the active gesture. */
  end(mode: 'commit' | 'cancel'): void
  /** Discrete edit: ends any gesture, then commits `patch(latest)` once if it changed. */
  set(patch: (base: T) => T): void
}

/** One value of a file edited with gestures (sliders) and discrete picks (cards, swatches, switches). */
export function useEdit<T>(opts: EditOptions<T>): Edit<T> {
  const gesture = useGesture<T>({
    value: opts.value,
    externalChange: opts.externalChange,
    onChange: opts.live,
    onCommit: opts.commit,
    onReload: opts.reload,
    onGestureChange: opts.onGestureChange,
    equals: same,
  })
  return {
    shown: gesture.live ?? opts.value,
    update: (patch) => gesture.update(patch(gesture.current())),
    end: (mode) => gesture.end(mode),
    set: (patch) => {
      const base = gesture.current()
      gesture.end('commit')
      const next = patch(base)
      if (same(next, opts.value)) return
      opts.live(next)
      opts.commit(next)
    },
  }
}

/** Number field for a ParamDef in a label-left row; `%` defs (0..1 softness) show percent. */
export function ParamRow({
  def,
  value,
  onLive,
  onCommit,
  testId,
}: {
  def: ParamDef
  value: ParamValue | undefined
  onLive(v: ParamValue): void
  onCommit(v: ParamValue): void
  testId?: string
}) {
  const v = value ?? def.default
  if (def.type === 'number') {
    const percent = def.min === 0 && def.max === 1
    const unit = def.key === 'outlinePx' ? 'px' : percent ? '%' : ''
    return (
      <Row label={def.label}>
        <NumberField
          label={def.label}
          testId={testId}
          value={percent ? Number(v) * 100 : Number(v)}
          min={percent ? 0 : def.min}
          max={percent ? 100 : def.max}
          step={percent ? 1 : def.step}
          integer={def.integer || percent}
          unit={unit}
          onChange={(n) => onLive(percent ? n / 100 : n)}
          onCommit={(n) => onCommit(percent ? n / 100 : n)}
          className="w-full"
        />
      </Row>
    )
  }
  if (def.type === 'texture') {
    const options = BUILTIN_TEXTURES.map((t) => ({ value: t.ref, label: t.label }))
    if (!options.some((o) => o.value === v)) options.push({ value: String(v), label: String(v).replace(/^.*\//, '') })
    return (
      <Row label={def.label}>
        <Select label={def.label} testId={testId} value={String(v)} options={options} onChange={(t) => onCommit(t)} className="w-full" />
      </Row>
    )
  }
  if (def.type === 'boolean') {
    return (
      <Row label={def.label}>
        <Switch label={def.label} testId={testId} checked={Boolean(v)} onChange={(b) => onCommit(b)} />
      </Row>
    )
  }
  return null
}

/** A switch with its label taking the row (long labels wrap instead of truncating). */
export function SwitchRow({
  label,
  checked,
  onChange,
  disabled,
  testId,
  children,
}: {
  label: string
  checked: boolean
  onChange(v: boolean): void
  disabled?: boolean
  testId?: string
  /** Extra control before the switch (a Replay button, a width field). */
  children?: ReactNode
}) {
  return (
    <div className="flex min-h-8 items-center gap-3">
      <span className="min-w-0 flex-1 text-label text-pretty text-fg-muted">{label}</span>
      {children}
      <Switch label={label} testId={testId} checked={checked} disabled={disabled} onChange={onChange} />
    </div>
  )
}

/** Muted one-liner under a group of controls. */
export function Note({ children, testId }: { children: ReactNode; testId?: string }) {
  return (
    <p data-testid={testId} className="m-0 text-label text-pretty text-fg-muted">
      {children}
    </p>
  )
}

/** Section body with a top-level empty/notice line. */
export function Empty({ children }: { children: ReactNode }) {
  return <p className="m-0 px-4 py-6 text-center text-body text-fg-muted">{children}</p>
}
