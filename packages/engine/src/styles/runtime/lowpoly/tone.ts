// Private helpers of the flat-tone styles (`lowpoly`, `poster`): perceptual hue-shifted shade colours and a node
// material whose lighting model only reads the key light's shadow-map mask, so the style decides every tone itself
// (no Lambert gradient ever reaches the picture).
import { abs, clamp, diffuseColor, float, fract, Fn, max, min, mix, positionWorld, pow, sign, step, vec3, vec4 } from 'three/tsl'
import { LightingModel, NodeMaterial } from 'three/webgpu'
import type { AnyNode } from '../types.js'

type N = AnyNode

/** Linear → display-ish sRGB (gamma 2.2; tones are judged perceptually). */
export const toSrgb = (c: N): N => pow(max(vec3(c), vec3(0)), vec3(1 / 2.2))
export const toLinear = (c: N): N => pow(max(vec3(c), vec3(0)), vec3(2.2))

/** rgb (0..1) → hsv, hue in turns. */
export const rgb2hsv: (c: N) => N = Fn(([c]: [N]) => {
  const K = vec4(0, -1 / 3, 2 / 3, -1)
  const p = mix(vec4(c.b, c.g, K.w, K.z), vec4(c.g, c.b, K.x, K.y), step(c.b, c.g))
  const q = mix(vec4(p.x, p.y, p.w, c.r), vec4(c.r, p.y, p.z, p.x), step(p.x, c.r))
  const d = q.x.sub(min(q.w, q.y))
  const e = float(1e-6)
  return vec3(abs(q.z.add(q.w.sub(q.y).div(d.mul(6).add(e)))), d.div(q.x.add(e)), q.x)
}) as N

/** hsv (hue in turns) → rgb. */
export const hsv2rgb: (c: N) => N = Fn(([c]: [N]) => {
  const p = abs(fract(vec3(c.x).add(vec3(1, 2 / 3, 1 / 3))).mul(6).sub(3))
  return vec3(c.z).mul(mix(vec3(1), clamp(p.sub(1), 0, 1), c.y))
}) as N

/** Moves hue `h` (turns) toward `target` (turns) by at most `amount` (turns, may be negative = away). */
export const hueToward = (h: N, target: N, amount: N): N => {
  const diff = fract(float(target).sub(h).add(0.5)).sub(0.5)
  const a = float(amount)
  return fract(h.add(sign(diff).mul(min(abs(diff), abs(a))).mul(sign(a))))
}

export interface ShadeRule {
  /** degrees the hue moves toward `target` */
  hueShift: N
  /** target hue, degrees */
  target: N
  /** value multiplier */
  value: N
  /** saturation multiplier */
  saturation: N
}

/** Hue-shifted, darker tone of a linear colour (the rule runs on perceptual sRGB values). Returns linear. */
export function shiftedTone(base: N, rule: ShadeRule): N {
  const hsv = rgb2hsv(toSrgb(base))
  const h = hueToward(hsv.x, float(rule.target).div(360), float(rule.hueShift).div(360))
  const s = clamp(hsv.y.mul(rule.saturation), 0, 1)
  const v = clamp(hsv.z.mul(rule.value), 0, 1)
  return toLinear(hsv2rgb(vec3(h, s, v)))
}

/** World-space face normal from screen derivatives (faceted on any mesh, skinned too); toward the camera. */
export const flatNormalWorld = (): N => positionWorld.dFdx().cross(positionWorld.dFdy()).normalize()

/** What the tone callback receives: the key light's shadow mask (1 lit, 0 in shadow; 1 without a shadow map). */
export interface ToneInput {
  shadow: N
}

/** Returns the final colour (linear vec3) and optionally an alpha factor. */
export type ToneFn = (input: ToneInput) => { rgb: N; alpha?: N }

/** Lighting model that only records the shadow mask of the style's key light and lets `tone` write the colour. */
class ToneLightingModel extends LightingModel {
  private readonly shadowMask: N
  constructor(private readonly tone: ToneFn, private readonly keyId: string) {
    super()
    this.shadowMask = float(1).toVar('zeeToneShadow')
  }
  direct({ lightNode }: { lightNode: N }): void {
    if (lightNode?.light?.userData?.zeeStyleLight !== this.keyId) return
    if (lightNode.shadowNode) this.shadowMask.mulAssign(lightNode.shadowNode)
  }
  finish(builder: N): void {
    const out = this.tone({ shadow: this.shadowMask })
    builder.context.outgoingLight.rgb.assign(out.rgb)
    if (out.alpha !== undefined) (diffuseColor as N).a.mulAssign(out.alpha)
  }
}

/**
 * Node material for flat-tone styles. `colorNode` must be the tone without shadow (used when no light is in the
 * scene, e.g. the key switched off); with the key light present, `tone` runs with its shadow mask.
 */
export class ToneNodeMaterial extends NodeMaterial {
  static get type(): string {
    return 'ZeeToneNodeMaterial'
  }
  constructor(private readonly tone: ToneFn, private readonly keyId = 'key') {
    super()
    this.lights = true
  }
  setupLightingModel(): N {
    return new ToneLightingModel(this.tone, this.keyId)
  }
}

/** Shadow mask hardened to a crisp shape: step at 0.5, widened to a smoothstep by `soft` (0..1). */
export const hardMask = (shadow: N, soft: N): N => {
  const w = float(soft).mul(0.5).add(1e-4)
  return clamp(float(shadow).sub(float(0.5).sub(w)).div(w.mul(2)), 0, 1)
}
