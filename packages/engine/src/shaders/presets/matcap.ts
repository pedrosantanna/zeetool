import { MeshMatcapNodeMaterial } from 'three/webgpu'
import type { PresetBuilder } from '../createMaterial.js'
import { PRESET_PARAMS } from '../params.js'
import { TextureSlot } from '../textures.js'
import { createParamUniforms } from '../uniforms.js'

/** Matcap shading from a texture (`builtin:` or object-relative), tinted by `color`. Lights are ignored. */
export const buildMatcap: PresetBuilder = async (values, ctx) => {
  const u = createParamUniforms(PRESET_PARAMS.matcap, values)
  const material = new MeshMatcapNodeMaterial()
  material.colorNode = u.color.color!
  const slot = new TextureSlot('matcap', ctx, true)
  const first = await slot.set(values.matcap as string)
  material.matcap = slot.texture
  return {
    material,
    uniforms: { ...u.color },
    warnings: first.warnings,
    async update(v) {
      u.write(v)
      const { changed, warnings } = await slot.set(v.matcap as string)
      if (changed) {
        // The shader branches on whether a matcap is present, so a swap recompiles (rare: texture picks only).
        material.matcap = slot.texture
        material.needsUpdate = true
      }
      return warnings
    },
    dispose: () => slot.dispose(),
  }
}
