import {
  STYLE_DEFS,
  compactStyleParams,
  getStyleDef,
  normalizeStyleId,
  resolveLook,
  resolveStyleParams,
  styleParamId,
  type Look,
  type LookParamValue,
  type StyleDef,
  type StyleId,
  type StyleParamDef,
  type StyleParamGroup,
} from '@zee-tool/engine'

/**
 * Pure model behind the Visual tab's style panel: which style a look selects, how its catalog parameters group,
 * and the look edits that choosing a style or setting / resetting parameters make. Everything is derived from the
 * catalog (`StyleDef.params`), never from a hard-coded parameter list. No React.
 */

export type ParamValue = LookParamValue

/** The catalog entries the picker lists, in catalog order. */
export const pickerStyles = (defs: readonly StyleDef[] = STYLE_DEFS): readonly StyleDef[] => defs

/** The catalog id a look selects (`plush` reads as `felt`; no look is `source`). */
export function styleIdOf(look: Look | undefined): StyleId {
  return (look && normalizeStyleId(look.style)) || 'source'
}

/** Resolved values of every parameter of `def` for `look` (defaults, legacy look fields and `look.params`). */
export function valuesOf(def: StyleDef, look: Look | undefined): Record<string, ParamValue> {
  return resolveStyleParams(def, look ?? resolveLook({ style: def.id })).values
}

const same = (a: ParamValue | undefined, b: ParamValue | undefined) =>
  typeof a === 'string' && typeof b === 'string' ? a.toLowerCase() === b.toLowerCase() : a === b

/** True when the parameter's value in effect differs from the style's default. */
export function isModified(def: StyleDef, look: Look | undefined, p: StyleParamDef): boolean {
  return !same(valuesOf(def, look)[styleParamId(p)], p.default)
}

/**
 * Choosing a style: `look.style` only. Params of the previous style stay out of the file, and the legacy look fields
 * (outline, shadow, background, light) go back to the generic defaults so the new style's own defaults apply.
 */
export function selectStyle(look: Look | undefined, id: StyleId): Look {
  const next = resolveLook({ style: id })
  return look?.explode ? { ...next, explode: look.explode } : next
}

/**
 * Sets (a value) or resets (`undefined`) parameters of the look. Only values that differ from the style's defaults
 * are written; a default is kept as an explicit entry only while a legacy look field would otherwise override it.
 */
export function assignParams(look: Look | undefined, def: StyleDef, changes: Readonly<Record<string, ParamValue | undefined>>): Look {
  const base = look && styleIdOf(look) === def.id ? look : selectStyle(look, def.id)
  const params: Record<string, ParamValue> = { ...(base.params ?? {}) }
  for (const [id, v] of Object.entries(changes)) {
    if (v === undefined) delete params[id]
    else params[id] = v
  }
  let compact = compactStyleParams(def, params)
  const { values } = resolveStyleParams(def, { ...base, params: compact })
  for (const [id, v] of Object.entries(changes)) {
    const p = def.params.find((d) => styleParamId(d) === id)
    // A legacy field keeps winning over a missing key: write the default explicitly so the edit sticks.
    if (p && !same(values[id], v === undefined ? p.default : v)) compact = { ...compact, [id]: v === undefined ? p.default : v }
  }
  const { params: _drop, ...rest } = base
  return Object.keys(compact).length > 0 ? { ...rest, params: compact } : rest
}

/** Every parameter reset: no `params`, and the legacy fields that would override a default cleared too. */
export function resetStyle(look: Look | undefined, def: StyleDef): Look {
  return assignParams(look, def, Object.fromEntries(def.params.map((p) => [styleParamId(p), undefined])))
}

// ---------------------------------------------------------------------------------------------
// Grouping
// ---------------------------------------------------------------------------------------------

export interface ParamGroup {
  group: StyleParamGroup
  title: string
  /** The `on` / `enabled` boolean shown as the group's header switch, if any. */
  toggle: StyleParamDef | null
  /** Every parameter of the group, toggle and primary ones included. */
  params: readonly StyleParamDef[]
  /** What the group's body shows: not the toggle, not the primary ones (those lead the panel). */
  body: readonly StyleParamDef[]
}

const FIXED_ORDER = ['material', 'light', 'shadow', 'background', 'outline', 'post'] as const
const FIXED_TITLES: Record<string, string> = { material: 'Material', shadow: 'Shadow', background: 'Background', outline: 'Outline' }
const rank = (group: string) => {
  const i = FIXED_ORDER.indexOf(group.split(':')[0] as (typeof FIXED_ORDER)[number])
  return i < 0 ? FIXED_ORDER.length : i
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).replace(/[-_]/g, ' ')

/** Title of a group: the fixed names, a light's own label, a post pass by its id. */
export function groupTitle(def: StyleDef, group: StyleParamGroup): string {
  if (group in FIXED_TITLES) return FIXED_TITLES[group]!
  const [kind, id = ''] = group.split(':')
  if (kind === 'light') return def.lights?.find((l) => l.id === id)?.label ?? capitalize(id)
  if (kind === 'post') return capitalize(id)
  return capitalize(group)
}

const TOGGLE_KEYS = ['on', 'enabled']

/** The parameters of a style that lead the panel: primary, except the group toggles (those sit in their headers). */
export function primaryParams(def: StyleDef): StyleParamDef[] {
  return def.params.filter((p) => p.primary && !isToggle(p))
}

const isToggle = (p: StyleParamDef) => p.type === 'boolean' && TOGGLE_KEYS.includes(p.key) && p.group !== 'material'

/** Groups in panel order: Material, each light, Shadow, Background, Outline, each post pass (definition order within). */
export function paramGroups(def: StyleDef): ParamGroup[] {
  const order: StyleParamGroup[] = []
  for (const p of def.params) if (!order.includes(p.group)) order.push(p.group)
  const sorted = order
    .map((group, i) => ({ group, i }))
    .sort((a, b) => rank(a.group) - rank(b.group) || a.i - b.i)
    .map((x) => x.group)
  return sorted.map((group) => {
    const params = def.params.filter((p) => p.group === group)
    const toggle = params.find(isToggle) ?? null
    return { group, title: groupTitle(def, group), toggle, params, body: params.filter((p) => p !== toggle && !(p.primary && !isToggle(p))) }
  })
}

/** A parameter's label inside its group: the light's or group's name dropped from the front ("Key intensity" → "Intensity"). */
export function shortLabel(p: StyleParamDef, title: string): string {
  const prefix = `${title.toLowerCase()} `
  if (p.label.toLowerCase().startsWith(prefix) && p.label.length > prefix.length) return capitalize(p.label.slice(prefix.length))
  return p.label
}

/** Display unit: `deg` as °, others as given. */
export const unitLabel = (unit: string | undefined): string | undefined => (unit === 'deg' ? '°' : unit)

/** The direction-pad pair of a group (azimuth and elevation both defined as numbers), else null. */
export function directionOf(group: ParamGroup): { azimuth: StyleParamDef; elevation: StyleParamDef } | null {
  const azimuth = group.params.find((p) => p.key === 'azimuth' && p.type === 'number')
  const elevation = group.params.find((p) => p.key === 'elevation' && p.type === 'number')
  return azimuth && elevation ? { azimuth, elevation } : null
}

export const catalogStyle = (id: string): StyleDef => getStyleDef(id)
