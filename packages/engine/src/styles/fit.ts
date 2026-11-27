// Style fit data of every style (building and adapting meshes and scenes): one file per style under fit/.
// Node-safe. Read by the CLI (`zee-tool style`), `kit.palette(style)` and the generated zee-style reference.
import type { StyleId } from './ids.js'
import type { StyleFit } from './fit/types.js'
import { sourceFit } from './fit/source.js'
import { illustrationFit } from './fit/illustration.js'
import { lineartFit } from './fit/lineart.js'
import { grainFit } from './fit/grain.js'
import { toonFit } from './fit/toon.js'
import { pixelFit } from './fit/pixel.js'
import { retroFit } from './fit/retro.js'
import { ditherFit } from './fit/dither.js'
import { subsurfaceFit } from './fit/subsurface.js'
import { vinylFit } from './fit/vinyl.js'
import { clayFit } from './fit/clay.js'
import { feltFit } from './fit/felt.js'
import { lowpolyFit } from './fit/lowpoly.js'
import { risoFit } from './fit/riso.js'
import { inkFit } from './fit/ink.js'
import { hatchFit } from './fit/hatch.js'
import { wireFit } from './fit/wire.js'
import { hologramFit } from './fit/hologram.js'
import { oceanFit } from './fit/ocean.js'
import { posterFit } from './fit/poster.js'
import { sketchFit } from './fit/sketch.js'
import { paintFit } from './fit/paint.js'
import { drybrushFit } from './fit/drybrush.js'
import { screentoneFit } from './fit/screentone.js'
import { spriteFit } from './fit/sprite.js'
import { gradientFit } from './fit/gradient.js'
import { duotoneFit } from './fit/duotone.js'
import { nocturneFit } from './fit/nocturne.js'

export { fit, focalToFov, type StyleFit, type FitSegments } from './fit/types.js'

/** Fit data by style id. */
const ALL: Record<string, StyleFit> = {
  source: sourceFit,
  illustration: illustrationFit,
  lineart: lineartFit,
  grain: grainFit,
  toon: toonFit,
  pixel: pixelFit,
  retro: retroFit,
  dither: ditherFit,
  subsurface: subsurfaceFit,
  vinyl: vinylFit,
  clay: clayFit,
  felt: feltFit,
  lowpoly: lowpolyFit,
  riso: risoFit,
  ink: inkFit,
  hatch: hatchFit,
  wire: wireFit,
  hologram: hologramFit,
  ocean: oceanFit,
  poster: posterFit,
  sketch: sketchFit,
  paint: paintFit,
  drybrush: drybrushFit,
  screentone: screentoneFit,
  sprite: spriteFit,
  gradient: gradientFit,
  duotone: duotoneFit,
  nocturne: nocturneFit,
}

export const STYLE_FIT = Object.freeze(ALL) as Readonly<Record<StyleId, StyleFit>>

/** The fit of a style id (`source` for an unknown one). */
export function getStyleFit(id: string): StyleFit {
  return ALL[id] ?? ALL.source!
}
