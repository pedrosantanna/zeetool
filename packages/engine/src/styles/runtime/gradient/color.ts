// Node-safe CPU mirror of the colour maths of the gradient surface (`gradient/surface.ts` evaluates the same
// formulas in TSL): OKLab conversions, the hue step toward a target hue, and the ramp weights of the two ends.
// Linear sRGB in and out. Used by the tests and by the catalog documentation of the defaults.

export type Rgb = [number, number, number]
export type Lab = [number, number, number]

const cbrt = (x: number) => Math.cbrt(x)

/** Linear sRGB to OKLab (Björn Ottosson, public domain). */
export function linearToOklab([r, g, b]: Rgb): Lab {
  const l = cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}

/** OKLab to linear sRGB (not clamped). */
export function oklabToLinear([L, a, b]: Lab): Rgb {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]
}

const wrapPi = (d: number) => Math.atan2(Math.sin(d), Math.cos(d))

/**
 * Signed hue step (radians) of hue `h` toward `target` for a shift of at most `amount` radians: the full amount (never more than
 * the distance, so no overshoot), tapering to zero over the last 15% before the opposite hue so the sign never flips abruptly.
 */
export function hueStep(h: number, target: number, amount: number): number {
  const delta = wrapPi(target - h)
  const lim = Math.abs(delta)
  const x = Math.min(1, Math.max(0, (lim - 0.85 * Math.PI) / (0.15 * Math.PI)))
  const taper = 1 - x * x * (3 - 2 * x)
  return Math.sign(delta) * Math.min(amount, lim) * taper
}

const smooth = (x: number) => {
  const t = Math.min(1, Math.max(0, x))
  return t * t * (3 - 2 * t)
}

/** Weights of the two ends of a ramp at `t` (0 bottom .. 1 top) around the `midpoint` where the authored colour sits. */
export function rampWeights(t: number, midpoint: number): { top: number; bottom: number } {
  const m = Math.min(0.95, Math.max(0.05, midpoint))
  return { top: smooth((t - m) / (1 - m)), bottom: smooth((m - t) / m) }
}

export interface RampEnds {
  /** Degrees of hue shift at the ends (toward `warmHue` at the top, `coolHue` at the bottom), OKLab hue angles in degrees. */
  topShift: number
  bottomShift: number
  warmHue: number
  coolHue: number
  /** OKLab lightness added at the top / removed at the bottom. */
  topLight: number
  bottomLight: number
  /** Chroma multipliers at the ends. */
  topChroma: number
  bottomChroma: number
  midpoint: number
}

const rad = (d: number) => (d * Math.PI) / 180

/** The hue-shifted ramp of one linear colour at ramp coordinate `t` (0 bottom .. 1 top); clamped to >= 0. */
export function rampShift(rgb: Rgb, t: number, e: RampEnds): Rgb {
  const [L, a, b] = linearToOklab(rgb)
  const C = Math.hypot(a, b)
  const h = Math.atan2(b, a)
  const w = rampWeights(t, e.midpoint)
  const h2 = h + hueStep(h, rad(e.warmHue), rad(e.topShift) * w.top) + hueStep(h, rad(e.coolHue), rad(e.bottomShift) * w.bottom)
  const L2 = L + e.topLight * w.top - e.bottomLight * w.bottom
  const C2 = C * (1 + (e.topChroma - 1) * w.top) * (1 + (e.bottomChroma - 1) * w.bottom)
  const out = oklabToLinear([L2, C2 * Math.cos(h2), C2 * Math.sin(h2)])
  return [Math.max(0, out[0]), Math.max(0, out[1]), Math.max(0, out[2])]
}

/** Ramp coordinate from a height: 0 at `min`, 1 at `min + span`, clamped, then shaped by `curve` (gamma). */
export function rampCoordinate(value: number, min: number, span: number, curve: number): number {
  const t = Math.min(1, Math.max(0, (value - min) / Math.max(span, 1e-6)))
  return t ** Math.max(curve, 1e-3)
}
