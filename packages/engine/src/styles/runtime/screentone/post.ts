// Private helpers of `screentone`: the post stage (sand grain weighted to the mid-tones, prismatic light-leak streaks).
// Both are functions of the output pixel and of uniforms, so a still camera gives the same frame every frame; the
// grain steps with the stage time only when `post:grain.animate` is on.
import { abs, clamp, cos, float, floor, fract, max, mix, pow, screenUV, sin, smoothstep, vec2, vec3, vec4 } from 'three/tsl'
import { hash12, valueNoise2 } from '../shared/noise.js'
import type { AnyNode, StyleFrameUniforms } from '../types.js'
import { outputPx } from './shade.js'

type N = AnyNode

/** Hue (turns), saturation, value to linear-ish rgb in 0..1 (the leak is an additive tint, so no gamma care). */
const hsv = (h: N, s: N, v: N): N => {
  const p = abs(fract(vec3(h).add(vec3(1, 2 / 3, 1 / 3))).mul(6).sub(3))
  return vec3(v).mul(mix(vec3(1, 1, 1), clamp(p.sub(1), 0, 1), s))
}

export interface ScreentonePost {
  color: N
  frame: StyleFrameUniforms
  f: (id: string) => N
}

/** The prismatic streak colour (rgb 0..1) and its mask at a screen position: a few soft diagonal pastel bands. */
export function prismaticLeak(frame: StyleFrameUniforms, f: (id: string) => N): { rgb: N; mask: N } {
  const aspect = frame.resolution.x.div(frame.resolution.y)
  const a = f('post:prism.angle').mul(Math.PI / 180)
  const q = vec2(screenUV.x.sub(0.5).mul(aspect), screenUV.y.sub(0.5))
  // Coordinate across the bands (perpendicular to their direction) and along them.
  const across = q.x.mul(cos(a)).add(q.y.mul(sin(a)))
  const along = q.y.mul(cos(a)).sub(q.x.mul(sin(a)))
  const k = f('post:prism.count')
  const phase = across.mul(k).mul(0.9)
  // Broad intensity envelope: a few bands of different strength that thin out along their length.
  const env = pow(max(sin(phase.mul(Math.PI * 2).add(0.7)).mul(0.5).add(0.5), 0), 1.6)
  const taper = float(1).sub(clamp(abs(along.add(valueNoise2(vec2(across.mul(3), 4.2)).sub(0.5).mul(0.5))), 0, 1.2).mul(0.55))
  const mask = env.mul(clamp(taper, 0, 1))
  const hue = fract(phase.mul(0.7).add(f('post:prism.hue')))
  return { rgb: hsv(hue, f('post:prism.saturation'), float(1)), mask }
}

/** The post graph: prismatic streaks (screen blend), then the sand grain weighted to the mid-tones. */
export function screentonePost({ color, frame, f }: ScreentonePost): N {
  const transparent = frame.transparent
  const cover = max(color.a, float(1).sub(transparent))
  const leak = prismaticLeak(frame, f)
  const lit0 = color.rgb.x.mul(0.3).add(color.rgb.y.mul(0.59)).add(color.rgb.z.mul(0.11))
  const k = f('post:prism.amount').mul(leak.mask).mul(smoothstep(0.08, 0.4, lit0))
  // Screen blend of the pastel bands.
  const rgb0 = float(1).sub(float(1).sub(color.rgb).mul(float(1).sub(leak.rgb.mul(k)))).mul(cover).add(color.rgb.mul(float(1).sub(cover)))
  // Sand grain in output pixels: a pixel hash plus a coarser one, stronger in the mid-tones, added in a display-like space.
  const p = outputPx(frame)
  const seed: N = floor(frame.time.mul(f('post:grain.fps'))).mul(f('post:grain.animate'))
  const cell = floor(p.div(f('post:grain.size')))
  const jitter1: N = vec2(seed.mul(17.17), seed.mul(-9.31))
  const jitter2: N = vec2(13.1, seed.mul(5.3))
  const fine: N = hash12(cell.add(jitter1)).sub(0.5)
  const coarse: N = hash12(floor(cell.div(2)).add(jitter2)).sub(0.5)
  const sand: N = fine.add(coarse.mul(0.5))
  const disp = pow(max(rgb0, vec3(0, 0, 0)), vec3(1 / 2.2))
  const lum = disp.x.mul(0.3).add(disp.y.mul(0.59)).add(disp.z.mul(0.11))
  const mid = mix(float(1), clamp(lum.mul(float(1).sub(lum)).mul(4), 0, 1), f('post:grain.midtones'))
  const grained = disp.add(sand.mul(f('post:grain.amount')).mul(mid).mul(cover))
  return vec4(pow(max(grained, vec3(0, 0, 0)), vec3(2.2)), color.a)
}
