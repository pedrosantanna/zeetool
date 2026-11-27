// Coarse facets for `lowpoly` without touching geometry: the smooth normal (object space, skinned) is snapped to one
// triangle of a low-poly ball, a subdivided cube projected onto the sphere whose cells are split into triangles along
// alternating diagonals; each triangle shades with its centroid direction. The centre cell of each cube face stays a
// quad, so axis-aligned flat faces keep their exact normal. The terminator then zigzags along triangle edges like on
// a modelled low-poly ball instead of the rectangular staircase that square cells give. Geometry that is already
// faceted (non-indexed, one normal per triangle, as `adapt: facet` makes it) keeps its own faces: `isFacetedGeometry`.
import type { BufferGeometry } from 'three'
import { clamp, float, floor, mod, modelWorldMatrix, normalLocal, select, sign, vec2, vec3, vec4 } from 'three/tsl'
import type { AnyNode } from '../types.js'

type N = AnyNode

/** Cells per cube-face side (odd) for a facet size in radians: about 90° / size. */
export function facetCellsPerSide(stepRad: number): number {
  return Math.max(1, Math.floor((Math.PI / 2 / stepRad - 1) * 0.5 + 0.5) * 2 + 1)
}

/** Number of distinct facets of the low-poly ball for `k` cells per side: a quad per face centre, two triangles per other cell. */
export const facetCount = (k: number): number => 6 * (k === 1 ? 1 : 2 * (k * k - 1) + 1)

type V3 = [number, number, number]
const norm = (v: V3): V3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1
  return [v[0] / l, v[1] / l, v[2] / l]
}

/**
 * CPU reference of `snapNormal` (tests and docs): the facet normal (triangle centroid direction) of the low-poly ball for direction `n` with `k`
 * cells per cube-face side (k odd).
 */
export function snapNormalCpu(n: V3, k: number): V3 {
  const u = norm(n)
  const a = u.map(Math.abs) as V3
  const axis = a[0] >= a[1] && a[0] >= a[2] ? 0 : a[1] > a[0] && a[1] >= a[2] ? 1 : 2
  const m = a[axis]
  const [ia, ib] = axis === 0 ? [1, 2] : axis === 1 ? [0, 2] : [0, 1]
  const sgn = Math.sign(u[axis]) || 1
  const dir = (s: number, t: number): V3 => {
    const v: V3 = [0, 0, 0]
    v[axis] = sgn
    v[ia] = s
    v[ib] = t
    return norm(v)
  }
  const s = u[ia] / m
  const t = u[ib] / m
  const gs = Math.min(k - 1, Math.max(0, Math.floor(((s + 1) / 2) * k)))
  const gt = Math.min(k - 1, Math.max(0, Math.floor(((t + 1) / 2) * k)))
  const c = (k - 1) / 2
  if (gs === c && gt === c) return dir(0, 0)
  const fs = ((s + 1) / 2) * k - gs
  const ft = ((t + 1) / 2) * k - gt
  const even = (gs + gt) % 2 === 0
  const first = even ? ft < fs : fs + ft < 1
  const [A, B, C]: [number, number][] = even ? (first ? [[0, 0], [1, 0], [1, 1]] : [[0, 0], [1, 1], [0, 1]]) : first ? [[0, 0], [1, 0], [0, 1]] : [[1, 0], [1, 1], [0, 1]]
  const corner = ([x, y]: [number, number]) => dir(((gs + x) / k) * 2 - 1, ((gt + y) / k) * 2 - 1)
  const pa = corner(A)
  const pb = corner(B)
  const pc = corner(C)
  return norm([pa[0] + pb[0] + pc[0], pa[1] + pb[1] + pc[1], pa[2] + pb[2] + pc[2]])
}

/** Object-space normal `n` snapped to the facet of the low-poly ball (see the file comment); `step` in radians. */
export function snapNormal(n: N, step: N): N {
  const u = n.normalize()
  const a = u.abs()
  const k = floor(float(Math.PI / 2).div(step).sub(1).mul(0.5).add(0.5)).mul(2).add(1).max(1)
  const xMajor = a.x.greaterThanEqual(a.y).and(a.x.greaterThanEqual(a.z))
  const yMajor = a.y.greaterThan(a.x).and(a.y.greaterThanEqual(a.z))
  const m = select(xMajor, a.x, select(yMajor, a.y, a.z))
  const sgn = select(xMajor, sign(u.x), select(yMajor, sign(u.y), sign(u.z)))
  // Face coordinates (gnomonic): x-major uses (y, z), y-major (x, z), z-major (x, y).
  const st = select(xMajor, vec2(u.y, u.z), select(yMajor, vec2(u.x, u.z), vec2(u.x, u.y))).div(m)
  const dir = (p: N): N => select(xMajor, vec3(sgn, p.x, p.y), select(yMajor, vec3(p.x, sgn, p.y), vec3(p.x, p.y, sgn))).normalize()
  const g = st.add(1).mul(0.5).mul(k)
  const cell = clamp(floor(g), 0, k.sub(1))
  const f = g.sub(cell)
  const c = k.sub(1).mul(0.5)
  const centre = cell.x.equal(c).and(cell.y.equal(c))
  const even = mod(cell.x.add(cell.y), 2).lessThan(0.5)
  const first = select(even, f.y.lessThan(f.x), f.x.add(f.y).lessThan(1))
  const A = select(even, vec2(0, 0), select(first, vec2(0, 0), vec2(1, 0)))
  const B = select(even, select(first, vec2(1, 0), vec2(1, 1)), select(first, vec2(1, 0), vec2(1, 1)))
  const C = select(even, select(first, vec2(1, 1), vec2(0, 1)), vec2(0, 1))
  const corner = (o: N): N => dir(cell.add(o).div(k).mul(2).sub(1))
  // The triangle's centroid direction: the two halves of a cell get clearly different normals (the plane through a
  // small spherical quad's two triangles is nearly the same, which would bring the square staircase back).
  const facet = corner(A).add(corner(B)).add(corner(C)).normalize()
  return select(centre, dir(vec2(0, 0)), facet)
}

/** World-space coarse facet normal of the mesh being drawn (uniform scale assumed for the transform). */
export function coarseNormalWorld(step: N): N {
  return modelWorldMatrix.mul(vec4(snapNormal(normalLocal, step), 0)).xyz.normalize()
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
