// Screen-space lines of the sketch look, drawn in `post` over the (misregistered) fills: a heavy silhouette where a
// part meets the paper and thinner inner lines between parts, at creases and at depth jumps, found in the shared id
// pass like the Stage outline (8 neighbours per ring, fractional width in device px; adapted from post/outline.ts).
// The lookup point wobbles with a low-frequency noise in output px and the silhouette weight swings along the
// stroke, so the line reads as drawn by hand rather than traced.
import { Color, Vector2 } from 'three'
import { abs, clamp, dot, float, floor, Fn, int, Loop, max, orthographicDepthToViewZ, smoothstep, perspectiveDepthToViewZ, screenUV, select, step, uniform, vec2, vec3, vec4 } from 'three/tsl'
import { valueNoise2 } from '../shared/noise.js'
import type { AnyNode, PostInput } from '../types.js'

type N = AnyNode

/** Largest ring searched (device px): a 12 px silhouette at 2× supersample. */
export const SKETCH_MAX_RADIUS = 12

export interface SketchLineUniforms {
  /** Half widths in device px. */
  silHalf: N
  innerHalf: N
  /** Rings searched (int). */
  radius: N
  creaseCos: N
  depth: N
  pressure: N
  /** Wobble amplitude and length in output px. */
  wobble: N
  wobbleScale: N
  /** Fill misregistration in output px (x, y) and the amplitude of its slow drift. */
  offset: N
  drift: N
  /** Share of the contour re-stroked and the offset of that second pass (output px). */
  restroke: N
  restrokeOffset: N
  ink: N
}

export function createSketchLineUniforms(): SketchLineUniforms {
  return {
    silHalf: uniform(2.5),
    innerHalf: uniform(0.9),
    radius: uniform(3, 'int'),
    creaseCos: uniform(Math.cos((35 * Math.PI) / 180)),
    depth: uniform(1),
    pressure: uniform(0.3),
    wobble: uniform(0.9),
    wobbleScale: uniform(70),
    offset: uniform(new Vector2()),
    drift: uniform(1),
    restroke: uniform(0.35),
    restrokeOffset: uniform(2),
    ink: uniform(new Color(0, 0, 1)),
  }
}

/** Half widths in device px and the rings to search for line widths given in output px. */
export function sketchLineRadius(silhouettePx: number, innerPx: number, pixelScale: number): { sil: number; inner: number; radius: number } {
  const s = Math.max(0, silhouettePx) * Math.max(0, pixelScale) * 0.5
  const i = Math.max(0, innerPx) * Math.max(0, pixelScale) * 0.5
  return { sil: s, inner: i, radius: Math.min(SKETCH_MAX_RADIUS, Math.max(1, Math.ceil(Math.max(s, i)))) }
}

/** The fills (sampled `offset` output px away) with the ink lines over them; linear, alpha kept. */
export function sketchLines(input: PostInput, u: SketchLineUniforms): N {
  const ids: N = input.ids
  const idsDepth: N = input.idsDepth
  const frame = input.frame
  const color: N = input.color
  return Fn(() => {
    const res: N = frame.resolution
    const texel: N = vec2(1, 1).div(res)
    const scale: N = frame.pixelScale
    const px: N = screenUV.mul(res).div(scale) // output px
    // Hand wobble of the lookup point (output px → uv) and the silhouette's pressure swing.
    const w: N = vec2(valueNoise2(px.div(u.wobbleScale)), valueNoise2(px.div(u.wobbleScale).add(vec2(41.3, 17.9)))).sub(0.5).mul(2).mul(u.wobble)
    const uv: N = screenUV.add(w.mul(scale).mul(texel))
    const swing: N = valueNoise2(px.div(u.wobbleScale.mul(1.7)).add(vec2(5.1, 9.7))).sub(0.5).mul(2).mul(u.pressure)
    const silHalf: N = u.silHalf.mul(float(1).add(swing)).max(0)
    // Re-stroke: a second, thinner pass over parts of the contour, a couple of px off the first.
    const rs: N = vec2(valueNoise2(px.div(u.wobbleScale.mul(3.1)).add(vec2(3.7, 1.3))), valueNoise2(px.div(u.wobbleScale.mul(3.1)).add(vec2(8.2, 6.6)))).sub(0.5).mul(2)
    const uv2: N = uv.add(rs.normalize().mul(u.restrokeOffset).mul(scale).mul(texel))
    const restrokeMask: N = smoothstep(float(1.05).sub(u.restroke), float(1.15).sub(u.restroke), valueNoise2(px.div(u.wobbleScale.mul(1.3)).add(vec2(13.3, 2.9))))
    const a2 = ids.sample(uv2)
    const aBg2 = a2.w.lessThan(1.5)

    const viewDistance = (q: N): N => {
      const d = idsDepth.sample(q).x
      return select(frame.ortho.greaterThan(0.5), orthographicDepthToViewZ(d, frame.near, frame.far), perspectiveDepthToViewZ(d, frame.near, frame.far)).negate()
    }
    const a = ids.sample(uv)
    const aBg = a.w.lessThan(1.5)
    const za = select(aBg, float(0), viewDistance(uv)).toVar()
    const nz = max(abs(a.z), 0.15)
    const covS = float(0).toVar()
    const covI = float(0).toVar()
    const covR = float(0).toVar()
    Loop({ start: int(1), end: u.radius, type: 'int', condition: '<=' }, ({ i }: { i: N }) => {
      const r = float(i)
      const d = floor(r.mul(0.7071).add(0.5))
      const kS = float(0).toVar()
      const kI = float(0).toVar()
      const kR = float(0).toVar()
      const offsets = [vec2(r, 0), vec2(r.negate(), 0), vec2(0, r), vec2(0, r.negate()), vec2(d, d), vec2(d.negate(), d), vec2(d, d.negate()), vec2(d.negate(), d.negate())]
      for (const o of offsets) {
        const q = uv.add(o.mul(texel))
        const b = ids.sample(q)
        const bBg = b.w.lessThan(1.5)
        kS.assign(max(kS, select(aBg.notEqual(bBg), float(1), float(0))))
        const bBg2 = ids.sample(uv2.add(o.mul(texel))).w.lessThan(1.5)
        kR.assign(max(kR, select(aBg2.notEqual(bBg2), float(1), float(0))))
        const both = aBg.or(bBg).not()
        const differ = abs(a.w.sub(b.w)).greaterThan(0.5)
        const crease: N = dot(a.xyz, b.xyz).lessThan(u.creaseCos)
        // Depth jump larger than a slope-scaled tolerance (relative to the distance, like the look outline).
        const zb = viewDistance(q)
        const tol = za.mul(0.004).mul(r).div(nz).add(za.mul(0.01))
        const jump: N = step(tol, abs(za.sub(zb))).mul(u.depth)
        kI.assign(max(kI, select(both, max(select(differ.or(crease), float(1), float(0)), jump), float(0))))
      }
      covS.assign(max(covS, step(0.5, kS).mul(clamp(silHalf.sub(r).add(1), 0, 1))))
      covI.assign(max(covI, step(0.5, kI).mul(clamp(u.innerHalf.sub(r).add(1), 0, 1))))
      covR.assign(max(covR, step(0.5, kR).mul(clamp(u.innerHalf.mul(0.8).sub(r).add(1), 0, 1))))
    })
    const cov: N = max(max(covS, covI), covR.mul(restrokeMask).mul(0.85))
    // Fills, misregistered against the lines: a fixed offset plus a slow drift, so they stop short or cross in places.
    const drift: N = vec2(valueNoise2(px.div(u.wobbleScale.mul(2.2)).add(vec2(21.1, 4.4))), valueNoise2(px.div(u.wobbleScale.mul(2.2)).add(vec2(2.5, 31.7)))).sub(0.5).mul(2).mul(u.drift)
    const c = color.sample(screenUV.sub(u.offset.add(drift).mul(scale).mul(texel)))
    const keep = float(1).sub(cov)
    const alpha = cov.add(c.a.mul(keep))
    const rgb = vec3(u.ink).mul(cov).add(c.rgb.mul(c.a).mul(keep)).div(max(alpha, 1e-4))
    return vec4(rgb, alpha)
  })()
}
