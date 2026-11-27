// Post chain of the `duotone` style: chromatic aberration on the scene colour, GTAO, then the gradient map of the lit
// image (content only: the background keeps its exact colour), halation (bloom tinted toward a light blue), vignette
// and film grain. A pass that is switched on or off rebuilds the graph (`invalidatePost`); every value is a uniform.
// GTAO and bloom are three's addons (MIT).
import type { Camera } from 'three'
import { float, floor, length, luminance, max, mix, pow, screenCoordinate, screenUV, select, smoothstep, vec2, vec3, vec4 } from 'three/tsl'
import { ao } from 'three/addons/tsl/display/GTAONode.js'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import type { StyleParamValues } from '../../params.js'
import { grainNoise } from '../shared/noise.js'
import type { TrackedUniforms } from '../subsurface/shading.js'
import type { AnyNode, PostInput, StyleQuality } from '../types.js'
import { DISPLAY_GAMMA } from './math.js'

type N = AnyNode

const AO_QUALITY: Record<StyleQuality, { scale: number; samples: number }> = {
  low: { scale: 0.5, samples: 8 },
  normal: { scale: 0.5, samples: 12 },
  high: { scale: 1, samples: 16 },
}

export class DuotonePost {
  private aoNode: N = null
  private disposables: { dispose(): void }[] = []
  private key = ''

  constructor(
    private readonly u: TrackedUniforms,
    private quality: StyleQuality,
    private readonly invalidate: () => void,
  ) {}

  private on(params: StyleParamValues, id: string): boolean {
    return params[id] === true
  }

  structure(params: StyleParamValues): string {
    return [this.on(params, 'post:ao.on'), this.on(params, 'post:bloom.on')].join()
  }

  update(params: StyleParamValues): void {
    this.u.mark('post:ao.on', 'post:bloom.on')
    const k = this.structure(params)
    if (this.key !== '' && k !== this.key) this.invalidate()
    this.key = k
  }

  setQuality(q: StyleQuality, params: StyleParamValues): void {
    this.quality = q
    if (this.aoNode) {
      this.aoNode.resolutionScale = AO_QUALITY[q].scale
      this.aoNode.samples.value = AO_QUALITY[q].samples
    }
    this.update(params)
  }

  build(input: PostInput, params: StyleParamValues): N {
    this.release()
    this.key = this.structure(params)
    const u = this.u
    const f = input.frame
    const texel = vec2(1, 1).div(f.resolution)
    const camera: Camera = input.camera
    const scene: N = input.color
    const opaque = float(1).sub(f.transparent)

    // Chromatic aberration: red and blue sampled along the radius, growing toward the frame edge (output px).
    const off = screenUV.sub(0.5)
    const shift = off.mul(2).mul(u.float('post:aberration.amount')).mul(f.pixelScale).mul(texel)
    const ca: N = vec4(scene.sample(screenUV.add(shift)).r, scene.sample(screenUV).g, scene.sample(screenUV.sub(shift)).b, scene.sample(screenUV).a)
    let color: N = ca

    const ids: N = input.ids
    const content = smoothstep(1.4, 1.6, ids.sample(screenUV).w)

    // Occlusion on the lit image, before the map, so contacts and corners fall toward the dark colour.
    if (this.on(params, 'post:ao.on')) {
      const node: N = ao(input.idsDepth, ids, camera)
      node.resolutionScale = AO_QUALITY[this.quality].scale
      node.samples.value = AO_QUALITY[this.quality].samples
      node.radius = u.float('post:ao.radius')
      node.thickness = u.float('post:ao.thickness')
      node.distanceFallOff = float(1)
      node.scale = float(1)
      this.aoNode = node
      this.disposables.push(node)
      const tex: N = node.getTextureNode()
      let occ: N = float(0)
      for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) occ = occ.add(tex.sample(screenUV.add(vec2(x * 2, y * 2).mul(texel))).r)
      occ = occ.div(9)
      color = vec4(color.rgb.mul(mix(float(1), occ, u.float('post:ao.strength').mul(content))), color.a)
    }

    // Gradient map: perceptual luminance → three stops, mixed in display space, back to linear.
    const gamma = float(DISPLAY_GAMMA)
    const lum: N = max(luminance(color.rgb).mul(float(2).pow(u.float('post:gradient.exposure'))), 0)
    const t: N = pow(lum, float(1).div(gamma)).sub(0.5).mul(u.float('post:gradient.contrast')).add(0.5).clamp(0, 1)
    const dark: N = pow(u.color('post:gradient.dark'), float(1).div(gamma))
    const mid: N = pow(u.color('post:gradient.mid'), float(1).div(gamma))
    const light: N = pow(u.color('post:gradient.light'), float(1).div(gamma))
    const p: N = u.float('post:gradient.midPosition')
    const lower: N = mix(dark, mid, t.div(p))
    const upper: N = mix(mid, light, t.sub(p).div(float(1).sub(p)))
    const mapped: N = pow((select as N)(t.lessThan(p), lower, upper), gamma)
    color = vec4(mix(color.rgb, mapped, content), color.a)

    // Halation: bloom of the mapped image, tinted, added around the bright edges.
    if (this.on(params, 'post:bloom.on')) {
      const b: N = bloom(color, u.float('post:bloom.strength'), u.float('post:bloom.radius'), u.float('post:bloom.threshold'))
      this.disposables.push(b)
      color = vec4(color.rgb.add(b.rgb.mul(u.color('post:bloom.tint')).mul(float(1).sub(content.mul(0.85)))), color.a)
    }

    const d = length(screenUV.sub(0.5).mul(vec2(f.resolution.x.div(f.resolution.y), 1))).mul(1.25)
    const v = float(1).sub(u.float('post:vignette.amount').mul(smoothstep(0.35, 1.1, d)).mul(opaque))
    color = vec4(color.rgb.mul(v), color.a)

    const seed = floor(f.time.mul(24)).mul(u.float('post:grain.animated'))
    const g = grainNoise(floor(screenCoordinate.xy.div(f.pixelScale)), seed).mul(u.float('post:grain.amount'))
    color = vec4(color.rgb.add(vec3(g).mul(mix(opaque, float(1), color.a))), color.a)
    return color
  }

  private release(): void {
    for (const d of this.disposables) d.dispose()
    this.disposables = []
    this.aoNode = null
  }

  dispose(): void {
    this.release()
  }
}
