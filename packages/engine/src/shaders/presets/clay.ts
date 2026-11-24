import { clamp, dot, float, normalView, positionViewDirection, pow } from 'three/tsl'
import { MeshStandardNodeMaterial } from 'three/webgpu'
import type { PresetBuilder } from '../createMaterial.js'
import { PRESET_PARAMS } from '../params.js'
import { createParamUniforms } from '../uniforms.js'

/** Matte sculpting clay: non-metal, rough, with a soft Fresnel rim tinted by the base color. */
export const buildClay: PresetBuilder = (values) => {
  const u = createParamUniforms(PRESET_PARAMS.clay, values)
  const material = new MeshStandardNodeMaterial()
  material.colorNode = u.color.color!
  material.metalnessNode = float(0)
  material.roughnessNode = u.num.roughness!
  // 1 − N·V is 0 facing the camera and 1 at the silhouette; clamped because flat-shaded or
  // interpolated normals can face slightly away from the viewer.
  const fresnel = clamp(float(1).sub(dot(normalView, positionViewDirection)), 0, 1)
  material.emissiveNode = u.color.color!.mul(u.num.rim!).mul(pow(fresnel, 3))
  return { material, uniforms: { ...u.color, ...u.num }, update: (v) => u.write(v) }
}
