// Node-safe style catalog: ids, labels, descriptions, parameter definitions and defaults of every style. The
// schema, the CLI and the UI read it; each style's runtime (browser) lives in styles/runtime/<id>.ts.
// Each style owns its file under catalog/; this file only aggregates them.
import { STYLE_IDS, type StyleId, normalizeStyleId } from './ids.js'
import type { Look, LookSurface } from '../schema/look.js'
import { compactStyleParams, effectiveLook, resolveStyleParams, type EffectiveLook, type StyleDef, type StyleParamValues, type StylePreset } from './params.js'
import { compactSurfaceParams, getSurfaceDef } from './surfaces/catalog.js'
import { sourceStyle } from './catalog/source.js'
import { illustrationStyle } from './catalog/illustration.js'
import { lineartStyle } from './catalog/lineart.js'
import { grainStyle } from './catalog/grain.js'
import { toonStyle } from './catalog/toon.js'
import { pixelStyle } from './catalog/pixel.js'
import { retroStyle } from './catalog/retro.js'
import { ditherStyle } from './catalog/dither.js'
import { subsurfaceStyle } from './catalog/subsurface.js'
import { vinylStyle } from './catalog/vinyl.js'
import { clayStyle } from './catalog/clay.js'
import { feltStyle } from './catalog/felt.js'
import { lowpolyStyle } from './catalog/lowpoly.js'
import { risoStyle } from './catalog/riso.js'
import { inkStyle } from './catalog/ink.js'
import { hatchStyle } from './catalog/hatch.js'
import { posterStyle } from './catalog/poster.js'
import { wireStyle } from './catalog/wire.js'
import { hologramStyle } from './catalog/hologram.js'
import { oceanStyle } from './catalog/ocean.js'
import { sketchStyle } from './catalog/sketch.js'
import { paintStyle } from './catalog/paint.js'
import { drybrushStyle } from './catalog/drybrush.js'
import { screentoneStyle } from './catalog/screentone.js'
import { spriteStyle } from './catalog/sprite.js'
import { gradientStyle } from './catalog/gradient.js'
import { duotoneStyle } from './catalog/duotone.js'
import { nocturneStyle } from './catalog/nocturne.js'

export { STYLE_IDS, STYLE_ALIASES, isStyleId, normalizeStyleId, type StyleId, type LegacyStyleId } from './ids.js'

/** Every style by id. */
export const STYLE_CATALOG: Readonly<Record<StyleId, StyleDef>> = Object.freeze({
  source: sourceStyle,
  illustration: illustrationStyle,
  lineart: lineartStyle,
  sketch: sketchStyle,
  grain: grainStyle,
  toon: toonStyle,
  paint: paintStyle,
  drybrush: drybrushStyle,
  screentone: screentoneStyle,
  pixel: pixelStyle,
  sprite: spriteStyle,
  retro: retroStyle,
  dither: ditherStyle,
  subsurface: subsurfaceStyle,
  vinyl: vinylStyle,
  clay: clayStyle,
  felt: feltStyle,
  lowpoly: lowpolyStyle,
  gradient: gradientStyle,
  poster: posterStyle,
  riso: risoStyle,
  ink: inkStyle,
  duotone: duotoneStyle,
  hatch: hatchStyle,
  wire: wireStyle,
  hologram: hologramStyle,
  nocturne: nocturneStyle,
  ocean: oceanStyle,
})

/** The catalog entries in `STYLE_IDS` order. */
export const STYLE_DEFS: readonly StyleDef[] = STYLE_IDS.map((id) => STYLE_CATALOG[id])

/** The definition of a style id (aliases such as `plush` resolved); `source` for an unknown id. */
export function getStyleDef(id: string): StyleDef {
  return STYLE_CATALOG[normalizeStyleId(id) ?? 'source']
}

/** The preset `presetId` of a style, or undefined. */
export function getStylePreset(styleId: string, presetId: string): StylePreset | undefined {
  return getStyleDef(styleId).presets?.find((p) => p.id === presetId)
}

export interface ResolvedLookStyle {
  def: StyleDef
  /** One value per parameter, keyed `<group>.<key>`. */
  values: StyleParamValues
  /** Background, key light, outline and shadow in effect. */
  effective: EffectiveLook
  warnings: string[]
}

/** The style of a resolved look with every parameter value and the look fields in effect. */
export function resolveLookStyle(look: Look): ResolvedLookStyle {
  const def = getStyleDef(look.style)
  const { values, warnings } = resolveStyleParams(def, look)
  return { def, values, effective: effectiveLook(def, values, look), warnings }
}

/** The look as a file stores it: `params` and surface `params` without default values, and no empty records. */
export function compactLook(look: Look): Look {
  const { params, surfaces, decals, ...rest } = look
  const style = normalizeStyleId(look.style) ?? look.style
  const out: Look = { ...rest, style }
  if (params) {
    const compact = compactStyleParams(getStyleDef(style), params)
    if (Object.keys(compact).length > 0) out.params = compact
  }
  if (surfaces) {
    const kept: NonNullable<Look['surfaces']> = {}
    for (const [key, entry] of Object.entries(surfaces)) {
      const { params: surfaceParams, ...other } = entry
      const next: LookSurface = { ...other }
      if (surfaceParams) {
        // Parameters of an entry without a surface belong to whatever surface a more general entry names: keep them all.
        const def = entry.surface ? getSurfaceDef(entry.surface) : undefined
        const compact = def ? compactSurfaceParams(def, surfaceParams) : surfaceParams
        if (Object.keys(compact).length > 0) next.params = compact
      }
      if (Object.keys(next).length > 0) kept[key] = next
    }
    if (Object.keys(kept).length > 0) out.surfaces = kept
  }
  if (decals && decals.length > 0) out.decals = decals
  return out
}
