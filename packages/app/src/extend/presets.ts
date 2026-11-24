import type { MaterialPresetDef, MaterialSpec, ParamValue } from '@zee-tool/engine'
import type { ConfigResponse } from './loadConfig'

/** What picking a workspace material preset writes: its base preset with its params, as `main`. */
export function materialsOfPreset(def: MaterialPresetDef): MaterialSpec[] {
  return [{ id: 'main', preset: def.base, params: { ...def.params } }]
}

const norm = (v: ParamValue): ParamValue => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : v)

/**
 * The workspace preset the materials currently equal (one preset material, same base and params).
 * Presets without params are skipped: they equal the built-in, which keeps the highlight.
 */
export function matchMaterialPreset(materials: MaterialSpec[], defs: MaterialPresetDef[]): MaterialPresetDef | null {
  const spec = materials[0]
  if (materials.length !== 1 || !spec || !('preset' in spec)) return null
  const params = spec.params ?? {}
  for (const def of defs) {
    const keys = Object.keys(def.params)
    if (keys.length === 0 || def.base !== spec.preset || keys.length !== Object.keys(params).length) continue
    if (keys.every((k) => k in params && norm(params[k]!) === norm(def.params[k]!))) return def
  }
  return null
}

/** Banner lines (`zee.config.ts: <message>`) for a load error and each validation problem. */
export function bannerMessages(res: Pick<ConfigResponse, 'problems' | 'error'> | null): string[] {
  if (!res) return []
  return [...(res.error !== null ? [res.error] : []), ...res.problems].map((m) => `zee.config.ts: ${m}`)
}
