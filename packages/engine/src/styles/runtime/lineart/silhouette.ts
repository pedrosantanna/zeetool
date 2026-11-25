// Heavier outer contour for line art: a band of ink along every edge between a part and the background, found in the
// shared id pass the same way the look outline finds its edges (8 neighbours per ring, fractional width in device
// px), so it sits exactly under the Stage outline and only widens it on the silhouette. Adapted from post/outline.ts.
import { Color } from 'three'
import { clamp, float, floor, Fn, int, Loop, max, screenUV, select, step, uniform, vec2, vec3, vec4 } from 'three/tsl'
import type { AnyNode, PostInput } from '../types.js'

type N = AnyNode

/** Largest search radius (device px). */
export const SILHOUETTE_MAX_RADIUS = 8

export interface SilhouetteUniforms {
  /** Half of the band width in device px. */
  halfWidth: N
  /** Rings searched (int). */
  radius: N
  /** Ink (linear). */
  ink: N
}

export function createSilhouetteUniforms(): SilhouetteUniforms {
  return { halfWidth: uniform(1.2), radius: uniform(2, 'int'), ink: uniform(new Color(0, 0, 1)) }
}

/** Band width in device px and the rings to search for `widthPx` output px at `pixelScale`. */
export function silhouetteRadius(widthPx: number, pixelScale: number): { half: number; radius: number } {
  const w = Math.max(0, widthPx) * Math.max(0, pixelScale)
  return { half: w / 2, radius: Math.min(SILHOUETTE_MAX_RADIUS, Math.max(1, Math.ceil(w / 2))) }
}

/** `input.color` with the silhouette band in `u.ink` over it (linear, alpha kept for transparent renders). */
export function silhouetteComposite(input: PostInput, u: SilhouetteUniforms): N {
  const ids: N = input.ids
  const texel = vec2(1, 1).div(input.frame.resolution)
  return Fn(() => {
    const a = ids.sample(screenUV)
    const aBg = a.w.lessThan(1.5)
    const cov = float(0).toVar()
    Loop({ start: int(1), end: u.radius, type: 'int', condition: '<=' }, ({ i }: { i: N }) => {
      const r = float(i)
      const d = floor(r.mul(0.7071).add(0.5))
      const k = float(0).toVar()
      const offsets = [vec2(r, 0), vec2(r.negate(), 0), vec2(0, r), vec2(0, r.negate()), vec2(d, d), vec2(d.negate(), d), vec2(d, d.negate()), vec2(d.negate(), d.negate())]
      for (const o of offsets) {
        const b = ids.sample(screenUV.add(o.mul(texel)))
        const bBg = b.w.lessThan(1.5)
        k.assign(max(k, select(aBg.notEqual(bBg), float(1), float(0))))
      }
      cov.assign(max(cov, step(0.5, k).mul(clamp(u.halfWidth.sub(r).add(1), 0, 1))))
    })
    const c: N = input.color
    const keep = float(1).sub(cov)
    const alpha = cov.add(c.a.mul(keep))
    const rgb = vec3(u.ink).mul(cov).add(c.rgb.mul(c.a).mul(keep)).div(max(alpha, 1e-4))
    return vec4(rgb, alpha)
  })()
}
