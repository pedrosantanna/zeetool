// Soft lit shading shared by the `subsurface`, `vinyl` and `clay` styles (TSL only, both backends): a physical material
// whose lighting model adds, per direct light, a tinted wrap term past the terminator and a back-light transmission
// term (Barré-Brisebois & Bouchard, "Approximating Translucency", GDC 2011; the same formula three's
// MeshSSSNodeMaterial uses) attenuated by a procedural thickness estimate. Plus derivative bump mapping, tone mapping
// on the material output (the background stays its exact colour) and parameter tracking for the tests.
import { Color } from 'three'
import {
  BRDF_Lambert,
  acesFilmicToneMapping,
  agxToneMapping,
  clamp,
  cross,
  dFdx,
  dFdy,
  diffuseContribution,
  dot,
  exp,
  float,
  fwidth,
  length,
  luminance,
  max,
  mix,
  neutralToneMapping,
  normalView,
  normalViewGeometry,
  normalize,
  output,
  positionView,
  positionViewDirection,
  select,
  sign,
  abs,
  vec3,
  vec4,
} from 'three/tsl'
import { MeshPhysicalNodeMaterial, PhysicalLightingModel } from 'three/webgpu'
import type { StyleParamDef, StyleParamValues } from '../../params.js'
import { StyleUniforms } from '../shared/uniforms.js'
import type { AnyNode } from '../types.js'

type N = AnyNode

/** Extra per-light terms of the soft lighting model (every field a node; `scatter` null turns transmission off). */
export interface SoftTerms {
  /** 0..1 wrap: how far diffuse light reaches past the terminator. */
  wrap: N
  /** Colour that multiplies the wrapped band (a red shift reads as light scattered under the skin). */
  wrapTint: N
  /** Transmission colour, or null (no transmission). */
  scatter: N | null
  distortion?: N
  power?: N
  scale?: N
  ambient?: N
  /** 0..1 transmittance (exp(−density × thickness)). */
  transmittance?: N
}

class SoftLightingModel extends PhysicalLightingModel {
  constructor(
    private readonly terms: SoftTerms,
    ...flags: boolean[]
  ) {
    super(...(flags as [boolean, boolean, boolean, boolean, boolean, boolean, boolean, boolean]))
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  override direct(data: any, builder: any): void {
    const { lightDirection, lightColor, reflectedLight } = data
    const t = this.terms
    const ndl = dot(normalView, lightDirection)
    const wrapped = clamp(ndl.add(t.wrap).div(float(1).add(t.wrap)), 0, 1)
    const extra: N = max(wrapped.sub(clamp(ndl, 0, 1)), 0)
    const lambert: N = (BRDF_Lambert as N)({ diffuseColor: diffuseContribution })
    reflectedLight.directDiffuse.addAssign(extra.mul(lightColor).mul(lambert).mul(t.wrapTint))
    if (t.scatter) {
      const h = normalize(lightDirection.add(normalView.mul(t.distortion ?? 0.2)))
      const s = clamp(dot(positionViewDirection, h.negate()), 0, 1).pow(t.power ?? 2).mul(t.scale ?? 1)
      reflectedLight.directDiffuse.addAssign(s.add(t.ambient ?? 0).mul(t.transmittance ?? 1).mul(t.scatter).mul(lightColor))
    }
    super.direct(data, builder)
  }
}

/** Physical node material lit by `SoftLightingModel`. */
export class SoftShadingMaterial extends MeshPhysicalNodeMaterial {
  static override get type(): string {
    return 'SoftShadingMaterial'
  }

  constructor(readonly terms: SoftTerms) {
    super()
  }

  /** The style's rig owns the lighting: the scene's IBL environment (kept by the Stage) does not light these. */
  override setupEnvironment(): null {
    return null
  }

  override setupLightingModel(): PhysicalLightingModel {
    const self = this as unknown as Record<string, boolean>
    return new SoftLightingModel(
      this.terms,
      self.useClearcoat!,
      self.useSheen!,
      self.useIridescence!,
      self.useAnisotropy!,
      self.useTransmission!,
      self.useDispersion!,
      self.useRetroreflection ?? false,
      self.useDiffuseRoughness ?? false,
    )
  }
}

/**
 * Thickness estimate without a baked map: the local radius of curvature r (|dP| / |dN| in screen derivatives of the
 * geometry normal, clamped to [0.02, maxRadius]) and the view chord of a sphere of that radius, 2r(N·V). Thin, curved
 * parts (fingers, tubes, ears, silhouettes) come out thin. `curvature` (0..1) weights that radius against `maxRadius`. Returns exp(−density × thickness).
 */
export function curvatureTransmittance(density: N, maxRadius: N, curvature: N = float(1)): N {
  const n = normalViewGeometry
  const k = length(fwidth(n)).div(max(length(fwidth(positionView)), 1e-5))
  // `curvature` blends the per-pixel radius (sharp but blocky: screen derivatives are per 2×2 quad and per triangle)
  // with the fixed max radius (smooth, view-angle only).
  const r = mix(maxRadius, clamp(float(1).div(max(k, 1e-3)), 0.02, max(maxRadius, 0.021)), curvature)
  const chord = r.mul(2).mul(clamp(dot(n, positionViewDirection), 0.08, 1))
  return exp(density.negate().mul(chord))
}

/**
 * View-space normal bumped by a height node (Mikkelsen, "Bump Mapping Unparametrized Surfaces on the GPU", 2010),
 * from screen derivatives: works on any mesh, skinned or not, with no UVs or tangents.
 */
export function bumpNormal(height: N, strength: N): N {
  const p = positionView
  const nv = normalView
  const sx = dFdx(p)
  const sy = dFdy(p)
  const r1 = cross(sy, nv)
  const r2 = cross(nv, sx)
  const det = dot(sx, r1)
  const h = height.mul(strength)
  const grad = sign(det).mul(dFdx(h).mul(r1).add(dFdy(h).mul(r2)))
  return normalize(abs(det).mul(nv).sub(grad))
}

/** Bright, saturated version of a colour (its hue at full value): the scatter colour a base colour implies. */
export function hueOf(c: N): N {
  return vec3(c).div(max(max(c.x, max(c.y, c.z)), 1e-3))
}

/** Saturation around the luminance (1 = unchanged). */
export function saturate3(c: N, amount: N): N {
  return max(mix(vec3(luminance(c)), c, amount), 0)
}

export const TONE_OPTIONS = [
  { value: 'none', label: 'None' },
  { value: 'neutral', label: 'Neutral' },
  { value: 'aces', label: 'ACES filmic' },
  { value: 'agx', label: 'AgX' },
] as const

/**
 * Material output tone mapped by the select index `mode` (0 none, 1 neutral, 2 ACES, 3 AgX) at `exposure` stops.
 * Done on the material instead of in post so the background keeps the exact colour of its parameters.
 */
export function toneMappedOutput(mode: N, exposure: N): N {
  const e = float(2).pow(exposure)
  const c = output.rgb
  const sel = select as N
  const mapped = sel(
    mode.lessThan(0.5),
    c.mul(e),
    sel(mode.lessThan(1.5), neutralToneMapping(c, e), sel(mode.lessThan(2.5), acesFilmicToneMapping(c, e), agxToneMapping(c, e))),
  )
  return vec4(mapped, output.a)
}

/** `StyleUniforms` that records which parameters reached a uniform (test seam: every parameter must be used). */
export class TrackedUniforms extends StyleUniforms {
  readonly used = new Set<string>()
  override float(id: string) {
    this.used.add(id)
    return super.float(id)
  }
  override color(id: string) {
    this.used.add(id)
    return super.color(id)
  }
  /** Marks ids read on the JS side (rig, background, ground, rebuild switches). */
  mark(...ids: string[]): void {
    for (const id of ids) this.used.add(id)
  }
}

export const trackedUniforms = (defs: readonly StyleParamDef[], values: StyleParamValues) => new TrackedUniforms(defs, values)

/** Linear [r, g, b] of a #rrggbb value. */
export function linearRgb(hex: string): [number, number, number] {
  const c = new Color(hex)
  return [c.r, c.g, c.b]
}
