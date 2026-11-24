import { MeshStandardNodeMaterial } from 'three/webgpu'
import type { PresetBuilder } from '../createMaterial.js'
import { PRESET_PARAMS } from '../params.js'
import { createParamUniforms } from '../uniforms.js'

/** Metal/rough PBR: color, metalness, roughness, emissive × emissiveIntensity. */
export const buildPbr: PresetBuilder = (values) => {
  const u = createParamUniforms(PRESET_PARAMS.pbr, values)
  const material = new MeshStandardNodeMaterial()
  material.colorNode = u.color.color!
  material.metalnessNode = u.num.metalness!
  material.roughnessNode = u.num.roughness!
  material.emissiveNode = u.color.emissive!.mul(u.num.emissiveIntensity!)
  return { material, uniforms: { ...u.color, ...u.num }, update: (v) => u.write(v) }
}
