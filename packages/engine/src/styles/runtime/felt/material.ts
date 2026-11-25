// Felt wool materials: a custom lighting model (wrap diffuse, a fuzz rim that catches every light, no specular) on a
// Lambert node material, the wool surface of every mesh (source colour × mottled patches × matted fibre streaks) and
// the fibre shells (instanced along the normals, one draw per mesh, discarded outside the fibres).
import { type Object3D, Vector2 } from 'three'
import {
  abs,
  BRDF_Lambert,
  cameraPosition,
  clamp,
  cos,
  cross,
  diffuseColor,
  dot,
  float,
  floor,
  fract,
  instanceIndex,
  length,
  max,
  mix,
  modelNormalMatrix,
  modelViewMatrix,
  modelWorldMatrix,
  mx_noise_float,
  normalGeometry,
  normalLocal,
  normalView,
  positionGeometry,
  positionLocal,
  positionViewDirection,
  pow,
  sin,
  smoothstep,
  uniform,
  varying,
  vec3,
  vec4,
} from 'three/tsl'
import { LightingModel, MeshLambertNodeMaterial } from 'three/webgpu'
import { hash13 } from '../shared/noise.js'
import { sourceAlphaNode, sourceColorNode } from '../shared/material.js'
import type { StyleUniforms } from '../shared/uniforms.js'
import type { AnyNode, StyleSource } from '../types.js'

type N = AnyNode

const RECIPROCAL_PI = 1 / Math.PI

/** Per-object felt scale, read when each object is drawn: x = local units → object radii, y = fibre length (local). */
export interface FeltObjectScale {
  /** Multiply a local (geometry) position by this to get object radii. */
  toRadius: number
  /** Fibre length in local units (already capped by the part size). */
  length: number
}

/** The per-object scales of the felt meshes (shared by every material of one runtime; never touches userData). */
export class FeltObjectScales {
  private readonly map = new WeakMap<Object3D, FeltObjectScale>()
  /** vec2(toRadius, length) of the object being drawn. */
  readonly node: N

  constructor() {
    const map = this.map
    this.node = (uniform(new Vector2(1, 0)) as N).onObjectUpdate(({ object }: { object: Object3D }, self: { value: Vector2 }) => {
      const s = map.get(object)
      return self.value.set(s?.toRadius ?? 1, s?.length ?? 0)
    })
  }

  set(object: Object3D, s: FeltObjectScale): void {
    this.map.set(object, s)
  }

  get(object: Object3D): FeltObjectScale | undefined {
    return this.map.get(object)
  }
}

/** The uniforms every felt material reads. */
export interface FeltUniforms {
  u: StyleUniforms
  /** Shells drawn per mesh (quality or override). */
  shellCount: N
  /** Shell stack extent in fibre lengths (flyaway length when flyaways are on, else 1). */
  extent: N
  /** Stage time (seconds). */
  time: N
  scales: FeltObjectScales
}

/** Wrap diffuse + fuzz rim, no specular. The fuzz rim takes every light (the back rim lights the halo). */
export class FeltLightingModel extends LightingModel {
  constructor(private readonly f: FeltUniforms) {
    super()
  }

  private fuzz(): N {
    const u = this.f.u
    const ndv = clamp(dot(normalView, positionViewDirection), 0, 1)
    const exponent = mix(float(7), float(1.2), u.float('material.rimWidth'))
    return pow(float(1).sub(ndv), exponent).mul(u.float('material.rim'))
  }

  private fuzzColor(): N {
    return mix(diffuseColor.rgb, this.f.u.color('material.sheen'), 0.55)
  }

  direct({ lightDirection, lightColor, reflectedLight }: { lightDirection: N; lightColor: N; reflectedLight: N }): void {
    const wrap = this.f.u.float('material.wrap')
    const ndl = dot(normalView, lightDirection)
    const wrapped = clamp(ndl.add(wrap).div(wrap.add(1)), 0, 1)
    reflectedLight.directDiffuse.addAssign(lightColor.mul(wrapped).mul(BRDF_Lambert({ diffuseColor: diffuseColor.rgb })))
    const facing = clamp(ndl.mul(0.5).add(0.6), 0, 1)
    reflectedLight.directDiffuse.addAssign(lightColor.mul(this.fuzz()).mul(facing).mul(this.fuzzColor()).mul(RECIPROCAL_PI))
  }

  indirect(builder: N): void {
    const { ambientOcclusion, irradiance, reflectedLight } = builder.context
    reflectedLight.indirectDiffuse.addAssign(irradiance.mul(BRDF_Lambert({ diffuseColor })))
    reflectedLight.indirectDiffuse.addAssign(irradiance.mul(this.fuzz()).mul(this.fuzzColor()).mul(0.5 * RECIPROCAL_PI))
    reflectedLight.indirectDiffuse.mulAssign(ambientOcclusion)
  }
}

/** Lambert node material lit by the felt lighting model. */
export class FeltMaterial extends MeshLambertNodeMaterial {
  constructor(private readonly felt: FeltUniforms) {
    super()
  }

  override setupLightingModel(): N {
    return new FeltLightingModel(this.felt)
  }
}

/** Rest-pose position in object radii (stable under skinning and morphs). */
const restRadii = (f: FeltUniforms): N => positionGeometry.mul(f.scales.node.x)

/** Mottled colour patches: a multiplier around 1 (light/dark) with a slight warm/cool shift. */
function patches(f: FeltUniforms, q: N): N {
  const v = f.u.float('material.variation')
  const a = mx_noise_float(q.mul(3.1))
  const b = mx_noise_float(q.mul(7.3).add(11.7))
  const lum = float(1).add(a.mul(0.7).add(b.mul(0.3)).mul(v))
  const warm = mx_noise_float(q.mul(2.2).add(5.3)).mul(v).mul(0.35)
  return vec3(lum.add(warm), lum, lum.sub(warm))
}

/** Matted fibre streaks: thin ridges of stretched noise in three orientations; a multiplier around 1. */
function streaks(f: FeltUniforms, q: N): N {
  const s = f.u.float('material.streaks')
  const d = f.u.float('material.density').mul(0.35)
  const ridge = (axisA: [number, number, number], axisB: [number, number, number], axisC: [number, number, number], seed: number): N => {
    const p = vec3(dot(q, vec3(...axisA)).mul(d), dot(q, vec3(...axisB)).mul(d.mul(0.12)), dot(q, vec3(...axisC)).mul(d.mul(0.12)))
    return float(1).sub(smoothstep(0, 0.12, abs(mx_noise_float(p.add(seed)))))
  }
  const r1 = ridge([0.8, 0.36, 0.48], [-0.48, 0.85, 0.2], [-0.36, -0.38, 0.85], 0)
  const r2 = ridge([-0.2, 0.9, -0.38], [0.92, 0.1, -0.37], [0.3, 0.42, 0.85], 3.7)
  const r3 = ridge([0.45, -0.3, 0.84], [0.6, 0.8, -0.05], [-0.66, 0.52, 0.54], 9.1)
  const lines = r1.add(r2).add(r3).div(3)
  const fine = mx_noise_float(q.mul(d.mul(0.8)))
  return float(1).add(lines.mul(0.22).sub(0.07).add(fine.mul(0.05)).mul(s))
}

/** Wool surface of one source: its colour (map, vertex colours) under patches and streaks, lit by felt lighting. */
/**
 * Swirling fibre direction field on the surface (rest space): a low-frequency noise vector projected onto the
 * tangent plane of `n`. Returns the unit tangent `t` (fibre direction) and the bitangent `b` across the fibres.
 */
export function flowFrame(f: FeltUniforms, q: N, n: N): { t: N; b: N } {
  const w = q.mul(f.u.float('material.swirl'))
  const dir = vec3(mx_noise_float(w.add(vec3(1.7, 9.2, 3.1))), mx_noise_float(w.add(vec3(8.3, 2.8, 5.6))), mx_noise_float(w.add(vec3(4.4, 6.1, 9.9))))
  // Fallback axis keeps the frame defined where the noise vector is parallel to the normal.
  const raw = dir.add(vec3(0.05, 0.11, 0.07))
  const t = raw.sub(n.mul(dot(raw, n))).normalize()
  return { t, b: cross(n, t) }
}

/**
 * Matted strands of the wool surface: short fibre strokes scattered on a jittered 3D cell grid (the 8 cells around
 * the point), each lying in the tangent plane along a mix of a random direction and the swirling flow, with its own
 * tone; the nearest covering stroke wins. Returns an albedo multiplier around 1 and a normal bend (rest space) that
 * rounds each stroke like a fibre.
 */
function strands(f: FeltUniforms, q: N, n: N): { albedo: N; bend: N } {
  const u = f.u
  const contrast = u.float('material.strandContrast')
  const S = u.float('material.density').mul(u.float('material.strandScale')).mul(0.4)
  const p = q.mul(S)
  const { t } = flowFrame(f, q, n)
  const flow = u.float('material.flow')
  const base = floor(p.sub(0.5))
  // Pure node chain (no toVar/assign outside an Fn stack): the nearest covering stroke wins.
  let cover: N = float(0)
  let tone: N = float(0)
  let bend: N = vec3(0)
  for (let i = 0; i < 8; i++) {
    const cell = base.add(vec3(i & 1, (i >> 1) & 1, (i >> 2) & 1))
    const h1 = hash13(cell)
    const h2 = hash13(cell.add(19.19))
    const h3 = hash13(cell.add(47.47))
    const h4 = hash13(cell.add(83.83))
    const c = cell.add(vec3(h1, h2, h3).mul(0.8).add(0.1))
    const rnd = vec3(h2, h3, h4).sub(0.5)
    const dirRaw = mix(rnd.normalize(), t, flow)
    const dir = dirRaw.sub(n.mul(dot(dirRaw, n))).normalize()
    const d = p.sub(c)
    const along = clamp(dot(d, dir), -1.1, 1.1)
    const off = d.sub(dir.mul(along))
    const perpV = off.sub(n.mul(dot(off, n)))
    const perp = length(perpV)
    const w = mix(float(0.1), float(0.2), h4)
    const k = float(1).sub(smoothstep(w.mul(0.5), w, perp)).mul(float(1).sub(smoothstep(0.8, 1.1, abs(dot(d, dir)))))
    const take = k.greaterThan(cover)
    tone = take.select(h1.mul(2).sub(1), tone)
    bend = take.select(perpV.div(max(w, 1e-3)).mul(k), bend)
    cover = max(cover, k)
  }
  const clumps = mx_noise_float(q.mul(u.float('material.density').mul(0.04)).add(2.9))
  const albedo = float(1).add(contrast.mul(tone.mul(0.22).mul(cover).add(cover.sub(0.5).mul(0.26)).add(clumps.mul(0.14))))
  return { albedo: max(albedo, 0.3), bend: bend.mul(contrast).mul(0.6) }
}

export function buildFeltSurface(src: StyleSource, f: FeltUniforms): FeltMaterial {
  const m = new FeltMaterial(f)
  const q = restRadii(f)
  const n = normalGeometry.normalize()
  const st = strands(f, q, n)
  m.colorNode = (vec3(sourceColorNode(src)) as N).mul(patches(f, q)).mul(streaks(f, q)).mul(st.albedo)
  // Round each stroke like a fibre (rest-space bend taken to view space; skinning only tilts it).
  // modelViewMatrix × (bend, 0) keeps a zero bend at zero (transformNormalToView would normalize it into NaN).
  m.normalNode = normalView.add(modelViewMatrix.mul(vec4(st.bend, 0)).xyz).normalize()
  if (src.map || src.transparent) m.opacityNode = sourceAlphaNode(src)
  m.userData.zeePreset = 'felt'
  return m
}

/**
 * Fibre shells of one source, drawn with `count` = shell count (instance i is shell i). Vertex: each instance pushes
 * the skinned/morphed surface out along its normal to height h (denser near the root), longer at the silhouette.
 * Fragment: the rest position picks a fibre cell (3D grid in object radii, projected on the tangent plane); the
 * fibre leans (jitter, clump direction, flyaway sway), tapers to its tip and is discarded outside its radius.
 */
export function buildFeltShell(src: StyleSource, f: FeltUniforms): FeltMaterial {
  const u = f.u
  const m = new FeltMaterial(f)
  const scale = f.scales.node
  // Vertex: height of this shell and its extrusion.
  const hLin = float(instanceIndex).add(1).div(max(f.shellCount, 1))
  const h = pow(hLin, 1.5)
  const worldNormal = modelNormalMatrix.mul(normalLocal).normalize()
  const worldPos = modelWorldMatrix.mul(vec4(positionLocal, 1)).xyz
  const ndv = abs(dot(worldNormal, cameraPosition.sub(worldPos).normalize()))
  const boost = float(1).add(u.float('material.silhouette').mul(pow(float(1).sub(ndv), 2)))
  m.positionNode = positionLocal.add(normalLocal.normalize().mul(h.mul(scale.y).mul(f.extent).mul(boost)))
  const hV = varying(h, 'vFeltH')
  // Clump field and patches are smooth: per vertex.
  const qV = positionGeometry.mul(scale.x)
  const clump = varying(mx_noise_float(qV.mul(u.float('material.density').mul(0.06))).mul(0.5).add(0.5), 'vFeltClump')
  const clumpDir = varying(
    vec3(mx_noise_float(qV.mul(3.7).add(1.3)), mx_noise_float(qV.mul(3.7).add(7.9)), mx_noise_float(qV.mul(3.7).add(13.1))),
    'vFeltClumpDir',
  )
  const tint = varying(patches(f, qV), 'vFeltTint')
  const nV = normalGeometry.normalize()
  const frameV = flowFrame(f, qV, nV)
  const flowT: N = varying(frameV.t, 'vFeltFlowT')
  // Fragment: the fibre cell.
  const density = u.float('material.density')
  const q = positionGeometry.mul(scale.x).mul(density)
  const nrm = normalGeometry.normalize()
  const cell = floor(q)
  const fr = fract(q)
  const r1 = hash13(cell)
  const r2 = hash13(cell.add(17.31))
  const r3 = hash13(cell.add(41.77))
  const r4 = hash13(cell.add(73.13))
  const rFly = hash13(cell.add(5.19))
  const isFly = rFly.lessThan(u.float('material.flyaway')).select(float(1), float(0))
  const hf = hV.mul(f.extent) // height in fibre lengths (1 = an ordinary fibre's tip)
  const clumping = u.float('material.clumping')
  const len = mix(float(0.25), float(1), r4.mul(r4).mul(r4)).mul(mix(float(1), clump.mul(1.3).add(0.2), clumping))
  const strandLen = mix(len, u.float('material.flyawayLength').mul(mix(float(0.55), float(1), r4)), isFly)
  // Lean: random per fibre, shared per clump, flyaways sway with the stage time.
  const rand = vec3(r1, r2, r3).sub(0.5).mul(2)
  const sway = vec3(sin(f.time.mul(0.9).add(r1.mul(6.283))), cos(f.time.mul(0.7).add(r2.mul(6.283))), sin(f.time.mul(0.5).add(r3.mul(6.283))))
    .mul(u.float('material.sway')).mul(isFly).mul(0.6)
  // Fibres lie along the swirling flow; flyaways (and, less, every fibre) curl: the lean turns with the height.
  const flowB = cross(nrm, flowT)
  const phase = r1.mul(6.283)
  const curlAmp = u.float('material.curl').mul(mix(float(0.2), float(0.9), isFly))
  const curl = flowT.mul(cos(hf.mul(2.2).add(phase))).add(flowB.mul(sin(hf.mul(2.2).add(phase)))).mul(curlAmp)
  const lean = rand
    .mul(u.float('material.jitter'))
    .add(clumpDir.mul(clumping).mul(1.4))
    .add(flowT.mul(u.float('material.flow')).mul(1.1))
    .add(curl)
    .add(sway)
  const centre = clamp(vec3(0.5).add(vec3(r2, r3, r1).sub(0.5).mul(0.5)).add(lean.mul(hf.min(2.5)).mul(0.22)), 0.04, 0.96)
  const d = fr.sub(centre)
  const dt = d.sub(nrm.mul(dot(d, nrm)))
  const dist = length(dt)
  const taper = clamp(float(1).sub(hf.div(max(strandLen, 1e-3))), 0, 1)
  const radius = u.float('material.thickness').mul(0.5).mul(mix(float(1), float(0.65), isFly)).mul(pow(taper, 0.6))
  const inside = float(1).sub(smoothstep(radius.mul(0.8), radius, dist)).mul(hf.lessThan(strandLen).select(float(1), float(0)))
  const root = mix(float(1).sub(u.float('material.rootShade')), float(1), clamp(hf, 0, 1))
  const strandTone = mix(float(1).sub(u.float('material.strandContrast').mul(0.3)), float(1).add(u.float('material.strandContrast').mul(0.18)), r4)
  m.colorNode = (vec3(sourceColorNode(src)) as N).mul(tint).mul(root).mul(strandTone)
  m.opacityNode = inside.mul(sourceAlphaNode(src))
  m.alphaTest = 0.5
  m.alphaToCoverage = true
  m.side = src.side
  m.name = src.material.name
  m.userData.zeePreset = 'felt-shell'
  return m
}
