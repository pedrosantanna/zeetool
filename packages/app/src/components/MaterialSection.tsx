import { Toggle } from '@base-ui/react/toggle'
import { ToggleGroup } from '@base-ui/react/toggle-group'
import {
  PRESET_LABELS,
  PRESET_PARAMS,
  SHADER_PRESETS,
  isGraphMaterial,
  isModuleMaterial,
  resolveParams,
  type MaterialSpec,
  type ParamDef,
  type ParamValue,
  type ShaderPreset,
} from '@zee-tool/engine'
import { useGesture } from '../state/gesture'
import { ParamField } from './ParamField'

export interface MaterialSectionProps {
  /** The object's `materials` as committed (on disk, as far as the app knows). */
  value: MaterialSpec[]
  /** Params declared by the active custom shader module (`stage.currentModuleParams()`). */
  moduleParams: ParamDef[] | null
  /** From the Stage's last MaterialReport for this object. */
  warnings: string[]
  error: string | null
  /** Counter the app bumps on every `object-changed` event for this object's path. */
  externalChange: number
  /** Every live change during a param gesture (wired to `stage.applyMaterials`). */
  onChange(next: MaterialSpec[]): void
  /** Once per gesture or preset pick, when the value changed (wired to the save + history helper). */
  onCommit(next: MaterialSpec[]): void
  /** Instead of `onCommit` when the file changed on disk during the gesture. */
  onReload(pending: MaterialSpec[]): void
  onGestureChange?(active: boolean): void
}

type Mode = 'source' | ShaderPreset | 'custom'

const PRESET_OPTIONS: { mode: Mode; label: string }[] = [
  { mode: 'source', label: 'Source' },
  ...SHADER_PRESETS.map((p) => ({ mode: p as Mode, label: PRESET_LABELS[p] })),
]

function modeOf(materials: MaterialSpec[]): Mode {
  const spec = materials[0]
  if (!spec) return 'source'
  return isModuleMaterial(spec) || isGraphMaterial(spec) ? 'custom' : spec.preset
}

/** Stable identity of a material's shader source: preset name, module path or graph JSON. */
function sourceKey(spec: MaterialSpec): string {
  if (isModuleMaterial(spec)) return `module:${spec.module}`
  if (isGraphMaterial(spec)) return `graph:${JSON.stringify(spec.graph)}`
  return `preset:${spec.preset}`
}

function sameParams(a: Record<string, ParamValue>, b: Record<string, ParamValue>): boolean {
  const ka = Object.keys(a)
  return ka.length === Object.keys(b).length && ka.every((k) => k in b && a[k] === b[k])
}

/** Same materials regardless of params key order. */
export function sameMaterials(a: MaterialSpec[], b: MaterialSpec[]): boolean {
  return (
    a.length === b.length &&
    a.every((x, i) => {
      const y = b[i]!
      if (x.id !== y.id) return false
      if (sourceKey(x) !== sourceKey(y)) return false
      return sameParams(x.params ?? {}, y.params ?? {})
    })
  )
}

/** A param value as the Stage will read it: resolved (clamped, rounded) and, for colors, lowercased. */
function normalizeParam(def: ParamDef, v: ParamValue): ParamValue {
  const out = resolveParams([def], { [def.key]: v }).values[def.key]!
  return def.type === 'color' && typeof out === 'string' ? out.toLowerCase() : out
}

/** `spec` with `def.key` set to `v`; a value equal to the default is dropped, so only differences are written. */
export function withParam(spec: MaterialSpec, def: ParamDef, v: ParamValue): MaterialSpec {
  // Graph materials keep their values on nodes; they are edited in the node view, not here.
  if (isGraphMaterial(spec)) return spec
  const { [def.key]: _, ...params } = spec.params
  const value = normalizeParam(def, v)
  if (value !== normalizeParam(def, def.default)) params[def.key] = value
  return { ...spec, params }
}

const TOGGLE_CLASS =
  'h-6 rounded-sm px-1.5 text-[11px] text-muted outline-none select-none hover:bg-panel-raised hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent active:bg-border data-[pressed]:bg-accent data-[pressed]:text-accent-foreground'

/**
 * Material editor: a preset bar (Source, the six presets, and Custom for a shader module) and the
 * active material's params. Params edit `materials[0]`; extra entries are kept as they are.
 */
export function MaterialSection(props: MaterialSectionProps) {
  const { value, moduleParams, warnings, error } = props
  const gesture = useGesture<MaterialSpec[]>({
    value,
    externalChange: props.externalChange,
    onChange: (m) => props.onChange(m),
    onCommit: (m) => props.onCommit(m),
    onReload: (m) => props.onReload(m),
    onGestureChange: (on) => props.onGestureChange?.(on),
    equals: sameMaterials,
  })
  const shown = gesture.live ?? value
  const mode = modeOf(value)
  const spec = shown[0]
  const defs: ParamDef[] = !spec
    ? []
    : isModuleMaterial(spec)
      ? (moduleParams ?? [])
      : isGraphMaterial(spec)
        ? []
        : PRESET_PARAMS[spec.preset]
  const values = spec ? resolveParams(defs, spec.params ?? {}).values : {}

  const pick = (next: Mode) => {
    if (next === mode || next === 'custom') return
    gesture.end('commit')
    props.onCommit(next === 'source' ? [] : [{ id: 'main', preset: next, params: {} }])
  }

  const setParam = (def: ParamDef, v: ParamValue) => {
    const base = gesture.current()
    const first = base[0]
    if (!first) return
    gesture.update([withParam(first, def, v), ...base.slice(1)])
  }

  const options = mode === 'custom' ? [...PRESET_OPTIONS, { mode: 'custom' as Mode, label: 'Custom' }] : PRESET_OPTIONS

  return (
    <div className="flex flex-col gap-2">
      <ToggleGroup
        aria-label="Material preset"
        value={[mode]}
        onValueChange={(v) => {
          const next = v[0] as Mode | undefined
          if (next) pick(next)
        }}
        className="flex flex-wrap gap-0.5"
      >
        {options.map((o) => (
          <Toggle key={o.mode} value={o.mode} data-testid={`material-preset-${o.mode}`} className={TOGGLE_CLASS}>
            {o.label}
          </Toggle>
        ))}
      </ToggleGroup>

      {!spec && <p className="text-muted">Uses the mesh's own materials.</p>}
      {spec && isModuleMaterial(spec) && (
        <p className="truncate font-mono text-[11px] text-muted" title={spec.module}>
          {spec.module}
        </p>
      )}
      {spec && isModuleMaterial(spec) && moduleParams?.length === 0 && (
        <p className="text-muted">This shader module has no parameters.</p>
      )}

      {defs.length > 0 && (
        <div className="flex flex-col gap-1.5">
          {defs.map((def) => (
            <ParamField
              key={`${mode}-${def.key}`}
              def={def}
              value={values[def.key] ?? def.default}
              onChange={(v) => setParam(def, v)}
              onCommitGesture={() => gesture.end('commit')}
              onCancelGesture={() => gesture.end('cancel')}
            />
          ))}
        </div>
      )}

      {error && (
        <p role="alert" data-testid="material-error" className="text-danger break-words">
          {error}
        </p>
      )}
      {warnings.length > 0 && (
        <ul data-testid="material-warnings" className="flex flex-col gap-0.5 text-[11px] text-muted">
          {warnings.map((w, i) => (
            <li key={i} className="break-words before:mr-1 before:text-danger before:content-['⚠']">
              {w}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
