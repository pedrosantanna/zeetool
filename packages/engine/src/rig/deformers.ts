import { Box3, BufferGeometry, Vector3 } from 'three'
import type { DeformerSpec } from './types.js'

type Axis = 'x' | 'y' | 'z'

const DEG = Math.PI / 180

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v)

/**
 * Axis permutations: `v` is the deformation axis, `u` the bend direction
 * and `w` the remaining coordinate; (p, q) is a right-handed pair used for
 * rotation about the axis. Indices into [x, y, z].
 */
const PERM: Record<Axis, { u: number; v: number; w: number; p: number; q: number }> = {
  y: { u: 0, v: 1, w: 2, p: 2, q: 0 },
  x: { u: 1, v: 0, w: 2, p: 1, q: 2 },
  z: { u: 0, v: 2, w: 1, p: 0, q: 1 },
}

/**
 * Simple bend. For axis 'y' the bend happens in the XY plane around the Z
 * axis. A vertex with t = clamp((y - center) / extent, 0, 1) lies on a bend
 * circle of radius R = extent / angle whose pivot is at x = R. The spine
 * (x = 0) follows the circle arc by angle * t; a vertex offset x from the
 * spine sits at radius R - x. Above the bent range the vertex continues
 * along the arc tangent. So a 1 m segment bent 90 degrees is a quarter circle
 * of radius 2/pi. Axes x / z use the permutations in PERM.
 */
function bend(a: number[], axis: Axis, angle: number, center: number, extent: number): void {
  if (angle === 0 || extent === 0) return
  const { u, v } = PERM[axis]
  const R = extent / angle
  const h = a[v]! - center
  const t = clamp01(h / extent)
  const theta = angle * t
  const r = R - a[u]!
  const s = Math.sin(theta)
  const c = Math.cos(theta)
  let nu = R - r * c
  let nv = center + r * s
  const over = h - extent
  if (over > 0) {
    nu += over * s
    nv += over * c
  }
  a[u] = nu
  a[v] = nv
}

/** Twist: rotate about the axis by angle * clamp(coord / extent, 0, 1). */
function twist(a: number[], axis: Axis, angle: number, extent: number): void {
  if (extent === 0) return
  const { v, p, q } = PERM[axis]
  const th = angle * clamp01(a[v]! / extent)
  const c = Math.cos(th)
  const s = Math.sin(th)
  const pp = a[p]!
  const qq = a[q]!
  a[p] = pp * c - qq * s
  a[q] = pp * s + qq * c
}

/** Taper: scale the two perpendicular coordinates by 1 + amount * t. */
function taper(a: number[], axis: Axis, amount: number, extent: number): void {
  if (extent === 0) return
  const { u, v, w } = PERM[axis]
  const k = 1 + amount * clamp01(a[v]! / extent)
  a[u] = a[u]! * k
  a[w] = a[w]! * k
}

/** Trilinear FFD over the bounding box; offsets are x-fastest, then y, then z. */
function makeLattice(
  box: Box3,
  resolution: [number, number, number],
  offsets: [number, number, number][],
): (a: number[]) => void {
  const [nx, ny, nz] = resolution.map((n) => Math.max(2, Math.min(6, Math.round(n)))) as [number, number, number]
  const size = box.getSize(new Vector3())
  const off = (i: number, j: number, k: number, c: number): number =>
    offsets[i + nx * (j + ny * k)]?.[c] ?? 0
  const coord = (value: number, min: number, len: number, n: number): [number, number, number] => {
    const g = len > 0 ? clamp01((value - min) / len) * (n - 1) : 0
    const i0 = Math.min(Math.floor(g), n - 2)
    return [i0, i0 + 1, g - i0]
  }
  return (a) => {
    const [x0, x1, fx] = coord(a[0]!, box.min.x, size.x, nx)
    const [y0, y1, fy] = coord(a[1]!, box.min.y, size.y, ny)
    const [z0, z1, fz] = coord(a[2]!, box.min.z, size.z, nz)
    for (let c = 0; c < 3; c++) {
      const lerp = (p: number, q: number, f: number): number => p + (q - p) * f
      const x00 = lerp(off(x0, y0, z0, c), off(x1, y0, z0, c), fx)
      const x10 = lerp(off(x0, y1, z0, c), off(x1, y1, z0, c), fx)
      const x01 = lerp(off(x0, y0, z1, c), off(x1, y0, z1, c), fx)
      const x11 = lerp(off(x0, y1, z1, c), off(x1, y1, z1, c), fx)
      a[c] = a[c]! + lerp(lerp(x00, x10, fy), lerp(x01, x11, fy), fz)
    }
  }
}

/**
 * Applies deformers in array order to a clone of `geometry`; the input is
 * never mutated. Bend and twist angles are in degrees, as stored in `DeformerSpec`. Normals and bounding volumes are recomputed.
 */
export function applyDeformers(geometry: BufferGeometry, specs: DeformerSpec[]): BufferGeometry {
  const out = geometry.clone()
  const attr = out.getAttribute('position')
  const a = [0, 0, 0]
  for (const spec of specs) {
    let fn: (a: number[]) => void
    switch (spec.kind) {
      case 'bend':
        fn = (v) => bend(v, spec.axis, spec.angle * DEG, spec.center, spec.extent)
        break
      case 'twist':
        fn = (v) => twist(v, spec.axis, spec.angle * DEG, spec.extent)
        break
      case 'taper':
        fn = (v) => taper(v, spec.axis, spec.amount, spec.extent)
        break
      case 'lattice': {
        out.computeBoundingBox()
        fn = makeLattice(out.boundingBox as Box3, spec.resolution, spec.offsets)
        break
      }
    }
    for (let i = 0; i < attr.count; i++) {
      a[0] = attr.getX(i)
      a[1] = attr.getY(i)
      a[2] = attr.getZ(i)
      fn(a)
      attr.setXYZ(i, a[0]!, a[1]!, a[2]!)
    }
    attr.needsUpdate = true
  }
  out.computeVertexNormals()
  out.computeBoundingBox()
  out.computeBoundingSphere()
  return out
}
