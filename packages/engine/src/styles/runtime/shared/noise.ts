// Procedural, deterministic noise and dither patterns in TSL (no textures). Every function is a pure function of
// its inputs, so a style that feeds it the stage time (`frame.time`) stays deterministic per frame.
import { dot, float, floor, fract, Fn, mix, mod, sin, smoothstep, vec2, vec3 } from 'three/tsl'
import type { AnyNode } from '../types.js'

type N = AnyNode

/** Hash of a 2D point to 0..1 (Dave Hoskins' hash12; stable on WebGPU and WebGL2). */
export const hash12: (p: N) => N = Fn(([p]: [N]) => {
  const p3 = fract(vec3(p.x, p.y, p.x).mul(0.1031)).toVar()
  p3.addAssign(dot(p3, p3.yzx.add(33.33)))
  return fract(p3.x.add(p3.y).mul(p3.z))
}) as N

/** Hash of a 3D point to 0..1. */
export const hash13: (p: N) => N = Fn(([p]: [N]) => {
  const p3 = fract(vec3(p).mul(0.1031)).toVar()
  p3.addAssign(dot(p3, p3.zyx.add(31.32)))
  return fract(p3.x.add(p3.y).mul(p3.z))
}) as N

/** Smooth value noise in 0..1 over a 2D point (one cell per unit). */
export const valueNoise2: (p: N) => N = Fn(([p]: [N]) => {
  const i = floor(p)
  const f: N = fract(p)
  const u: N = f.mul(f).mul(float(3).sub(f.mul(2)))
  const a = hash12(i)
  const b = hash12(i.add(vec2(1, 0)))
  const c = hash12(i.add(vec2(0, 1)))
  const d = hash12(i.add(vec2(1, 1)))
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y)
}) as N

/** Fractal value noise (4 octaves) in 0..1. */
export const fbm2: (p: N) => N = Fn(([p]: [N]) => {
  const sum = float(0).toVar()
  const q = vec2(p).toVar()
  let amp = 0.5
  for (let i = 0; i < 4; i++) {
    sum.addAssign(valueNoise2(q).mul(amp))
    q.assign(q.mul(2.03).add(17.1))
    amp *= 0.5
  }
  return sum.div(0.9375)
}) as N

/** 4×4 Bayer threshold in 0..1 for an integer pixel coordinate (ordered dither). */
export const bayer4: (coord: N) => N = Fn(([coord]: [N]) => {
  const p = mod(floor(coord), 4)
  const b2 = (q: N): N => {
    const x = mod(q.x, 2)
    const y = mod(q.y, 2)
    return x.mul(2).add(y.mul(3)).sub(x.mul(y).mul(4)) // 0 2 / 3 1
  }
  const coarse = b2(floor(p.div(2)))
  const fine = b2(p)
  return fine.mul(4).add(coarse).add(0.5).div(16)
}) as N

/** Film grain in -0.5..0.5 for a pixel coordinate and a frame seed (e.g. floor(time × fps)). */
export const grainNoise: (coord: N, seed: N) => N = Fn(([coord, seed]: [N, N]) => {
  return hash12(floor(coord).add(vec2(seed.mul(17.17), seed.mul(-9.31)))).sub(0.5)
}) as N

/** Soft band: 0 below `edge - width`, 1 above `edge + width`. */
export const band = (x: N, edge: N, width: N): N => smoothstep(float(edge).sub(width), float(edge).add(width), x)

/** Cheap periodic wobble in -1..1 (sum of two sines), for time-driven flicker. */
export const wobble = (t: N, rate = 1): N => sin(float(t).mul(rate * 6.2831)).mul(0.6).add(sin(float(t).mul(rate * 15.7)).mul(0.4))
