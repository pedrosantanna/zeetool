// Post chain of the felt style: ambient occlusion (GTAO from depth), slight depth of field focused on the content,
// a faint bloom, exposure and saturation, vignette and fine grain in output pixels. Passes switched off (or skipped by
// the quality) are left out of the graph; their parameters are uniforms.
import { abs, clamp, float, floor, length, luminance, max, mix, orthographicDepthToViewZ, perspectiveDepthToViewZ, screenCoordinate, screenSize, screenUV, select, smoothstep, uniform, vec2, vec3, vec4 } from 'three/tsl'
import { ao } from 'three/addons/tsl/display/GTAONode.js'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import { grainNoise } from '../shared/noise.js'
import type { StyleUniforms } from '../shared/uniforms.js'
import type { AnyNode, PostInput, StyleQuality } from '../types.js'

type N = AnyNode

export interface FeltPostFlags {
  ao: boolean
  dof: boolean
  bloom: boolean
}

/** Which passes are in the graph for these parameter values and quality (draft drops AO and DOF). */
export function feltPostFlags(values: Record<string, unknown>, quality: StyleQuality): FeltPostFlags {
  const draft = quality === 'low'
  return {
    ao: values['post:ao.on'] === true && !draft,
    dof: values['post:dof.on'] === true && !draft,
    bloom: values['post:bloom.on'] === true,
  }
}

/** World-space values the post chain needs, written per frame by the runtime. */
export class FeltPostState {
  readonly focus = uniform(5)
  readonly range = uniform(1)
  readonly aoRadius = uniform(0.25)
  aoNode: { radius: { value: number }; resolutionScale: number } | null = null
}

/** Golden-angle disc taps (radius 0..1). */
function discTaps(n: number): [number, number, number][] {
  const out: [number, number, number][] = []
  for (let i = 0; i < n; i++) {
    const r = Math.sqrt((i + 0.5) / n)
    const a = i * 2.39996323
    out.push([Math.cos(a) * r, Math.sin(a) * r, r])
  }
  return out
}

/**
 * Slight depth of field, a gather over a golden-angle disc: the circle of confusion grows with the distance from the
 * focus plane (full at `range`, world units) up to `bokeh` output px; a tap counts when its own blur reaches this
 * pixel, so sharp content does not smear over a blurred background. Then AO and the rest apply to the result.
 */
function depthOfField(input: PostInput, color: N, u: StyleUniforms, state: FeltPostState, taps: number): N {
  const f = input.frame
  const viewZAt = (uv: N): N => {
    const d = input.depth.sample(uv).r
    return select(f.ortho.greaterThan(0.5), orthographicDepthToViewZ(d, f.near, f.far), perspectiveDepthToViewZ(d, f.near, f.far))
  }
  const maxPx = u.float('post:dof.bokeh').mul(f.pixelScale).mul(3)
  const coc = (uv: N): N => smoothstep(0, max(state.range, 1e-3), abs(viewZAt(uv).negate().sub(state.focus)))
  const texel = vec2(1).div(screenSize)
  const sample = (uv: N): N => (input.color.isTextureNode ? input.color.sample(uv) : input.scenePass.getTextureNode().sample(uv))
  const centreCoc = coc(screenUV).mul(maxPx)
  let sum: N = sample(screenUV).mul(1)
  let wsum: N = float(1)
  for (const [x, y, r] of discTaps(taps)) {
    const uv = screenUV.add(vec2(x, y).mul(centreCoc).mul(texel))
    const tapCoc = coc(uv).mul(maxPx)
    const w = clamp(tapCoc.sub(centreCoc.mul(r)).add(1), 0, 1)
    sum = sum.add(sample(uv).mul(w))
    wsum = wsum.add(w)
  }
  // Blur the colour only: gathering alpha too spreads the clear background into the content of transparent renders.
  return vec4(sum.div(wsum).rgb, sample(screenUV).a)
}

export function buildFeltPost(input: PostInput, u: StyleUniforms, flags: FeltPostFlags, state: FeltPostState, quality: StyleQuality): N {
  let c: N = input.color
  if (flags.dof) c = depthOfField(input, c, u, state, quality === 'high' ? 24 : 12)
  if (flags.ao) {
    const camera = input.scenePass.camera
    const aoPass = ao(input.depth, null as unknown as N, camera) as N
    aoPass.resolutionScale = quality === 'high' ? 1 : 0.5
    aoPass.radius = state.aoRadius
    aoPass.samples.value = quality === 'high' ? 16 : 8
    const a = max(aoPass.getTextureNode().r, 0.35) // fibre gaps must not punch black holes
    c = vec4(c.rgb.mul(mix(float(1), a, u.float('post:ao.intensity'))), c.a)
  }
  if (flags.bloom) {
    c = vec4(c.rgb.add(bloom(c, u.float('post:bloom.strength'), u.float('post:bloom.radius'), u.float('post:bloom.threshold')).rgb), c.a)
  }
  const exposed = c.rgb.mul(u.float('post:tone.exposure'))
  const graded = mix(vec3(luminance(exposed)), exposed, u.float('post:tone.saturation')).max(0)
  const opaque = float(1).sub(input.frame.transparent)
  const d = length(screenUV.sub(0.5)).mul(1.414)
  const vig = smoothstep(float(1).sub(u.float('post:vignette.softness')), 1.15, d).mul(u.float('post:vignette.amount')).mul(opaque)
  const px = floor(screenCoordinate.xy.div(input.frame.pixelScale.mul(u.float('post:grain.size'))))
  const seed = floor(input.frame.time.mul(24))
  const grain = grainNoise(px, seed).mul(u.float('post:grain.amount')).mul(opaque)
  const lum = luminance(graded).add(0.05)
  return vec4(graded.mul(float(1).sub(vig)).add(grain.mul(lum.sqrt())), c.a)
}
