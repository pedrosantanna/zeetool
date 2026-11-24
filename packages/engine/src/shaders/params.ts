import { COLOR_PATTERN, type ParamValue, type ShaderPreset } from '../schema/material.js'

export type ParamType = 'number' | 'color' | 'boolean' | 'texture'

export interface ParamDef {
  key: string
  label: string
  type: ParamType
  default: ParamValue
  min?: number
  max?: number
  step?: number
  integer?: boolean
  description?: string
}

export const PRESET_LABELS: Record<ShaderPreset, string> = {
  pbr: 'PBR',
  toon: 'Toon',
  pixel: 'Pixel',
  matcap: 'Matcap',
  clay: 'Clay',
  glass: 'Glass',
  illustration: 'Illustration',
  plush: 'Plush',
}

const num = (key: string, label: string, def: number, min: number, max: number, step: number, integer = false): ParamDef => ({
  key,
  label,
  type: 'number',
  default: def,
  min,
  max,
  step,
  ...(integer ? { integer: true } : {}),
})
const color = (key: string, label: string, def: string): ParamDef => ({ key, label, type: 'color', default: def })

export const PRESET_PARAMS: Record<ShaderPreset, ParamDef[]> = {
  pbr: [
    color('color', 'Color', '#bfbfbf'),
    num('metalness', 'Metalness', 0, 0, 1, 0.01),
    num('roughness', 'Roughness', 0.5, 0, 1, 0.01),
    color('emissive', 'Emissive', '#000000'),
    num('emissiveIntensity', 'Emissive intensity', 0, 0, 10, 0.1),
  ],
  toon: [
    color('color', 'Color', '#4f9dff'),
    num('bands', 'Bands', 3, 2, 8, 1, true),
    num('rimAmount', 'Rim amount', 0.25, 0, 1, 0.01),
    color('rimColor', 'Rim color', '#ffffff'),
    num('outlineWidth', 'Outline width', 0.015, 0, 0.1, 0.001),
    color('outlineColor', 'Outline color', '#111111'),
    num('softness', 'Softness', 0, 0, 1, 0.01),
    num('outlinePx', 'Outline px', 0, 0, 12, 0.25),
  ],
  pixel: [
    color('color', 'Color', '#e07a5f'),
    num('levels', 'Levels', 4, 2, 16, 1, true),
    num('pixelSize', 'Pixel size', 4, 1, 16, 1, true),
    { key: 'dither', label: 'Dither', type: 'boolean', default: true },
  ],
  matcap: [
    { key: 'matcap', label: 'Matcap', type: 'texture', default: 'builtin:matcaps/clay.png' },
    color('color', 'Tint', '#ffffff'),
  ],
  clay: [
    color('color', 'Color', '#c9b7a5'),
    num('roughness', 'Roughness', 0.85, 0.5, 1, 0.01),
    num('rim', 'Rim', 0.15, 0, 1, 0.01),
  ],
  glass: [
    color('color', 'Color', '#ffffff'),
    num('transmission', 'Transmission', 1, 0, 1, 0.01),
    num('roughness', 'Roughness', 0.05, 0, 1, 0.01),
    num('ior', 'IOR', 1.5, 1, 2.333, 0.01),
    num('thickness', 'Thickness', 0.5, 0, 5, 0.05),
  ],
  // Two-tone illustration: lit = color; shade = mix(color × shade × ambient tint, background dark, k).
  illustration: [
    color('color', 'Color', '#ffb59e'),
    num('shade', 'Shade', 0.56, 0, 1, 0.01),
    num('k', 'Dark mix', 0.36, 0, 1, 0.01),
    num('tint', 'Ambient tint', 0.5, 0, 1, 0.01),
    num('softness', 'Softness', 0, 0, 1, 0.01),
  ],
  // Plush: low-contrast soft bands and a fuzzy rim.
  plush: [
    color('color', 'Color', '#f2b8c6'),
    num('bands', 'Bands', 3, 2, 8, 1, true),
    num('contrast', 'Contrast', 0.3, 0, 1, 0.01),
    num('softness', 'Softness', 0.35, 0, 1, 0.01),
    num('rim', 'Rim', 0.55, 0, 1, 0.01),
    num('fuzz', 'Fuzz', 0.5, 0, 1, 0.01),
    num('k', 'Dark mix', 0.2, 0, 1, 0.01),
  ],
}

export const BUILTIN_TEXTURES: { ref: string; label: string }[] = [
  { ref: 'builtin:matcaps/clay.png', label: 'Clay' },
  { ref: 'builtin:matcaps/studio.png', label: 'Studio' },
  { ref: 'builtin:matcaps/chrome.png', label: 'Chrome' },
]

export interface ResolvedParams {
  values: Record<string, ParamValue>
  warnings: string[]
}

/** Fills defaults, clamps ranges and drops unknown keys. Never throws; problems become warnings. */
export function resolveParams(defs: ParamDef[], params: Record<string, ParamValue>): ResolvedParams {
  const values: Record<string, ParamValue> = {}
  const warnings: string[] = []
  for (const def of defs) {
    const v = params[def.key]
    if (v === undefined) {
      values[def.key] = def.default
      continue
    }
    switch (def.type) {
      case 'number': {
        if (typeof v !== 'number' || !Number.isFinite(v)) {
          values[def.key] = def.default
          warnings.push(`${def.key}: expected number, using default`)
          break
        }
        let out = def.integer ? Math.round(v) : v
        const lo = def.min ?? -Infinity
        const hi = def.max ?? Infinity
        const clamped = Math.min(hi, Math.max(lo, out))
        if (clamped !== out) {
          warnings.push(`${def.key}: ${v} is outside ${def.min ?? '−∞'}–${def.max ?? '∞'}, clamped to ${clamped}`)
          out = clamped
        }
        values[def.key] = out
        break
      }
      case 'color':
        if (typeof v === 'string' && COLOR_PATTERN.test(v)) values[def.key] = v
        else if (typeof v === 'string') {
          values[def.key] = def.default
          warnings.push(`${def.key}: "${v}" is not a #rrggbb color, using default`)
        } else {
          values[def.key] = def.default
          warnings.push(`${def.key}: expected color, using default`)
        }
        break
      case 'boolean':
        if (typeof v === 'boolean') values[def.key] = v
        else {
          values[def.key] = def.default
          warnings.push(`${def.key}: expected boolean, using default`)
        }
        break
      case 'texture':
        if (typeof v === 'string' && v.length > 0) values[def.key] = v
        else {
          values[def.key] = def.default
          warnings.push(`${def.key}: expected texture, using default`)
        }
        break
    }
  }
  const known = new Set(defs.map((d) => d.key))
  for (const key of Object.keys(params)) {
    if (!known.has(key)) warnings.push(`${key}: unknown parameter, ignored`)
  }
  return { values, warnings }
}

const TYPES: ParamType[] = ['number', 'color', 'boolean', 'texture']

/** Validates parameter definitions declared by a custom shader module. Throws `<index>.<field>: <problem>`. */
export function validateParamDefs(input: unknown): ParamDef[] {
  if (!Array.isArray(input)) throw new Error('params: expected an array')
  return input.map((raw, i): ParamDef => {
    const fail = (field: string, problem: string): never => {
      throw new Error(`${i}.${field}: ${problem}`)
    }
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return fail('key', 'expected an object')
    const d = raw as Record<string, unknown>
    if (typeof d.key !== 'string' || d.key === '') fail('key', 'expected a non-empty string')
    if (typeof d.label !== 'string' || d.label === '') fail('label', 'expected a non-empty string')
    if (!TYPES.includes(d.type as ParamType)) fail('type', `expected one of ${TYPES.join(', ')}`)
    if (d.default === undefined) fail('default', 'is required')
    const type = d.type as ParamType
    const dv = d.default
    if (type === 'number' && (typeof dv !== 'number' || !Number.isFinite(dv))) fail('default', 'expected a number')
    if (type === 'boolean' && typeof dv !== 'boolean') fail('default', 'expected a boolean')
    if (type === 'color' && !(typeof dv === 'string' && COLOR_PATTERN.test(dv))) fail('default', 'expected a #rrggbb color')
    if (type === 'texture' && typeof dv !== 'string') fail('default', 'expected a string')
    for (const f of ['min', 'max', 'step'] as const) {
      if (d[f] !== undefined && (typeof d[f] !== 'number' || !Number.isFinite(d[f]))) fail(f, 'expected a number')
    }
    if (d.integer !== undefined && typeof d.integer !== 'boolean') fail('integer', 'expected a boolean')
    if (d.description !== undefined && typeof d.description !== 'string') fail('description', 'expected a string')
    const out: ParamDef = { key: d.key as string, label: d.label as string, type, default: dv as ParamValue }
    for (const f of ['min', 'max', 'step'] as const) if (d[f] !== undefined) out[f] = d[f] as number
    if (d.integer !== undefined) out.integer = d.integer as boolean
    if (d.description !== undefined) out.description = d.description as string
    return out
  })
}

