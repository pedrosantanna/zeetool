import { BackSide, DataTexture, LinearFilter, NearestFilter, RedFormat } from 'three'
import {
  dot,
  float,
  min,
  mix,
  modelScale,
  modelViewMatrix,
  normalLocal,
  normalView,
  positionGeometry,
  positionLocal,
  positionViewDirection,
  select,
  smoothstep,
  step,
  vec4,
} from 'three/tsl'
import { MeshBasicNodeMaterial, MeshToonNodeMaterial } from 'three/webgpu'
import type { PresetBuilder } from '../createMaterial.js'
import { defaultLookUniforms } from '../lookUniforms.js'
import { PRESET_PARAMS } from '../params.js'
import { createParamUniforms } from '../uniforms.js'

/** Texels of the soft ramp (`softness` > 0), sampled with linear filtering. */
const SOFT_RAMP_SIZE = 256

/**
 * A luminance ramp for the toon gradient map. `softness` 0: `bands` texels 0..255 (one R8 texel per band,
 * nearest filtering), the classic hard cel steps. `softness` > 0: a 256-texel ramp whose band edges are
 * eased over `softness` of a band. RedFormat + UnsignedByte maps to R8 on WebGL2 and r8unorm on WebGPU,
 * the same format three's own toon example uses.
 */
export function gradientTexture(bands: number, softness = 0): DataTexture {
  let data: Uint8Array
  if (softness <= 0) {
    data = new Uint8Array(bands)
    for (let i = 0; i < bands; i++) data[i] = Math.round((i / (bands - 1)) * 255)
  } else {
    data = new Uint8Array(SOFT_RAMP_SIZE)
    const half = Math.min(softness, 1) / 2
    for (let i = 0; i < SOFT_RAMP_SIZE; i++) {
      const x = ((i + 0.5) / SOFT_RAMP_SIZE) * bands
      const band = Math.min(Math.floor(x), bands - 1)
      const f = x - band
      // Ease into the next band over the last `half` of this one and the first `half` of the next.
      let level = band
      if (f > 1 - half && band < bands - 1) level = band + smooth((f - (1 - half)) / (2 * half))
      else if (f < half && band > 0) level = band - 1 + smooth((f + half) / (2 * half))
      data[i] = Math.round((level / (bands - 1)) * 255)
    }
  }
  const tex = new DataTexture(data, data.length, 1, RedFormat)
  const filter = softness <= 0 ? NearestFilter : LinearFilter
  tex.minFilter = filter
  tex.magFilter = filter
  tex.generateMipmaps = false
  tex.needsUpdate = true
  return tex
}

function smooth(t: number): number {
  const x = Math.min(1, Math.max(0, t))
  return x * x * (3 - 2 * x)
}

/**
 * Cel shading through a gradient map, a rim light on the emissive slot, and an inverted-hull outline
 * (back faces pushed out along the normal) as a separate shell material. The hull width is
 * `outlineWidth` in object units, or, when `outlinePx` > 0, a constant `outlinePx` CSS px on screen
 * (from the Stage's look uniforms: pixel ratio × supersample and the world size of a pixel).
 */
export const buildToon: PresetBuilder = (values, ctx) => {
  const u = createParamUniforms(PRESET_PARAMS.toon, values)
  const look = ctx.look ?? defaultLookUniforms()
  const material = new MeshToonNodeMaterial()
  material.colorNode = u.color.color!
  let bands = values.bands as number
  let softness = values.softness as number
  material.gradientMap = gradientTexture(bands, softness)

  // Rim: 1 − N·V is 0 facing the camera and 1 at the silhouette. The lower edge is capped below 1 so
  // smoothstep never gets equal edges (undefined in WGSL/GLSL) and rimAmount 0 switches it off.
  const rim = float(1).sub(dot(normalView, positionViewDirection))
  const edge = min(float(1).sub(u.num.rimAmount!), 0.999)
  material.emissiveNode = u.color.rimColor!.mul(smoothstep(edge, 1, rim)).mul(step(1e-4, u.num.rimAmount!))

  const shell = new MeshBasicNodeMaterial({ side: BackSide })
  shell.colorNode = u.color.outlineColor!
  // World size of one device pixel at this vertex (the view distance is taken before the hull offset).
  const viewDistance = modelViewMatrix.mul(vec4(positionGeometry, 1)).z.negate()
  const pixelWorld = mix(viewDistance.mul(look.pxK), look.px0, look.ortho)
  const pxWidth = u.num.outlinePx!.mul(look.pixelScale).mul(pixelWorld).div(modelScale.x.max(1e-6))
  const width = select(u.num.outlinePx!.greaterThan(0), pxWidth, u.num.outlineWidth!)
  shell.positionNode = positionLocal.add(normalLocal.mul(width))
  const shellVisible = (v: Record<string, unknown>) => (v.outlineWidth as number) > 0 || (v.outlinePx as number) > 0
  shell.visible = shellVisible(values)

  return {
    material,
    shells: [shell],
    uniforms: { ...u.color, ...u.num },
    update(v) {
      u.write(v)
      shell.visible = shellVisible(v)
      if (v.bands !== bands || v.softness !== softness) {
        bands = v.bands as number
        softness = v.softness as number
        const old = material.gradientMap
        material.gradientMap = gradientTexture(bands, softness)
        material.needsUpdate = true
        old?.dispose()
      }
    },
    dispose() {
      material.gradientMap?.dispose()
    },
  }
}
