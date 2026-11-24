import { dot, float, fwidth, max, mix, normalWorld, smoothstep, vec3 } from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import type { PresetBuilder } from '../createMaterial.js'
import { defaultLookUniforms, type LookUniforms } from '../lookUniforms.js'
import { PRESET_PARAMS } from '../params.js'
import { createParamUniforms } from '../uniforms.js'

// TSL generics are too strict for mixed float/vec3 math on uniforms; the graph is checked at build time.
type N = any

/**
 * Two-tone surface of the illustration look: the base color where the key light falls and, past a hard
 * terminator, `mix(base × shade × ambient tint, background dark, k)`. The ambient tint is the background's
 * hue mixed toward white by `tint`; light and background come from the Stage's shared look uniforms.
 * `softness` widens the terminator from about one pixel (fwidth) to a soft gradient.
 */
export function illustrationColor(base: N, shade: N, k: N, tint: N, softness: N, look: LookUniforms): N {
  const n = normalWorld.normalize()
  const d = dot(n, look.lightDir).sub(0.03)
  const w = max(fwidth(d).mul(0.75).add(softness.mul(0.6)), 1e-4)
  const lit = smoothstep(w.negate(), w, d)
  const ambient = mix(vec3(1, 1, 1), look.hue, tint)
  const shadeColor = mix(base.mul(shade).mul(ambient), look.dark, k)
  return mix(shadeColor, base, lit)
}

export const buildIllustration: PresetBuilder = (values, ctx) => {
  const u = createParamUniforms(PRESET_PARAMS.illustration, values)
  const look = ctx.look ?? defaultLookUniforms()
  // Unlit: the look's key light is the only light; scene lights and environment do not change the tones.
  const material = new MeshBasicNodeMaterial()
  material.colorNode = illustrationColor(u.color.color!, u.num.shade!, u.num.k!, u.num.tint!, u.num.softness ?? float(0), look)
  return { material, uniforms: { ...u.color, ...u.num }, update: (v) => u.write(v) }
}
