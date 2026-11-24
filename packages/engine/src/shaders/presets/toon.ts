import { BackSide, DataTexture, NearestFilter, RedFormat } from 'three'
import { dot, float, min, normalLocal, normalView, positionLocal, positionViewDirection, smoothstep, step } from 'three/tsl'
import { MeshBasicNodeMaterial, MeshToonNodeMaterial } from 'three/webgpu'
import type { PresetBuilder } from '../createMaterial.js'
import { PRESET_PARAMS } from '../params.js'
import { createParamUniforms } from '../uniforms.js'

/**
 * A `bands`-texel luminance ramp 0..255 (one R8 texel per band). RedFormat + UnsignedByte maps to
 * R8 on WebGL2 and r8unorm on WebGPU, the same format three's own toon example uses.
 */
export function gradientTexture(bands: number): DataTexture {
  const data = new Uint8Array(bands)
  for (let i = 0; i < bands; i++) data[i] = Math.round((i / (bands - 1)) * 255)
  const tex = new DataTexture(data, bands, 1, RedFormat)
  tex.minFilter = NearestFilter
  tex.magFilter = NearestFilter
  tex.generateMipmaps = false
  tex.needsUpdate = true
  return tex
}

/**
 * Cel shading through a gradient map, a rim light on the emissive slot, and an inverted-hull outline
 * (back faces pushed out along the normal) as a separate shell material.
 */
export const buildToon: PresetBuilder = (values) => {
  const u = createParamUniforms(PRESET_PARAMS.toon, values)
  const material = new MeshToonNodeMaterial()
  material.colorNode = u.color.color!
  let bands = values.bands as number
  material.gradientMap = gradientTexture(bands)

  // Rim: 1 − N·V is 0 facing the camera and 1 at the silhouette. The lower edge is capped below 1 so
  // smoothstep never gets equal edges (undefined in WGSL/GLSL) and rimAmount 0 switches it off.
  const rim = float(1).sub(dot(normalView, positionViewDirection))
  const edge = min(float(1).sub(u.num.rimAmount!), 0.999)
  material.emissiveNode = u.color.rimColor!.mul(smoothstep(edge, 1, rim)).mul(step(1e-4, u.num.rimAmount!))

  const shell = new MeshBasicNodeMaterial({ side: BackSide })
  shell.colorNode = u.color.outlineColor!
  shell.positionNode = positionLocal.add(normalLocal.mul(u.num.outlineWidth!))
  shell.visible = (values.outlineWidth as number) > 0

  return {
    material,
    shells: [shell],
    uniforms: { ...u.color, ...u.num },
    update(v) {
      u.write(v)
      shell.visible = (v.outlineWidth as number) > 0
      if (v.bands !== bands) {
        bands = v.bands as number
        const old = material.gradientMap
        material.gradientMap = gradientTexture(bands)
        material.needsUpdate = true
        old?.dispose()
      }
    },
    dispose() {
      material.gradientMap?.dispose()
    },
  }
}
