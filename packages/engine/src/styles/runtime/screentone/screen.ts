// Private helpers of `screentone`: the dot screen, the stipple and the crisp edge, as TSL nodes with CPU mirrors for
// the tests. Every pattern is a function of the output-pixel coordinate `p` (screen position / pixelScale), so the
// viewport and a supersampled render show the same dots, and of nothing that changes with time.
import { clamp, cos, float, fwidth, mix, smoothstep, vec2 } from 'three/tsl'
import { hash12 } from '../shared/noise.js'
import type { AnyNode } from '../types.js'

type N = AnyNode

/**
 * Cosine spot function of a screen of `pitch` px rotated by `angle` (radians): 1 at the dot centres, 0 at the points
 * between four dots. The area where it exceeds `1 - c` is exactly the fraction `c` (a checker of diamonds at 0.5).
 */
export function spotValue(p: N, pitch: N, angle: N): N {
  const c = cos(angle)
  const s = angle.sin()
  const q = vec2(p.x.mul(c).add(p.y.mul(s)), p.y.mul(c).sub(p.x.mul(s))).div(pitch).mul(Math.PI * 2)
  return float(0.5).add(cos(q.x).add(cos(q.y)).mul(0.25))
}

/** CPU mirror of `spotValue`. */
export function spotValueCpu(x: number, y: number, pitch: number, angle: number): number {
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  const qx = ((x * c + y * s) / pitch) * Math.PI * 2
  const qy = ((y * c - x * s) / pitch) * Math.PI * 2
  return 0.5 + (Math.cos(qx) + Math.cos(qy)) * 0.25
}

/**
 * Ink (0..1, anti-aliased) of a dot screen where the coverage `cov` (0..1) is the fraction of the area inked: nothing
 * at 0, everything at 1, round dots that grow into a checker and then into a net of holes in between.
 */
export function dotInk(cov: N, p: N, pitch: N, angle: N): N {
  const s = spotValue(p, pitch, angle)
  const aa = fwidth(s).mul(0.7).add(0.012)
  const t = float(1).sub(cov)
  const ink = smoothstep(t.sub(aa), t.add(aa), s)
  // The extremes are exact: no pinpricks at 0 and no pinholes at 1.
  return mix(ink.mul(smoothstep(0, 0.06, cov)), float(1), smoothstep(0.9, 1, cov))
}

/** Hard step of `cov` at 0.5, anti-aliased by the screen derivative (the crisp edge of a shape). */
export function crispInk(cov: N): N {
  const aa = fwidth(cov).mul(0.75).add(0.01)
  return smoothstep(float(0.5).sub(aa), float(0.5).add(aa), cov)
}

/** The transition coverage `cov` remapped so the dots take `band` (0..1) of the transition around its middle. */
export function bandCoverage(cov: N, band: N): N {
  const w = clamp(band, 0.02, 1)
  return clamp(cov.sub(0.5).div(w).add(0.5), 0, 1)
}

/** CPU mirror of `bandCoverage`. */
export function bandCoverageCpu(cov: number, band: number): number {
  const w = Math.min(1, Math.max(0.02, band))
  return Math.min(1, Math.max(0, (cov - 0.5) / w + 0.5))
}

/**
 * Coarse dark stipple: specks of `size` output px scattered on the light side of a shadow transition (cov below the
 * middle), densest around cov 0.3 and gone at 0 and 0.7. Returns ink 0/1.
 */
export function stippleInk(cov: N, p: N, size: N, amount: N, reach: N): N {
  const bump = smoothstep(0.06, 0.32, cov).mul(float(1).sub(smoothstep(0.32, 0.6, cov)))
  // The band is about 0.3 / fwidth(cov) px wide on the light side: cap it at `reach` output px so small forms stay clean.
  const cap = clamp(reach.mul(fwidth(cov)).div(0.3), 0, 1)
  const h = hash12(p.div(size).floor().add(vec2(31.7, 11.3)))
  return float(1).sub(smoothstep(0.0, 0.0001, h.sub(bump.mul(amount).mul(cap))))
}

/** CPU mirror of the stipple density (probability a cell is inked) at coverage `cov`. */
export function stippleDensityCpu(cov: number, amount: number): number {
  const sm = (a: number, b: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)
  }
  return sm(0.02, 0.32, cov) * (1 - sm(0.32, 0.72, cov)) * amount
}
