// Hatch lines in TSL (tonal-art-map idea, procedural). Screen mode: straight lines at an angle on the output-pixel grid.
// Surface mode: lines are level sets of f = dot(positionGeometry, n) (slices of the object along a direction, so they
// wrap the form and stay on it while orbiting or skinning: positionGeometry is the bind-pose position); the slice
// spacing is picked per pixel from the derivative of f so lines keep a constant pixel spacing and width, cross-fading
// between two power-of-two spacings (every second line of the finer set fades out) so nothing pops.
import { abs, cos, exp2, float, floor, fract, fwidth, log2, max, mix, normalize, positionGeometry, select, sin, smoothstep, vec2, vec3 } from 'three/tsl'
import { hash12 } from '../shared/noise.js'
import type { AnyNode } from '../types.js'

type N = AnyNode

export interface HatchInputs {
  /** Output-pixel coordinate of the fragment. */
  p: N
  /** Device px per output px. */
  pixelScale: N
  /** 1 = surface mode, 0 = screen mode. */
  surface: N
  /** Base angle (radians). */
  angle: N
  /** Line spacing and weight in output px, weight variation 0..1. */
  spacing: N
  weight: N
  variation: N
}

/** Ink coverage (0..1) of one hatch layer at `darkness` above `start`; `layer` picks the direction (0, 1 = +90°, 2 = +45°). */
export function hatchLayer(h: HatchInputs, layer: number, darkness: N, start: N): N {
  const turn = [0, Math.PI / 2, Math.PI / 4][layer]!
  const a = h.angle.add(turn)
  // Screen: f in output px, one px per px.
  const fScreen = h.p.x.mul(cos(a)).add(h.p.y.mul(sin(a)))
  // Surface: slice direction in object space, tilted out of every axis plane so no flat face is parallel to the slices.
  const tilt = [0.55, -0.55, 0.8][layer]!
  const n = normalize(vec3(cos(a), sin(a), tilt))
  const fSurf = positionGeometry.dot(n)
  const f = select(h.surface.greaterThan(0.5), fSurf, fScreen)
  // Units of f per output px (1 on screen).
  const perPx: N = select(h.surface.greaterThan(0.5), max(fwidth(fSurf).mul(h.pixelScale), 1e-6), float(1))
  const level = log2(h.spacing.mul(perPx))
  const s0 = select(h.surface.greaterThan(0.5), exp2(floor(level)), h.spacing)
  const fade = select(h.surface.greaterThan(0.5), fract(level), float(0))
  const amount = smoothstep(start, start.add(0.12), darkness)
  const grow = smoothstep(start, float(1), darkness)
  const lineAt = (spacing: N, seed: number): N => {
    const u = f.div(spacing)
    const index = floor(u.add(0.5))
    const distPx = abs(fract(u.add(0.5)).sub(0.5)).mul(spacing).div(perPx)
    const jitter = hash12(vec2(index, float(seed + layer * 7))).sub(0.5).mul(2).mul(h.variation)
    const half = h.weight.mul(0.5).mul(mix(float(0.55), float(1.35), grow)).mul(float(1).add(jitter))
    const aa = float(0.6).div(h.pixelScale)
    return float(1).sub(smoothstep(half.sub(aa), half.add(aa), distPx))
  }
  return mix(lineAt(s0, 1), lineAt(s0.mul(2), 2), fade).mul(amount)
}
