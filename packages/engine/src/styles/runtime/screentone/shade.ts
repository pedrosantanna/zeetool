// Private helpers of `screentone`: the stacked-shape shading of a surface and of the floor's shadow, as TSL nodes.
// `k` reads the style's parameter uniforms; `shadow` is the key light's shadow-map mask (1 lit, 0 shadowed).
import { cameraPosition, clamp, dot, float, fwidth, luminance, max, mix, normalWorld, positionWorld, pow, screenCoordinate, smoothstep, vec3 } from 'three/tsl'
import { Object3DNode } from 'three/webgpu'
import { rgb2hsv, toSrgb } from '../lowpoly/tone.js'
import type { AnyNode, StyleFrameUniforms } from '../types.js'
import { bandCoverage, crispInk, dotInk, stippleInk } from './screen.js'

type N = AnyNode

/** Object3DNode bound to the mesh being drawn (position / bounding radius of the object, in world space). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ObjectNodeBase = Object3DNode as unknown as new (scope: string) => any
class RenderedObjectNode extends ObjectNodeBase {
  static get type(): string {
    return 'ZeeScreentoneObjectNode'
  }
  update(frame: { object: unknown }): void {
    this.object3d = frame.object
    super.update(frame)
  }
}

export interface ShadeKit {
  f: (id: string) => N
  c: (id: string) => N
  frame: StyleFrameUniforms
  /** World-space unit vector toward the key light. */
  keyDir: N
  /** World-space unit vector toward the soft body light (a vec3 uniform). */
  bodyDir: N
}

/** Output-pixel coordinate of the fragment: the grid every pattern is drawn on. */
export const outputPx = (frame: StyleFrameUniforms): N => screenCoordinate.xy.div(frame.pixelScale)

/**
 * The shadow shape (0..1 ink) of a key-light coverage `cov` (0 lit, 1 shadowed): a crisp edge where the penumbra
 * dots are off, otherwise a dot screen across the transition, plus a coarse stipple on its light side.
 */
export function shadowShape(k: ShadeKit, cov: N): N {
  const p = outputPx(k.frame)
  const pitch = k.f('material.dotPitch')
  const angle = k.f('material.dotAngle').mul(Math.PI / 180)
  const dots = dotInk(bandCoverage(cov, k.f('material.penumbraBand')), p, pitch, angle)
  const shape = mix(crispInk(cov), dots, k.f('material.penumbraDots'))
  const stip = stippleInk(cov, p, k.f('material.stippleSize'), k.f('material.stipple').mul(k.f('material.penumbraDots')), k.f('material.stippleReach'))
  return clamp(shape.add(stip), 0, 1)
}

/** Key coverage of a surface: 1 where the key does not reach (back-facing or in a cast shadow), 0 where it does. */
export function keyCoverage(k: ShadeKit, n: N, shadow: N): N {
  const ndl = dot(n, k.keyDir)
  const w = k.f('shadow.terminatorWidth')
  const thr = k.f('shadow.threshold')
  const self = smoothstep(thr.sub(w), thr.add(w), ndl)
  // Near the terminator the surface decides; the shadow map (and its acne) only counts where the key clearly reaches.
  const cast = mix(float(1), shadow, smoothstep(0.02, 0.16, ndl))
  return float(1).sub(self.mul(cast)).mul(k.f('light:key.on'))
}

/** Multiplier of the body colour inside a shadow shape of `amount` (0..1): the deep shadow colour. */
export const shadowMultiplier = (k: ShadeKit, amount: N): N => mix(vec3(1, 1, 1), k.c('shadow.color'), k.f('shadow.depth').mul(amount))

/**
 * Colour of a surface (linear): muted albedo under a wrap-Lambert gradient, a lighter second shadow shape, the hard
 * key's lift and shadow shapes, a thresholded highlight with a dot falloff, and the cool rim away from the key.
 * `rough` is the authored roughness (0 glossy, 1 matte).
 */
export function shadeSurface(k: ShadeKit, base: N, rough: number, shadow: N): N {
  const f = k.f
  const n = normalWorld.normalize()
  const v = cameraPosition.sub(positionWorld).normalize()
  const p = outputPx(k.frame)

  // Muted albedo: desaturate toward the grey, less for saturated colours so small accents stay colourful.
  const sat = rgb2hsv(toSrgb(base)).y
  const mute = f('material.mute').mul(float(1).sub(f('material.accentKeep').mul(smoothstep(0.35, 0.75, sat))))
  const albedo = mix(base, vec3(luminance(base)), mute)

  // Smooth body gradient from the soft light.
  const wrap = f('material.wrap')
  const g = clamp(dot(n, k.bodyDir).add(wrap).div(wrap.add(1)), 0, 1)
  const ramp = mix(float(1), pow(g, f('material.contrast')), f('light:body.on'))
  const bodyTint = mix(k.c('material.bodyDark'), k.c('material.bodyLight'), ramp).mul(k.c('light:body.color')).mul(f('light:body.intensity'))
  // Broad falloff across the surface: darker on the side of the object away from the soft light (flat faces slide too).
  const t = dot(positionWorld.sub((new RenderedObjectNode(Object3DNode.POSITION) as N)), k.bodyDir).div(max((new RenderedObjectNode(Object3DNode.RADIUS) as N), float(1e-3)))
  const slide = float(1).sub(f('material.falloff').mul(clamp(float(0.5).sub(t.mul(0.5)), 0, 1)))
  const body = albedo.mul(bodyTint).mul(f('material.exposure')).mul(slide)

  // Second, lighter shadow shape where the soft light fades.
  const t2 = f('shadow.layer2Threshold')
  const aa2 = fwidth(ramp).mul(0.75).add(0.006)
  const m2 = float(1).sub(smoothstep(t2.sub(aa2), t2.add(aa2), ramp))
  const layer2 = mix(vec3(1, 1, 1), k.c('shadow.layer2Color'), f('shadow.layer2').mul(m2))

  // The hard key: crisp shapes with dots in the transition.
  const cov = keyCoverage(k, n, shadow)
  const shape = shadowShape(k, cov)
  const lift = mix(vec3(1, 1, 1), k.c('light:key.color').mul(f('light:key.intensity')), float(1).sub(shape).mul(f('light:key.on')))
  let col: N = body.mul(layer2).mul(lift).mul(shadowMultiplier(k, shape))

  // Highlight: a thresholded specular shape, dissolving into dots across its falloff band.
  const gloss = mix(float(1), float(1 - rough), f('material.sourceGloss'))
  const shin = f('material.shininess').mul(float(0.12).add(gloss.mul(gloss).mul(1.8)))
  const h = k.keyDir.add(v).normalize()
  const sp = pow(clamp(dot(n, h), 0, 1), shin)
  const thr = f('material.highlightThreshold')
  const band = f('material.highlightBand')
  const covH = clamp(sp.sub(thr.sub(band)).div(band), 0, 1)
  const aaH = fwidth(sp).mul(0.75).add(0.01)
  const crispH = smoothstep(thr.sub(aaH), thr.add(aaH), sp)
  const dotsH = dotInk(covH, p, f('material.dotPitch'), f('material.dotAngle').mul(Math.PI / 180))
  const hl = mix(crispH, dotsH, f('material.highlightDots')).mul(float(1).sub(shape)).mul(f('light:key.on')).mul(f('material.highlight')).mul(smoothstep(0.1, 0.4, gloss))
  const tint = albedo.div(max(max(albedo.x, albedo.y), max(albedo.z, float(0.05))))
  col = mix(col, mix(k.c('material.highlightColor'), tint, f('material.highlightTint')), hl)

  // Cool rim on the side away from the key.
  const away = float(1).sub(smoothstep(-0.3, 0.3, dot(n, k.keyDir)))
  const edge = pow(float(1).sub(clamp(dot(n, v), 0, 1)), f('material.rimPower'))
  return col.add(k.c('material.rimColor').mul(f('material.rim')).mul(edge).mul(away))
}
