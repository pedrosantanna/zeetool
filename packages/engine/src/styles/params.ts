// Node-safe parameter model of the styles: grouped parameter definitions, the light rig data the runtimes build
// lights from, and the resolution of `look.params` (plus the legacy look fields) into one value per parameter.
import { COLOR_PATTERN, type ParamValue } from '../schema/material.js'
import type { SurfaceFamily, SurfaceId } from './surfaces/ids.js'
import { autoDarkTone, LOOK_DEFAULTS, type Look, type LookBackground, type LookLight, type LookOutline } from '../schema/look.js'
import { illustrationBackground } from '../model/palette.js'
import type { StyleId } from './ids.js'

/**
 * Where a parameter lives in the Visual tab and in `look.params` (`<group>.<key>`): the material, one light of the
 * rig (`light:<lightId>`), the ground shadow, the background, the outline, or one post pass (`post:<passId>`).
 */
export type StyleParamGroup = 'material' | 'shadow' | 'background' | 'outline' | `light:${string}` | `post:${string}`

export type StyleParamType = 'number' | 'color' | 'boolean' | 'select'

export interface StyleParamOption {
  value: string
  label: string
}

/** One adjustable parameter of a style. The value's key in `look.params` is `<group>.<key>` (see `styleParamId`). */
export interface StyleParamDef {
  group: StyleParamGroup
  key: string
  label: string
  type: StyleParamType
  default: ParamValue
  /** Shown first, above the groups (a handful per style). */
  primary?: true
  /** Display unit: 'deg', 'px', '%', 'x', 's'… */
  unit?: string
  min?: number
  max?: number
  step?: number
  integer?: boolean
  /** `select` only: the allowed values. */
  options?: readonly StyleParamOption[]
  description?: string
}

/** Values of every parameter of a style, keyed `<group>.<key>`. */
export type StyleParamValues = Record<string, ParamValue>

export const styleParamId = (d: Pick<StyleParamDef, 'group' | 'key'>): string => `${d.group}.${d.key}`

// ---------------------------------------------------------------------------------------------
// Constructors
// ---------------------------------------------------------------------------------------------

type Extra = Partial<Pick<StyleParamDef, 'primary' | 'unit' | 'integer' | 'description'>>

export function numParam(group: StyleParamGroup, key: string, label: string, def: number, min: number, max: number, step: number, extra: Extra = {}): StyleParamDef {
  return { group, key, label, type: 'number', default: def, min, max, step, ...extra }
}

export function colorParam(group: StyleParamGroup, key: string, label: string, def: string, extra: Extra = {}): StyleParamDef {
  return { group, key, label, type: 'color', default: def, ...extra }
}

export function boolParam(group: StyleParamGroup, key: string, label: string, def: boolean, extra: Extra = {}): StyleParamDef {
  return { group, key, label, type: 'boolean', default: def, ...extra }
}

export function selectParam(group: StyleParamGroup, key: string, label: string, def: string, options: readonly StyleParamOption[], extra: Extra = {}): StyleParamDef {
  return { group, key, label, type: 'select', default: def, options, ...extra }
}

// ---------------------------------------------------------------------------------------------
// Lights
// ---------------------------------------------------------------------------------------------

/**
 * Kinds of style light. `soft` is a large soft key: a directional light whose shadow edge widens with `softness`
 * (shadow-map blur radius) — the stand-in for an area light that WebGL2 also renders.
 */
export const STYLE_LIGHT_KINDS = ['directional', 'spot', 'soft', 'hemisphere', 'ambient'] as const
export type StyleLightKind = (typeof STYLE_LIGHT_KINDS)[number]

/** Default state of one light of a style's rig; every field is a parameter of group `light:<id>`. */
export interface StyleLightSpec {
  /** `key`, `fill`, `rim`, `sky`… (the key light, `key`, is the one the legacy `look.light` drives). */
  id: string
  label: string
  kind: StyleLightKind
  on?: boolean
  /** #rrggbb */
  color: string
  intensity: number
  /** degrees around +Y (0 = from +Z, 90 = from +X); directional, spot, soft */
  azimuth?: number
  /** degrees above the ground; directional, spot, soft */
  elevation?: number
  /** keep the angle relative to the camera azimuth while orbiting */
  follow?: boolean
  /** 0..1: shadow edge softness / light size; directional, spot, soft */
  softness?: number
  /** casts a shadow-map shadow; directional, spot, soft */
  shadow?: boolean
  /** hemisphere: ground colour (#rrggbb) */
  groundColor?: string
  /** spot: cone angle in degrees */
  angle?: number
}

const directed = (k: StyleLightKind) => k === 'directional' || k === 'spot' || k === 'soft'

/** Parameter definitions of one light (group `light:<id>`); `primary` names keys shown first. */
export function lightParams(spec: StyleLightSpec, primary: readonly string[] = []): StyleParamDef[] {
  const g = `light:${spec.id}` as const
  const p = (key: string): Extra => (primary.includes(key) ? { primary: true } : {})
  const out: StyleParamDef[] = [
    boolParam(g, 'on', `${spec.label} on`, spec.on ?? true, p('on')),
    colorParam(g, 'color', `${spec.label} colour`, spec.color, p('color')),
    numParam(g, 'intensity', `${spec.label} intensity`, spec.intensity, 0, 20, 0.05, p('intensity')),
  ]
  if (directed(spec.kind)) {
    out.push(
      numParam(g, 'azimuth', `${spec.label} azimuth`, spec.azimuth ?? 0, -180, 180, 1, { unit: 'deg', ...p('azimuth') }),
      numParam(g, 'elevation', `${spec.label} elevation`, spec.elevation ?? 45, 1, 90, 1, { unit: 'deg', ...p('elevation') }),
      boolParam(g, 'follow', `${spec.label} follows camera`, spec.follow ?? false, p('follow')),
      numParam(g, 'softness', `${spec.label} softness`, spec.softness ?? 0.3, 0, 1, 0.01, p('softness')),
      boolParam(g, 'shadow', `${spec.label} shadow`, spec.shadow ?? false, p('shadow')),
    )
  }
  if (spec.kind === 'spot') out.push(numParam(g, 'angle', `${spec.label} cone`, spec.angle ?? 35, 1, 89, 1, { unit: 'deg', ...p('angle') }))
  if (spec.kind === 'hemisphere') out.push(colorParam(g, 'groundColor', `${spec.label} ground colour`, spec.groundColor ?? '#444444', p('groundColor')))
  return out
}

/** Current state of a light from the resolved values (falls back to the spec for missing keys). */
export function lightState(spec: StyleLightSpec, values: StyleParamValues): Required<Omit<StyleLightSpec, 'id' | 'label' | 'kind'>> & Pick<StyleLightSpec, 'id' | 'kind'> {
  const g = `light:${spec.id}.`
  const v = <T extends ParamValue>(key: string, def: T): T => {
    const x = values[g + key]
    return (typeof x === typeof def ? x : def) as T
  }
  return {
    id: spec.id,
    kind: spec.kind,
    on: v('on', spec.on ?? true),
    color: v('color', spec.color),
    intensity: v('intensity', spec.intensity),
    azimuth: v('azimuth', spec.azimuth ?? 0),
    elevation: v('elevation', spec.elevation ?? 45),
    follow: v('follow', spec.follow ?? false),
    softness: v('softness', spec.softness ?? 0.3),
    shadow: v('shadow', spec.shadow ?? false),
    groundColor: v('groundColor', spec.groundColor ?? '#444444'),
    angle: v('angle', spec.angle ?? 35),
  }
}

// ---------------------------------------------------------------------------------------------
// Standard groups (shadow, background, outline)
// ---------------------------------------------------------------------------------------------

/**
 * Ground shadow of a style (`shadow.type`): the look's `flat`, `contact` and `none`, plus `soft`, a shadow-map shadow
 * caught by the ground (needs a shadow-casting style light). The legacy `look.shadow` field has no `soft`.
 */
export const STYLE_SHADOWS = ['flat', 'soft', 'contact', 'none'] as const
export type StyleShadow = (typeof STYLE_SHADOWS)[number]

const SHADOW_LABELS: Record<StyleShadow, string> = { flat: 'Flat', soft: 'Soft', contact: 'Contact', none: 'None' }

/** `shadow.type` (one of `types`) and `shadow.strength`. */
export function shadowParams(def: { type: StyleShadow; strength: number }, types: readonly StyleShadow[] = STYLE_SHADOWS, primary: readonly string[] = []): StyleParamDef[] {
  const p = (key: string): Extra => (primary.includes(key) ? { primary: true } : {})
  return [
    selectParam('shadow', 'type', 'Shadow', def.type, types.map((t) => ({ value: t, label: SHADOW_LABELS[t] })), p('type')),
    numParam('shadow', 'strength', 'Shadow strength', def.strength, 0, 1, 0.01, p('strength')),
  ]
}

export const BACKGROUND_KINDS = ['solid', 'linear', 'radial', 'sky'] as const
export type BackgroundKind = (typeof BACKGROUND_KINDS)[number]
const BACKGROUND_LABELS: Record<BackgroundKind, string> = { solid: 'Solid', linear: 'Linear gradient', radial: 'Radial gradient', sky: 'Sky' }

/**
 * `background.color` and `background.dark` (the tone shade and shadow mix toward); with `kinds`, also
 * `background.kind`, `background.color2` (gradient end / horizon) and `background.angle` (linear gradient, degrees).
 */
export function backgroundParams(
  def: { color: string; dark: string; kind?: BackgroundKind; color2?: string; angle?: number },
  kinds: readonly BackgroundKind[] = [],
  primary: readonly string[] = [],
): StyleParamDef[] {
  const p = (key: string): Extra => (primary.includes(key) ? { primary: true } : {})
  const out: StyleParamDef[] = [
    colorParam('background', 'color', 'Background', def.color, p('color')),
    colorParam('background', 'dark', 'Dark tone', def.dark, p('dark')),
  ]
  if (kinds.length > 0) {
    out.unshift(selectParam('background', 'kind', 'Background kind', def.kind ?? kinds[0]!, kinds.map((k) => ({ value: k, label: BACKGROUND_LABELS[k] })), p('kind')))
    out.push(
      colorParam('background', 'color2', 'Background end', def.color2 ?? def.color, p('color2')),
      numParam('background', 'angle', 'Gradient angle', def.angle ?? 0, -180, 180, 1, { unit: 'deg', ...p('angle') }),
    )
  }
  return out
}

/**
 * `background.floor` (a ground plane in its own colour), `background.floorColor` and `background.floorFade` (0 keeps a
 * crisp horizon, 1 melts the floor into the background a few content radii away). Runtime: `shared/floor.ts`.
 */
export function floorParams(def: { on: boolean; color: string; fade?: number }, primary: readonly string[] = []): StyleParamDef[] {
  const p = (key: string): Extra => (primary.includes(key) ? { primary: true } : {})
  return [
    boolParam('background', 'floor', 'Floor', def.on, { description: 'A ground plane in its own colour under the content.', ...p('floor') }),
    colorParam('background', 'floorColor', 'Floor colour', def.color, p('floorColor')),
    numParam('background', 'floorFade', 'Floor fade', def.fade ?? 0, 0, 1, 0.01, { description: '0 keeps a crisp horizon; 1 melts the floor into the background with distance.', ...p('floorFade') }),
  ]
}

/** `outline.on`, `outline.width` (px), `outline.crease` (degrees) and `outline.color`. */
export function outlineParams(def: LookOutline, primary: readonly string[] = []): StyleParamDef[] {
  const p = (key: string): Extra => (primary.includes(key) ? { primary: true } : {})
  return [
    boolParam('outline', 'on', 'Outline', def.enabled, p('on')),
    numParam('outline', 'width', 'Outline width', def.width, 0, 12, 0.05, { unit: 'px', ...p('width') }),
    numParam('outline', 'crease', 'Crease angle', def.crease, 1, 180, 1, { unit: 'deg', ...p('crease') }),
    colorParam('outline', 'color', 'Outline colour', def.color, p('color')),
  ]
}

// ---------------------------------------------------------------------------------------------
// Style definition
// ---------------------------------------------------------------------------------------------

/** Defaults of the look fields a style starts from (the legacy look fields override them when set). */
export interface StyleDefaults {
  background: LookBackground | 'auto'
  light: LookLight
  shadow: StyleShadow
  outline: LookOutline
}

/**
 * A named set of parameter values of a style: another reference the same technique reaches. Applying a preset writes
 * its `params` into `look.params` (over the style defaults); nothing else is stored, so a preset is a starting point
 * like the style itself.
 */
export interface StylePreset {
  /** Lower-case id, unique within the style. */
  id: string
  label: string
  /** One line: what it looks like and where it comes from. */
  description: string
  /** Values keyed `<group>.<key>`; only the ones that differ from the style defaults. */
  params: Readonly<Record<string, ParamValue>>
}

export interface StyleDef {
  id: StyleId
  label: string
  /** One line for the style card. */
  description: string
  /** Every adjustable parameter, grouped (see `StyleParamGroup`). Empty for a stub without a runtime yet. */
  params: readonly StyleParamDef[]
  defaults: StyleDefaults
  /** The light rig (each light's parameters are in `params`, group `light:<id>`). */
  lights?: readonly StyleLightSpec[]
  /** Named parameter sets (see `StylePreset`). */
  presets?: readonly StylePreset[]
  /**
   * The stage's family: `look.surfaces` may give parts any surface of the same family. Absent (`own`) for styles whose
   * post depends on their own material (pixel grids, print separations, holograms): they keep every part.
   */
  family?: SurfaceFamily
  /** The style's own material as a registered surface, when it is one (per-part parameter overrides need it). */
  surface?: SurfaceId
}

/** Defaults for catalog stubs: automatic background, the look key light, a contact shadow, no outline. */
export const STUB_DEFAULTS: StyleDefaults = Object.freeze({
  background: 'auto' as const,
  light: { ...LOOK_DEFAULTS.light },
  shadow: 'contact' as StyleShadow,
  outline: { ...LOOK_DEFAULTS.outline, enabled: false },
})

// ---------------------------------------------------------------------------------------------
// Resolution
// ---------------------------------------------------------------------------------------------

/**
 * Value of a parameter taken from the legacy look fields, when the file sets it to something other than the
 * generic look default (`LOOK_DEFAULTS`, which every resolved look carries): `light` drives `light:key`, `outline`
 * the outline group, `shadow` the shadow type and an explicit `background` the background colours.
 */
function legacyValue(id: string, look: Look): ParamValue | undefined {
  const d = LOOK_DEFAULTS
  const pick = <T extends ParamValue>(v: T, def: T) => (v !== def ? v : undefined)
  switch (id) {
    case 'light:key.azimuth':
      return pick(look.light.azimuth, d.light.azimuth)
    case 'light:key.elevation':
      return pick(look.light.elevation, d.light.elevation)
    case 'light:key.follow':
      return pick(look.light.followCamera, d.light.followCamera)
    case 'outline.on':
      return pick(look.outline.enabled, d.outline.enabled)
    case 'outline.width':
      return pick(look.outline.width, d.outline.width)
    case 'outline.crease':
      return pick(look.outline.crease, d.outline.crease)
    case 'outline.color':
      return pick(look.outline.color.toLowerCase(), d.outline.color.toLowerCase())
    case 'shadow.type':
      return pick(look.shadow, d.shadow)
    case 'background.color':
      return look.background === 'auto' ? undefined : look.background.color
    case 'background.dark':
      return look.background === 'auto' ? undefined : look.background.dark
    default:
      return undefined
  }
}

/** A value checked against its definition: numbers clamped (and rounded when integer); null when unusable. */
export function checkParamValue(def: StyleParamDef, v: unknown): { value: ParamValue; warning?: string } | null {
  switch (def.type) {
    case 'number': {
      if (typeof v !== 'number' || !Number.isFinite(v)) return null
      const n = def.integer ? Math.round(v) : v
      const c = Math.min(def.max ?? Infinity, Math.max(def.min ?? -Infinity, n))
      return c === n ? { value: c } : { value: c, warning: `${styleParamId(def)}: ${v} is outside ${def.min}–${def.max}, clamped to ${c}` }
    }
    case 'color':
      return typeof v === 'string' && COLOR_PATTERN.test(v) ? { value: v } : null
    case 'boolean':
      return typeof v === 'boolean' ? { value: v } : null
    case 'select':
      return typeof v === 'string' && (def.options ?? []).some((o) => o.value === v) ? { value: v } : null
  }
}

export interface ResolvedStyleParams {
  values: StyleParamValues
  warnings: string[]
}

/**
 * One value per parameter of `def`: `look.params[<group>.<key>]` when valid, else the legacy look field (when it
 * differs from the generic default), else the parameter's default. Never throws; problems become warnings.
 */
export function resolveStyleParams(def: StyleDef, look: Look): ResolvedStyleParams {
  const values: StyleParamValues = {}
  const warnings: string[] = []
  const given = look.params ?? {}
  for (const p of def.params) {
    const id = styleParamId(p)
    if (Object.hasOwn(given, id)) {
      const checked = checkParamValue(p, given[id])
      if (checked) {
        values[id] = checked.value
        if (checked.warning) warnings.push(checked.warning)
        continue
      }
      warnings.push(`${id}: invalid value ${JSON.stringify(given[id])}, using default`)
    }
    const legacy = legacyValue(id, look)
    const checked = legacy === undefined ? null : checkParamValue(p, legacy)
    values[id] = checked ? checked.value : p.default
  }
  const known = new Set(def.params.map(styleParamId))
  for (const key of Object.keys(given)) if (!known.has(key)) warnings.push(`${key}: not a parameter of style "${def.id}", ignored`)
  return { values, warnings }
}

/** `params` without the entries equal to the style's defaults (what a file stores); unknown keys are kept. */
export function compactStyleParams(def: StyleDef, params: Readonly<Record<string, ParamValue>>): Record<string, ParamValue> {
  const defaults = new Map(def.params.map((p) => [styleParamId(p), p.default]))
  const out: Record<string, ParamValue> = {}
  for (const [k, v] of Object.entries(params)) {
    const d = defaults.get(k)
    const same = d !== undefined && (typeof d === 'string' && typeof v === 'string' ? d.toLowerCase() === v.toLowerCase() : d === v)
    if (!same) out[k] = v
  }
  return out
}

/** The look fields in effect for a style: its parameters where it has them, else the legacy field or the style default. */
export interface EffectiveLook {
  background: LookBackground | 'auto'
  light: LookLight
  outline: LookOutline
  shadow: StyleShadow
  /** 0..1 (`shadow.strength`, default 0.5): how far the ground shadow pulls toward the dark tone / its opacity. */
  shadowStrength: number
}

/**
 * Combines a style's resolved parameter values with the look: groups the style defines as parameters come from
 * `values`; the others from the legacy look field when it differs from the generic default, else `def.defaults`.
 * The background stays `'auto'` when the style's default is automatic and neither `look.params` nor the look
 * sets it. A `background.swatch` parameter other than `canvas` (illustration) sets it to that swatch.
 */
export function effectiveLook(def: StyleDef, values: StyleParamValues, look: Look): EffectiveLook {
  const has = (id: string) => Object.hasOwn(values, id)
  const d = LOOK_DEFAULTS
  const num = (id: string, legacy: number, legacyDef: number, styleDef: number) =>
    has(id) ? (values[id] as number) : legacy !== legacyDef ? legacy : styleDef
  const bool = (id: string, legacy: boolean, legacyDef: boolean, styleDef: boolean) =>
    has(id) ? (values[id] as boolean) : legacy !== legacyDef ? legacy : styleDef
  const str = (id: string, legacy: string, legacyDef: string, styleDef: string) =>
    has(id) ? (values[id] as string) : legacy.toLowerCase() !== legacyDef.toLowerCase() ? legacy : styleDef

  const light: LookLight = {
    azimuth: num('light:key.azimuth', look.light.azimuth, d.light.azimuth, def.defaults.light.azimuth),
    elevation: num('light:key.elevation', look.light.elevation, d.light.elevation, def.defaults.light.elevation),
    followCamera: bool('light:key.follow', look.light.followCamera, d.light.followCamera, def.defaults.light.followCamera),
  }
  const outline: LookOutline = {
    enabled: bool('outline.on', look.outline.enabled, d.outline.enabled, def.defaults.outline.enabled),
    width: num('outline.width', look.outline.width, d.outline.width, def.defaults.outline.width),
    crease: num('outline.crease', look.outline.crease, d.outline.crease, def.defaults.outline.crease),
    color: str('outline.color', look.outline.color, d.outline.color, def.defaults.outline.color),
  }
  const shadow = (has('shadow.type') ? values['shadow.type'] : look.shadow !== d.shadow ? look.shadow : def.defaults.shadow) as StyleShadow
  const shadowStrength = has('shadow.strength') ? (values['shadow.strength'] as number) : 0.5

  let background: LookBackground | 'auto'
  // A background swatch (illustration) is an explicit background: its colour and dark tone; 'canvas' keeps the rest.
  const swatch = has('background.swatch') && typeof values['background.swatch'] === 'string' ? illustrationBackground(values['background.swatch']) : undefined
  const explicitParam = Object.hasOwn(look.params ?? {}, 'background.color') || Object.hasOwn(look.params ?? {}, 'background.dark')
  if (swatch) background = { ...swatch }
  else if (look.background !== 'auto' && !explicitParam) background = { ...look.background }
  else if (has('background.color') && (explicitParam || def.defaults.background !== 'auto')) {
    const color = values['background.color'] as string
    background = { color, dark: has('background.dark') ? (values['background.dark'] as string) : autoDarkTone(color) }
  } else background = def.defaults.background === 'auto' ? 'auto' : { ...def.defaults.background }
  return { background, light, outline, shadow, shadowStrength }
}
