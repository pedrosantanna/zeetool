// Coarse facets for `lowpoly` without touching geometry: the smooth normal (object space, skinned) is snapped to one
// triangle of a low-poly ball, a geodesic sphere (an icosahedron whose faces are split into f x f triangles on the
// flat face and then pushed onto the sphere); each triangle shades with its own plane normal. There are no quad cells,
// so a terminator runs along triangle edges like on a modelled low-poly ball. Flat regions of the mesh (box faces,
// planks: the smooth normal does not change across the pixel) keep their exact normal instead of snapping, so
// axis-aligned faces stay axis-aligned. Geometry that is already faceted (non-indexed, one normal per triangle, as
// `adapt: facet` makes it) keeps its own faces: `isFacetedGeometry`.
import { type BufferGeometry, Vector3 } from 'three'
import { cross, dot, float, floor, length, max, modelWorldMatrix, normalLocal, normalWorld, select, uniformArray, vec3, vec4 } from 'three/tsl'
import type { AnyNode } from '../types.js'

type N = AnyNode
type V3 = [number, number, number]

/** Angular edge of the icosahedron, degrees (arctan 2). */
export const ICO_EDGE_DEG = 63.4349

/** Subdivision frequency (edges per icosahedron edge) for a facet size in radians: edge length about the facet size. */
export function facetFrequency(stepRad: number): number {
  return Math.max(1, Math.min(12, Math.round(ICO_EDGE_DEG / ((stepRad * 180) / Math.PI))))
}

/** Number of distinct facets of the low-poly ball at frequency `f`. */
export const facetCount = (f: number): number => 20 * f * f

const norm = (v: V3): V3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1
  return [v[0] / l, v[1] / l, v[2] / l]
}
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dotC = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const crossC = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

/** The 20 faces of the icosahedron: three unit corners each, outward counter-clockwise. */
export const ICOSAHEDRON: V3[][] = (() => {
  const t = (1 + Math.sqrt(5)) / 2
  const verts = ([[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]] as V3[]).map(norm)
  const edge = Math.hypot(...sub(verts[0]!, verts[1]!))
  const near = (i: number, j: number): boolean => Math.abs(Math.hypot(...sub(verts[i]!, verts[j]!)) - edge) < 1e-6
  const faces: V3[][] = []
  for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) for (let k = j + 1; k < 12; k++) {
    if (!near(i, j) || !near(j, k) || !near(i, k)) continue
    const c: V3[] = [verts[i]!, verts[j]!, verts[k]!]
    const n = crossC(sub(c[1]!, c[0]!), sub(c[2]!, c[0]!))
    faces.push(dotC(n, [c[0]![0] + c[1]![0] + c[2]![0], c[0]![1] + c[1]![1] + c[2]![1], c[0]![2] + c[1]![2] + c[2]![2]]) > 0 ? c : [c[0]!, c[2]!, c[1]!])
  }
  return faces
})()

const FACE_CENTRES: V3[] = ICOSAHEDRON.map((c) => norm([c[0]![0] + c[1]![0] + c[2]![0], c[0]![1] + c[1]![1] + c[2]![1], c[0]![2] + c[1]![2] + c[2]![2]]))

/** Plane normal (outward) of the triangle `a b c`. */
function planeNormal(a: V3, b: V3, c: V3): V3 {
  const n = norm(crossC(sub(b, a), sub(c, a)))
  const s = dotC(n, [a[0] + b[0] + c[0], a[1] + b[1] + c[1], a[2] + b[2] + c[2]])
  return s < 0 ? [-n[0], -n[1], -n[2]] : n
}

/**
 * CPU reference of `snapNormal` (tests and docs): the plane normal of the facet of the geodesic ball (frequency `f`)
 * that contains direction `n`.
 */
export function snapNormalCpu(n: V3, f: number): V3 {
  const d = norm(n)
  let face = 0
  let best = -2
  FACE_CENTRES.forEach((c, i) => {
    const s = dotC(d, c)
    if (s > best) {
      best = s
      face = i
    }
  })
  const [v0, v1, v2] = ICOSAHEDRON[face]!
  const c12 = crossC(v1!, v2!)
  const c20 = crossC(v2!, v0!)
  const c01 = crossC(v0!, v1!)
  const det = dotC(v0!, c12)
  const abc = [dotC(d, c12) / det, dotC(d, c20) / det, dotC(d, c01) / det].map((x) => Math.max(x, 0))
  const sum = abc[0]! + abc[1]! + abc[2]! || 1
  const p = abc.map((x) => (x / sum) * f * (1 - 1e-4))
  const fl = p.map(Math.floor)
  const fr = p.map((x, i) => x - fl[i]!)
  const up = fr[0]! + fr[1]! + fr[2]! < 1.5
  const offs: V3[] = up ? [[1, 0, 0], [0, 1, 0], [0, 0, 1]] : [[0, 1, 1], [1, 0, 1], [1, 1, 0]]
  const q = offs.map((o) => {
    const c = [fl[0]! + o[0], fl[1]! + o[1], fl[2]! + o[2]]
    return norm([0, 1, 2].map((k) => c[0]! * v0![k]! + c[1]! * v1![k]! + c[2]! * v2![k]!) as V3)
  })
  return planeNormal(q[0]!, q[1]!, q[2]!)
}

let corners: N | null = null
const faceCorners = (): N => (corners ??= uniformArray(ICOSAHEDRON.flatMap((f) => f.map((v) => new Vector3(...v))), 'vec3'))

/** Object-space normal `n` snapped to the facet of the geodesic ball at frequency `f` (a float node); see the file comment. */
export function snapNormal(n: N, f: N): N {
  const d = n.normalize()
  // Face: the icosahedron's triangle cones are the Voronoi cells of the face centres (adjacent faces' bisector plane contains their shared edge).
  let best: N = dot(d, vec3(...FACE_CENTRES[0]!))
  let idx: N = float(0)
  for (let i = 1; i < 20; i++) {
    const s = dot(d, vec3(...FACE_CENTRES[i]!))
    idx = select(s.greaterThan(best), float(i), idx)
    best = max(best, s)
  }
  const at = idx.mul(3).toInt()
  const v0: N = faceCorners().element(at)
  const v1: N = faceCorners().element(at.add(1))
  const v2: N = faceCorners().element(at.add(2))
  const c12 = cross(v1, v2)
  const c20 = cross(v2, v0)
  const c01 = cross(v0, v1)
  const det = dot(v0, c12)
  const abc = max(vec3(dot(d, c12), dot(d, c20), dot(d, c01)).div(det), 0)
  const p = abc.div(abc.x.add(abc.y).add(abc.z).max(1e-9)).mul(f).mul(1 - 1e-4)
  const fl = floor(p)
  const fr = p.sub(fl)
  const up = fr.x.add(fr.y).add(fr.z).lessThan(1.5)
  const dirOf = (o: N): N => v0.mul(fl.x.add(o.x)).add(v1.mul(fl.y.add(o.y))).add(v2.mul(fl.z.add(o.z))).normalize()
  const q0 = dirOf(select(up, vec3(1, 0, 0), vec3(0, 1, 1)))
  const q1 = dirOf(select(up, vec3(0, 1, 0), vec3(1, 0, 1)))
  const q2 = dirOf(select(up, vec3(0, 0, 1), vec3(1, 1, 0)))
  const plane = cross(q1.sub(q0), q2.sub(q0)).normalize()
  return plane.mul(select(dot(plane, q0.add(q1).add(q2)).lessThan(0), float(-1), float(1)))
}

/** Below this change of the smooth normal per pixel a region counts as flat and keeps its exact normal. */
const FLAT_EPS = 2e-4

/** World-space coarse facet normal of the mesh being drawn (uniform scale assumed for the transform). Flat regions keep their normal. */
export function coarseNormalWorld(f: N): N {
  const snapped = modelWorldMatrix.mul(vec4(snapNormal(normalLocal, f), 0)).xyz.normalize()
  const nw = normalWorld.normalize()
  const change = length(nw.dFdx()).add(length(nw.dFdy()))
  return select(change.lessThan(FLAT_EPS), nw, snapped)
}

/**
 * True when `g` is already low-poly geometry: non-indexed with the same normal on the three vertices of (nearly) every
 * triangle (`adapt: facet`, flat-shaded exports). Such meshes keep their own faces instead of the coarse snap. Up to
 * `samples` triangles are checked.
 */
export function isFacetedGeometry(g: BufferGeometry, samples = 64): boolean {
  if (g.index) return false
  const nor = g.getAttribute('normal')
  if (!nor || nor.count < 3) return false
  const tris = Math.floor(nor.count / 3)
  const stride = Math.max(1, Math.floor(tris / samples))
  let flat = 0
  let seen = 0
  for (let t = 0; t < tris; t += stride) {
    seen++
    const i = t * 3
    let same = true
    for (let v = 1; v < 3 && same; v++) {
      const d = nor.getX(i) * nor.getX(i + v) + nor.getY(i) * nor.getY(i + v) + nor.getZ(i) * nor.getZ(i + v)
      if (d < 0.9999) same = false
    }
    if (same) flat++
  }
  return flat >= seen * 0.95
}
