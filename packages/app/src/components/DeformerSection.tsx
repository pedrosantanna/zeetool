import { useState, type KeyboardEvent } from 'react'
import type { DeformerSpec } from '@zee-tool/engine'
import { parseNumber } from '../state/gesture'
import { FIELD_CLASS, FIELD_INPUT_CLASS, ParamField } from './ParamField'
import { useObjectSlice, type ObjectSectionProps } from './objectSections'

type Kind = DeformerSpec['kind']
type Axis = 'x' | 'y' | 'z'
type Vec3 = [number, number, number]

const KINDS: { kind: Kind; label: string }[] = [
  { kind: 'bend', label: 'Bend' },
  { kind: 'twist', label: 'Twist' },
  { kind: 'taper', label: 'Taper' },
  { kind: 'lattice', label: 'Lattice' },
]
const KIND_LABEL = Object.fromEntries(KINDS.map((k) => [k.kind, k.label])) as Record<Kind, string>
const AXES: Axis[] = ['x', 'y', 'z']

export function defaultDeformer(kind: Kind): DeformerSpec {
  switch (kind) {
    case 'bend':
      return { kind, axis: 'y', angle: 45, center: 0, extent: 1 }
    case 'twist':
      return { kind, axis: 'y', angle: 90, extent: 1 }
    case 'taper':
      return { kind, axis: 'y', amount: 0.5, extent: 1 }
    case 'lattice':
      return { kind, resolution: [2, 2, 2], offsets: Array.from({ length: 8 }, (): Vec3 => [0, 0, 0]) }
  }
}

/** Number fields per kind: key, label, limits, scrub step. */
const FIELDS: Record<Exclude<Kind, 'lattice'>, { key: string; label: string; min?: number; max?: number; step: number }[]> = {
  bend: [
    { key: 'angle', label: 'Angle (°)', step: 1 },
    { key: 'center', label: 'Center', step: 0.01 },
    { key: 'extent', label: 'Extent', min: 0.001, step: 0.01 },
  ],
  twist: [
    { key: 'angle', label: 'Angle (°)', step: 1 },
    { key: 'extent', label: 'Extent', min: 0.001, step: 0.01 },
  ],
  taper: [
    { key: 'amount', label: 'Amount', min: -1, max: 1, step: 0.01 },
    { key: 'extent', label: 'Extent', min: 0.001, step: 0.01 },
  ],
}

const SELECT_CLASS =
  'h-6 w-full min-w-0 rounded-sm border border-transparent bg-panel-raised px-1 text-foreground outline-none hover:border-border focus-visible:border-accent disabled:opacity-40'
const ICON_BUTTON =
  'grid size-6 shrink-0 place-items-center rounded-sm text-muted outline-none hover:bg-panel-raised hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent active:bg-border disabled:opacity-40 disabled:hover:bg-transparent'

const icon = (d: string) => (
  <svg aria-hidden viewBox="0 0 10 10" className="size-2.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
)

/** Corner label of 2×2×2 lattice point `p` (offsets are x-fastest, then y, then z). */
function cornerLabel(p: number): string {
  return AXES.map((a, i) => `${(p >> i) & 1 ? '+' : '−'}${a}`).join(' ')
}

/**
 * The object's deformers, in order: add, per-kind fields, reorder, remove. Lattice offsets are edited
 * per point for a 2×2×2 lattice; larger resolutions are edited in the file.
 */
export function DeformerSection(props: ObjectSectionProps) {
  const slice = useObjectSlice(props, 'deformers', 'Deformer')
  const deformers = slice.shown
  const set = (i: number, d: DeformerSpec) => (list: DeformerSpec[]) => list.map((x, j) => (j === i ? d : x))

  const move = (i: number, to: number) =>
    slice.commit((list) => {
      const next = [...list]
      const [d] = next.splice(i, 1)
      next.splice(to, 0, d!)
      return next
    }, 'Reorder deformers')

  return (
    <div className="flex flex-col gap-2">
      {deformers.length === 0 && <p className="text-muted">No deformers. They apply in order to non-skinned meshes.</p>}
      {deformers.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {deformers.map((d, i) => (
            <li key={i} data-testid="deformer-row" data-kind={d.kind} data-index={i} className="flex flex-col gap-1 rounded-sm border border-border p-1.5">
              <div className="flex items-center gap-1">
                <span className="min-w-0 flex-1 truncate font-semibold">
                  {i + 1}. {KIND_LABEL[d.kind]}
                </span>
                <button type="button" data-testid="deformer-up" aria-label="Move up" title="Move up" disabled={i === 0} onClick={() => move(i, i - 1)} className={ICON_BUTTON}>
                  {icon('M5 8V2M2.5 4.5 5 2l2.5 2.5')}
                </button>
                <button
                  type="button"
                  data-testid="deformer-down"
                  aria-label="Move down"
                  title="Move down"
                  disabled={i === deformers.length - 1}
                  onClick={() => move(i, i + 1)}
                  className={ICON_BUTTON}
                >
                  {icon('M5 2v6M2.5 5.5 5 8l2.5-2.5')}
                </button>
                <button
                  type="button"
                  data-testid="deformer-remove"
                  aria-label={`Remove ${KIND_LABEL[d.kind].toLowerCase()}`}
                  title="Remove"
                  onClick={() => slice.commit((list) => list.filter((_, j) => j !== i), 'Remove deformer')}
                  className={`${ICON_BUTTON} hover:text-danger`}
                >
                  {icon('m2.5 2.5 5 5M7.5 2.5l-5 5')}
                </button>
              </div>
              {d.kind === 'lattice' ? (
                <LatticeEditor
                  index={i}
                  spec={d}
                  onValue={(p, axis, v) =>
                    slice.update(set(i, { ...d, offsets: d.offsets.map((o, q) => (q === p ? (o.map((c, a) => (a === axis ? v : c)) as Vec3) : o)) }))
                  }
                  onEnd={slice.end}
                />
              ) : (
                <>
                  <div className="grid grid-cols-[96px_1fr] items-center gap-1">
                    <span className="text-muted">Axis</span>
                    <select
                      data-testid={`deformer-${i}-axis`}
                      aria-label="Axis"
                      value={d.axis}
                      onChange={(e) => slice.commit(set(i, { ...d, axis: e.target.value as Axis }))}
                      className={SELECT_CLASS}
                    >
                      {AXES.map((a) => (
                        <option key={a} value={a}>
                          {a.toUpperCase()}
                        </option>
                      ))}
                    </select>
                  </div>
                  {FIELDS[d.kind].map((f) => {
                    const value = (d as unknown as Record<string, number>)[f.key]!
                    return (
                      <ParamField
                        key={f.key}
                        testId={`deformer-${i}-${f.key}`}
                        def={{ key: f.key, label: f.label, type: 'number', default: value, min: f.min, max: f.max, step: f.step }}
                        value={value}
                        onChange={(v) => slice.update(set(i, { ...d, [f.key]: Number(v) } as DeformerSpec))}
                        onCommitGesture={() => slice.end('commit')}
                        onCancelGesture={() => slice.end('cancel')}
                      />
                    )
                  })}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      <select
        data-testid="deformer-add"
        aria-label="Add deformer"
        value=""
        onChange={(e) => {
          const kind = KINDS.find((k) => k.kind === e.target.value)?.kind
          if (kind) slice.commit((list) => [...list, defaultDeformer(kind)], 'Add deformer')
        }}
        className={SELECT_CLASS}
      >
        <option value="" disabled>
          Add deformer…
        </option>
        {KINDS.map((k) => (
          <option key={k.kind} value={k.kind}>
            {k.label}
          </option>
        ))}
      </select>
    </div>
  )
}

function LatticeEditor({
  index,
  spec,
  onValue,
  onEnd,
}: {
  index: number
  spec: Extract<DeformerSpec, { kind: 'lattice' }>
  onValue(point: number, axis: number, v: number): void
  onEnd(mode: 'commit' | 'cancel'): void
}) {
  const [x, y, z] = spec.resolution
  if (x !== 2 || y !== 2 || z !== 2) {
    return (
      <p className="text-[11px] text-muted">
        {x}×{y}×{z} lattice ({spec.offsets.length} points): edit in file.
      </p>
    )
  }
  return (
    <div className="grid grid-cols-[64px_1fr_1fr_1fr] items-center gap-1">
      <span />
      {AXES.map((a) => (
        <span key={a} className="text-center text-[10px] font-semibold text-muted uppercase">
          {a}
        </span>
      ))}
      {spec.offsets.map((o, p) => (
        <LatticeRow key={p} label={cornerLabel(p)} index={index} point={p} offset={o} onValue={onValue} onEnd={onEnd} />
      ))}
    </div>
  )
}

function LatticeRow(props: {
  label: string
  index: number
  point: number
  offset: Vec3
  onValue(point: number, axis: number, v: number): void
  onEnd(mode: 'commit' | 'cancel'): void
}) {
  return (
    <>
      <span className="truncate font-mono text-[10px] text-muted">{props.label}</span>
      {AXES.map((a, axis) => (
        <OffsetCell key={a} {...props} axis={axis} axisName={a} />
      ))}
    </>
  )
}

/** A typed offset: live per keystroke, Enter/blur commits, Escape cancels. */
function OffsetCell({
  index,
  point,
  offset,
  axis,
  axisName,
  label,
  onValue,
  onEnd,
}: {
  index: number
  point: number
  offset: Vec3
  axis: number
  axisName: Axis
  label: string
  onValue(point: number, axis: number, v: number): void
  onEnd(mode: 'commit' | 'cancel'): void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const invalid = draft !== null && parseNumber(draft) === null
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      setDraft(null)
      onEnd('commit')
    } else if (e.key === 'Escape') {
      e.preventDefault()
      setDraft(null)
      onEnd('cancel')
    }
  }
  return (
    <div data-invalid={invalid || undefined} className={FIELD_CLASS}>
      <input
        data-testid={`deformer-${index}-offset-${point}-${axisName}`}
        aria-label={`Offset ${label} ${axisName}`}
        aria-invalid={invalid || undefined}
        inputMode="decimal"
        autoComplete="off"
        spellCheck={false}
        value={draft ?? String(offset[axis])}
        onChange={(e) => {
          setDraft(e.target.value)
          const n = parseNumber(e.target.value)
          if (n !== null) onValue(point, axis, n)
        }}
        onKeyDown={onKeyDown}
        onFocus={(e) => e.currentTarget.select()}
        onBlur={() => {
          setDraft(null)
          onEnd('commit')
        }}
        className={`${FIELD_INPUT_CLASS} pl-1`}
      />
    </div>
  )
}
