// Construction-line layers of the sketch look: one ribbon mesh (see construction.ts) under each content mesh, a
// SkinnedMesh on the same skeleton for skinned meshes. The material widens each segment to a constant width in
// output px in clip space, extends it past its corners along its (skinned) direction, jitters its ends sideways,
// fades its tips and drops the segments the amount leaves out. It draws only in the colour pass: in the outline id
// pass (the only pass with an MRT) it discards, so the hairlines never become silhouettes of their own.
import { type BufferGeometry, DoubleSide, Mesh, type Object3D, SkinnedMesh } from 'three'
import {
  abs,
  attribute,
  cameraProjectionMatrix,
  clamp,
  float,
  length,
  max,
  min,
  modelViewMatrix,
  normalLocal,
  positionLocal,
  select,
  smoothstep,
  vec2,
  vec3,
  vec4,
} from 'three/tsl'
import { MeshBasicNodeMaterial, Node } from 'three/webgpu'
import { hash12 } from '../shared/noise.js'
import type { AnyNode, StyleContent, StyleFrameUniforms } from '../types.js'
import { buildConstructionGeometry } from './construction.js'

type N = AnyNode

export const SKETCH_LAYER_NAME = '__zee_style_extra'

/** `main` in passes without an MRT (the colour pass), `other` in the outline id pass. */
export class ColourPassOnlyNode extends Node {
  constructor(
    private readonly main: N,
    private readonly other: N,
    type: string,
  ) {
    super(type)
  }

  override setup(builder: N): N {
    return builder.renderer?.getMRT?.() ? this.other : this.main
  }
}

export interface ConstructionUniforms {
  ink: N
  amount: N
  overshoot: N
  width: N
  opacity: N
  guides: N
  centres: N
  guideLength: N
  guideOpacity: N
  jitter: N
  taper: N
  seed: N
}

/** The shared material of every construction layer. */
export function constructionMaterial(u: ConstructionUniforms, frame: StyleFrameUniforms): MeshBasicNodeMaterial {
  const m = new MeshBasicNodeMaterial()
  const line: N = attribute('zeeLine', 'vec4')
  const end: N = line.x
  const side: N = line.y
  const len: N = line.z
  const idx: N = line.w
  const isCentre: N = attribute('zeeKind', 'float').greaterThan(0.5)
  const pick = hash12(vec2(idx, u.seed))
  const isGuide = hash12(vec2(idx.add(0.37), u.seed.add(7.1))).lessThan(u.guides).and(isCentre.not())
  const vary = hash12(vec2(idx.add(0.71), u.seed.add(3.3))).mul(0.8).add(0.6)
  const ext = select(isGuide, u.guideLength, u.overshoot).mul(len).mul(vary)
  const res: N = frame.resolution
  const scale: N = frame.pixelScale
  const halfDev: N = u.width.mul(scale).mul(0.5).add(1) // half width + 1 device px of edge

  // Vertex: the end moved along the skinned direction, projected, then widened across the line in device px.
  const pLocal: N = positionLocal.add(normalLocal.mul(end.mul(ext)))
  const pv: N = modelViewMatrix.mul(vec4(pLocal, 1))
  const dv: N = modelViewMatrix.mul(vec4(normalLocal, 0)).xyz
  const eps: N = max(abs(pv.z).mul(0.01), 1e-4)
  const c0: N = cameraProjectionMatrix.mul(pv)
  const c1: N = cameraProjectionMatrix.mul(vec4(pv.xyz.add(dv.normalize().mul(eps)), 1))
  const s0: N = c0.xy.div(c0.w)
  const s1: N = c1.xy.div(c1.w)
  const sd: N = s1.sub(s0).mul(res)
  const dir: N = select(length(sd).greaterThan(1e-6), sd.normalize(), vec2(1, 0))
  const perp: N = vec2(dir.y.negate(), dir.x)
  const jit: N = hash12(vec2(idx.mul(2).add(end), u.seed.add(11.7))).sub(0.5).mul(2).mul(u.jitter).mul(scale)
  const offset: N = perp.mul(side.mul(halfDev).add(jit)).mul(2).div(res)
  // Depth: pulled a little toward the camera so the line wins against the faces it lies on.
  const cb: N = cameraProjectionMatrix.mul(vec4(pv.x, pv.y, pv.z.add(abs(pv.z).mul(0.004).add(0.002)), 1))
  m.vertexNode = vec4(s0.add(offset).mul(cb.w), cb.z, cb.w)

  // Fragment: coverage across the line, tip taper, and the share of segments the amount keeps.
  const distDev: N = abs(side).mul(halfDev)
  const widthDev: N = u.width.mul(scale)
  const cov: N = clamp(widthDev.mul(0.5).add(0.5).sub(distDev), 0, 1).mul(min(widthDev, 1))
  const along: N = abs(end)
  const tip: N = float(1).sub(smoothstep(float(1).sub(u.taper.max(1e-3)), float(1), along))
  const keep: N = pick.lessThan(select(isCentre, u.amount.mul(u.centres), u.amount)).and(u.amount.greaterThan(0.001))
  const alpha: N = cov.mul(tip).mul(u.opacity).mul(select(isGuide, u.guideOpacity, float(1))).mul(select(keep, float(1), float(0)))
  m.colorNode = vec3(u.ink)
  m.opacityNode = alpha
  // In the id pass the mask is false through a uniform (a constant false lets the compiler drop the fragment outputs,
  // which WebGL2 reports as an invalid draw).
  m.maskNode = new ColourPassOnlyNode(alpha.greaterThan(0.002), frame.time.lessThan(-1e9), 'bool')
  m.transparent = true
  m.depthWrite = false
  m.side = DoubleSide
  m.name = 'zee-sketch-construction'
  m.userData.zeePreset = 'sketch'
  return m
}

/** Builds, places and removes the construction layers under the content meshes. */
export class ConstructionLayers {
  private readonly geometries = new Map<BufferGeometry, BufferGeometry | null>()
  private layers: Mesh[] = []
  private crease = 50
  private minLength = 0.1

  constructor(private readonly material: MeshBasicNodeMaterial) {}

  /** Number of layers in place (test seam). */
  get count(): number {
    return this.layers.length
  }

  get objects(): readonly Mesh[] {
    return this.layers
  }

  /** True when the geometry settings changed (the caller rebuilds). */
  setGeometry(crease: number, minLength: number): boolean {
    if (crease === this.crease && minLength === this.minLength) return false
    this.crease = crease
    this.minLength = minLength
    return true
  }

  clear(): void {
    for (const l of this.layers) l.removeFromParent()
    this.layers = []
    for (const g of this.geometries.values()) g?.dispose()
    this.geometries.clear()
  }

  build(content: StyleContent | null): void {
    this.clear()
    if (!content) return
    const meshes: Mesh[] = []
    for (const root of content.roots) {
      root.traverse((n: Object3D) => {
        if (n instanceof Mesh && !n.name.startsWith('__zee') && n.userData.zeeHelper !== true && n.geometry?.getAttribute('position')) meshes.push(n)
      })
    }
    for (const mesh of meshes) {
      let geo = this.geometries.get(mesh.geometry)
      if (geo === undefined) {
        geo = buildConstructionGeometry(mesh.geometry, this.crease, this.minLength).geometry
        this.geometries.set(mesh.geometry, geo)
      }
      if (!geo) continue
      let layer: Mesh
      if (mesh instanceof SkinnedMesh && geo.getAttribute('skinIndex')) {
        const s = new SkinnedMesh(geo, this.material)
        s.bindMode = mesh.bindMode
        s.bind(mesh.skeleton, mesh.bindMatrix)
        layer = s
      } else layer = new Mesh(geo, this.material)
      layer.name = SKETCH_LAYER_NAME
      layer.userData.zeeHelper = true
      layer.userData.noShadow = true
      layer.castShadow = false
      layer.receiveShadow = false
      layer.renderOrder = 2
      layer.frustumCulled = false
      layer.raycast = () => {}
      mesh.add(layer)
      this.layers.push(layer)
    }
  }
}
