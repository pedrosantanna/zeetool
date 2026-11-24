import { MeshPhysicalNodeMaterial } from 'three/webgpu'
import type { PresetBuilder } from '../createMaterial.js'
import { PRESET_PARAMS } from '../params.js'
import { createParamUniforms } from '../uniforms.js'

/** Physical transmission glass. `transmissionNode` being set is what enables the transmission pass. */
export const buildGlass: PresetBuilder = (values) => {
  const u = createParamUniforms(PRESET_PARAMS.glass, values)
  const material = new MeshPhysicalNodeMaterial({ transparent: true })
  material.colorNode = u.color.color!
  material.transmissionNode = u.num.transmission!
  material.roughnessNode = u.num.roughness!
  material.iorNode = u.num.ior!
  material.thicknessNode = u.num.thickness!
  return { material, uniforms: { ...u.color, ...u.num }, update: (v) => u.write(v) }
}
