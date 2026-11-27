// Node-safe surface catalog: ids, labels, families and parameter definitions of every surface. The schema, the CLI
// and the UI read it; each surface's runtime (browser) lives in surfaces/runtime/<id>.ts.
import type { ParamValue } from '../../schema/material.js'
import { checkParamValue, styleParamId, type StyleParamValues } from '../params.js'
import { isSurfaceId, SURFACE_IDS, type SurfaceId } from './ids.js'
import type { SurfaceDef } from './types.js'
import { claySurface } from './catalog/clay.js'
import { plasticSurface } from './catalog/plastic.js'
import { woolSurface } from './catalog/wool.js'
import { knitSurface } from './catalog/knit.js'
import { clothSurface } from './catalog/cloth.js'
import { mosaicSurface } from './catalog/mosaic.js'
import { strawSurface } from './catalog/straw.js'
import { glassSurface } from './catalog/glass.js'
import { neonSurface } from './catalog/neon.js'
import { flatSurface } from './catalog/flat.js'
import { airbrushSurface } from './catalog/airbrush.js'

export { SURFACE_IDS, SURFACE_FAMILIES, isSurfaceId, type SurfaceId, type SurfaceFamily } from './ids.js'
export type { SurfaceDef } from './types.js'

/** Every surface by id. */
export const SURFACE_CATALOG: Readonly<Record<SurfaceId, SurfaceDef>> = Object.freeze({
  clay: claySurface,
  plastic: plasticSurface,
  wool: woolSurface,
  knit: knitSurface,
  cloth: clothSurface,
  mosaic: mosaicSurface,
  straw: strawSurface,
  glass: glassSurface,
  neon: neonSurface,
  flat: flatSurface,
  airbrush: airbrushSurface,
})

/** The catalog entries in `SURFACE_IDS` order. */
export const SURFACE_DEFS: readonly SurfaceDef[] = SURFACE_IDS.map((id) => SURFACE_CATALOG[id])

/** The definition of a surface id, or undefined. */
export function getSurfaceDef(id: string): SurfaceDef | undefined {
  return isSurfaceId(id) ? SURFACE_CATALOG[id] : undefined
}

export interface ResolvedSurfaceParams {
  /** One value per parameter of the surface, keyed `material.<key>`. */
  values: StyleParamValues
  warnings: string[]
}

/** One value per parameter of `def`: the given value when valid (clamped), else the default. Never throws. */
export function resolveSurfaceParams(def: SurfaceDef, given: Readonly<Record<string, ParamValue>> = {}): ResolvedSurfaceParams {
  const values: StyleParamValues = {}
  const warnings: string[] = []
  const known = new Set<string>()
  for (const p of def.params) {
    const id = styleParamId(p)
    known.add(id)
    values[id] = p.default
    if (!Object.hasOwn(given, id)) continue
    const checked = checkParamValue(p, given[id])
    if (!checked) warnings.push(`surface ${def.id}: ${id} has an invalid value, using the default`)
    else {
      values[id] = checked.value
      if (checked.warning) warnings.push(`surface ${def.id}: ${checked.warning}`)
    }
  }
  for (const id of Object.keys(given)) if (!known.has(id)) warnings.push(`surface ${def.id}: no parameter "${id}"`)
  return { values, warnings }
}

/** The parameters as a file stores them: without values equal to the surface defaults. */
export function compactSurfaceParams(def: SurfaceDef, params: Readonly<Record<string, ParamValue>>): Record<string, ParamValue> {
  const defaults = new Map(def.params.map((p) => [styleParamId(p), p.default]))
  const out: Record<string, ParamValue> = {}
  for (const [k, v] of Object.entries(params)) {
    const d = defaults.get(k)
    const same = d !== undefined && (typeof d === 'string' && typeof v === 'string' ? d.toLowerCase() === v.toLowerCase() : d === v)
    if (!same) out[k] = v
  }
  return out
}
