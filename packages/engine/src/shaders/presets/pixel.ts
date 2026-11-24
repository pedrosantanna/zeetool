import { abs, float, floor, mix, mod, output, screenCoordinate, vec4 } from 'three/tsl'
import type { Node } from 'three/webgpu'
import { MeshLambertNodeMaterial } from 'three/webgpu'
import type { PresetBuilder } from '../createMaterial.js'
import { PRESET_PARAMS } from '../params.js'
import { createParamUniforms } from '../uniforms.js'

type FloatNode = Node<'float'>

/** 2×2 Bayer index for bits (a, b) ∈ {0, 1}: [[0, 2], [3, 1]] = 2·(a xor b) + b. */
const bayer2 = (a: FloatNode, b: FloatNode): FloatNode => abs(a.sub(b)).mul(2).add(b)

/**
 * Faceted, posterized look. Lambert with flat shading; `outputNode` (the documented hook that replaces
 * the final color after lighting, before tone mapping and output color space conversion) quantizes
 * `output.rgb` to `levels` steps. With `dither` on, the rounding threshold comes from a 4×4 Bayer
 * matrix over `screenCoordinate / pixelSize` cells; off, it rounds at 0.5.
 */
export const buildPixel: PresetBuilder = (values) => {
  const u = createParamUniforms(PRESET_PARAMS.pixel, values)
  const material = new MeshLambertNodeMaterial({ flatShading: true })
  material.colorNode = u.color.color!

  const cell = floor(screenCoordinate.xy.div(u.num.pixelSize!))
  const x = mod(cell.x, 4)
  const y = mod(cell.y, 4)
  // M4(x, y) = 4·M2(x & 1, y & 1) + M2(x >> 1, y >> 1)
  const m4 = bayer2(mod(x, 2), mod(y, 2)).mul(4).add(bayer2(floor(x.div(2)), floor(y.div(2))))
  const threshold = mix(float(0.5), m4.add(0.5).div(16), u.num.dither!)
  const steps = u.num.levels!.sub(1)
  material.outputNode = vec4(floor(output.rgb.mul(steps).add(threshold)).div(steps), output.a)

  return { material, uniforms: { ...u.color, ...u.num }, update: (v) => u.write(v) }
}
