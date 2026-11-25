// Riso swatches and ink snapping on the CPU (no three/webgpu): the printable swatches of an ink set, their printed
// colour (inks multiply on the paper) and OKLab, and the nearest swatch of a colour. The material does the same
// nearest-swatch search per pixel against the OKLab values computed here (uniforms), so textures snap per texel.
import { Color } from 'three'
import { RISO_INK_SETS, type RisoInkSetId } from '../../catalog/riso.js'
import type { StyleParamValues } from '../../params.js'

export type Vec3 = [number, number, number]
export type Vec4 = [number, number, number, number]

/** Fixed swatch slots: paper, 4 solids, 4 tints, 6 overprints (pairs). The shader's coverage constants follow this order. */
export const SWATCH_COVERAGE: readonly Vec4[] = (() => {
  const out: Vec4[] = [[0, 0, 0, 0]]
  for (let i = 0; i < 4; i++) out.push([0, 1, 2, 3].map((k) => (k === i ? 1 : 0)) as Vec4)
  for (let i = 0; i < 4; i++) out.push([0, 1, 2, 3].map((k) => (k === i ? 0.5 : 0)) as Vec4)
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) out.push([0, 1, 2, 3].map((k) => (k === i || k === j ? 1 : 0)) as Vec4)
  return out
})()
export const SWATCH_COUNT = SWATCH_COVERAGE.length // 15

/** sRGB hex → linear RGB. */
export function linearOf(hex: string): Vec3 {
  const c = new Color(hex)
  return [c.r, c.g, c.b]
}

/** Linear sRGB → OKLab (Björn Ottosson, public domain formulas). */
export function oklab([r, g, b]: Vec3): Vec3 {
  const l = Math.cbrt(Math.max(0, 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b))
  const m = Math.cbrt(Math.max(0, 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b))
  const s = Math.cbrt(Math.max(0, 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b))
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}

/** Linear mix factor of an ink at a perceptual opacity (same curve as `inkOpacity` in print.ts). */
export const inkOpacityOf = (k: number): number => 1 - Math.pow(Math.min(1, Math.max(0, 1 - k)), 2.2)

/** Printed colour of a coverage vector: the paper times each ink layer, mix(1, ink, inkOpacity(coverage × opacity)). */
export function printColor(paper: Vec3, inks: readonly Vec3[], coverage: Vec4, opacity: number): Vec3 {
  const c: Vec3 = [...paper]
  inks.forEach((ink, i) => {
    const k = inkOpacityOf((coverage[i] ?? 0) * opacity)
    for (let ch = 0; ch < 3; ch++) c[ch] = c[ch]! * (1 + (ink[ch]! - 1) * k)
  })
  return c
}

export interface RisoPalette {
  paper: Vec3
  /** Linear colours of inks A–D (D may be unused). */
  inks: Vec3[]
  count: number
  opacity: number
  /** One entry per swatch slot: enabled, printed colour, OKLab. */
  swatches: { enabled: boolean; coverage: Vec4; color: Vec3; lab: Vec3 }[]
  /** Index (0–3) of the shade ink and of the ink that shades surfaces already printed in it. */
  shade: number
  shadeAlt: number
}

const SLOT = { A: 0, B: 1, C: 2, D: 3 } as Record<string, number>

/** The palette in effect for resolved riso parameter values. */
export function risoPalette(values: StyleParamValues): RisoPalette {
  const setId = String(values['material.inkSet'] ?? 'coral-navy-plum')
  const count = Math.min(4, Math.max(2, Math.round(Number(values['material.inkCount'] ?? 3))))
  const str = (id: string, def: string) => (typeof values[id] === 'string' ? (values[id] as string) : def)
  const custom = [str('material.inkA', '#ff6a5c'), str('material.inkB', '#1f2a6b'), str('material.inkC', '#8a2f6e'), str('material.inkD', '#f2c12e')]
  const backgroundPaper = str('background.color', '#f6d6d3')
  const set = setId in RISO_INK_SETS ? RISO_INK_SETS[setId as RisoInkSetId] : null
  const hexes = set ? [...set.inks, custom[3]!] : custom
  const paperHex = set ? set.paper : backgroundPaper
  const paper = linearOf(paperHex)
  const inks = hexes.map(linearOf)
  const opacity = Number(values['material.opacity'] ?? 0.92)
  const tints = values['material.tints'] !== false
  const overprints = values['material.overprints'] !== false
  const swatches = SWATCH_COVERAGE.map((coverage, slot) => {
    const used = coverage.map((v, i) => (v > 0 ? i : -1)).filter((i) => i >= 0)
    const inRange = used.every((i) => i < count)
    const enabled = slot === 0 || (inRange && (slot < 5 || (slot < 9 ? tints : overprints)))
    const color = printColor(paper, inks.slice(0, count), coverage, opacity)
    return { enabled, coverage, color, lab: oklab(color) }
  })
  const lum = (c: Vec3) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
  let shade = Math.min(SLOT[String(values['material.shadeInk'] ?? 'B')] ?? 1, count - 1)
  const others = [0, 1, 2, 3].filter((i) => i < count && i !== shade).sort((a, b) => lum(inks[a]!) - lum(inks[b]!))
  const shadeAlt = others[0] ?? shade
  if (shade < 0) shade = 0
  return { paper, inks, count, opacity, swatches, shade, shadeAlt }
}

/** Weighted OKLab distance² (lightness weighted by `wL`: the shade is drawn separately, so hue matters more). */
export function labDistance2(a: Vec3, b: Vec3, wL: number): number {
  const dl = (a[0] - b[0]) * wL
  return dl * dl + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2
}

/** Index of the enabled swatch nearest to a linear colour (what the material does per pixel). */
export function nearestSwatch(color: Vec3, palette: RisoPalette, wL = 0.7, paperBias = 3): number {
  const lab = oklab(color)
  let best = 0
  let bestD = Infinity
  palette.swatches.forEach((s, i) => {
    if (!s.enabled) return
    const d = labDistance2(lab, s.lab, wL) * (i === 0 ? paperBias : 1)
    if (d < bestD) {
      bestD = d
      best = i
    }
  })
  return best
}
