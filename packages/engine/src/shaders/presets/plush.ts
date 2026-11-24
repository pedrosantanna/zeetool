import {
  clamp,
  dot,
  float,
  floor,
  fract,
  max,
  mix,
  mx_noise_float,
  normalView,
  normalWorld,
  positionLocal,
  positionViewDirection,
  smoothstep,
  vec3,
} from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import type { PresetBuilder } from '../createMaterial.js'
import { defaultLookUniforms } from '../lookUniforms.js'
import { PRESET_PARAMS } from '../params.js'
import { createParamUniforms } from '../uniforms.js'

/**
 * Soft toy look: half-Lambert light from the look's key light cut into `bands` low-contrast steps (each
 * step eased by `softness`), shade pulled slightly toward the background dark tone, and a fuzzy rim
 * (Fresnel broken up by object-space noise) in a lighter tint of the base color.
 */
export const buildPlush: PresetBuilder = (values, ctx) => {
  const u = createParamUniforms(PRESET_PARAMS.plush, values)
  const look = ctx.look ?? defaultLookUniforms()
  const base = u.color.color!
  const bands = u.num.bands!
  const material = new MeshBasicNodeMaterial()

  const ndl = dot(normalWorld.normalize(), look.lightDir).mul(0.5).add(0.5)
  const x = ndl.mul(bands)
  const half = max(u.num.softness!.mul(0.5), 1e-3)
  const stepped = clamp(floor(x).add(smoothstep(float(0.5).sub(half), float(0.5).add(half), fract(x))).div(bands), 0, 1)
  const light = mix(float(1).sub(u.num.contrast!), float(1), stepped)
  const ambient = mix(vec3(1, 1, 1), look.hue, 0.5)
  const shaded = mix(base.mul(light).mul(mix(ambient, vec3(1, 1, 1), stepped)), look.dark, u.num.k!.mul(float(1).sub(stepped)))

  const fresnel = clamp(float(1).sub(dot(normalView, positionViewDirection)), 0, 1)
  const noise = mx_noise_float(positionLocal.mul(48))
  const rim = smoothstep(0.45, 1, fresnel.add(noise.mul(u.num.fuzz!).mul(0.25))).mul(u.num.rim!)
  const rimColor = mix(base, vec3(1, 1, 1), 0.45)
  material.colorNode = mix(shaded, rimColor, rim)
  return { material, uniforms: { ...u.color, ...u.num }, update: (v) => u.write(v) }
}
