// Coarse facets for `lowpoly` without touching geometry: the smooth normal (object space, skinned) is snapped to the
// centre of a cell of a cube-sphere partition of the directions. A smooth sphere then shades as a ~150-face ball
// whose terminator is a clean polygon instead of a staircase along tiny triangles.
import { clamp, float, floor, modelWorldMatrix, normalLocal, select, sign, vec3, vec4 } from 'three/tsl'
import type { AnyNode } from '../types.js'

type N = AnyNode

/**
 * Object-space normal `n` snapped to the centre of its cell on a subdivided cube projected onto the sphere: each
 * cube face is a k×k grid (k odd, about 90° / `step`), and grid lines of a cube face project to great circles, so
 * the cells are convex spherical quads and the terminator between lit and shaded cells runs along straight-looking
 * polyhedron edges (k = 5: 150 facets). The axes are cell centres, so axis-aligned flat faces keep their normal.
 */
export function snapNormal(n: N, step: N): N {
  const u = n.normalize()
  const a = u.abs()
  const k = floor(float(Math.PI / 2).div(step).sub(1).mul(0.5).add(0.5)).mul(2).add(1).max(1)
  const q = (x: N): N => clamp(floor(x.add(1).mul(0.5).mul(k)), 0, k.sub(1)).add(0.5).div(k).mul(2).sub(1)
  const xMajor = a.x.greaterThanEqual(a.y).and(a.x.greaterThanEqual(a.z))
  const yMajor = a.y.greaterThan(a.x).and(a.y.greaterThanEqual(a.z))
  // Face coordinates on the unit cube (gnomonic projection), quantized, back to a direction.
  const fx = vec3(sign(u.x), q(u.y.div(a.x)), q(u.z.div(a.x)))
  const fy = vec3(q(u.x.div(a.y)), sign(u.y), q(u.z.div(a.y)))
  const fz = vec3(q(u.x.div(a.z)), q(u.y.div(a.z)), sign(u.z))
  return select(xMajor, fx, select(yMajor, fy, fz)).normalize()
}

/** World-space coarse facet normal of the mesh being drawn (uniform scale assumed for the transform). */
export function coarseNormalWorld(step: N): N {
  return modelWorldMatrix.mul(vec4(snapNormal(normalLocal, step), 0)).xyz.normalize()
}
