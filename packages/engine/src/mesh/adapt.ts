// Mesh adaptation ops (`adapt` field of an object file): change a loaded mesh so it fits a style. Node-safe
// (`three` core, meshoptimizer loaded lazily). Works on indexed and non-indexed geometry, keeps UVs, vertex colours
// and skin attributes where the op allows, and warns (never throws) where an op cannot apply.
import { BufferAttribute, BufferGeometry, Box3, Color, type Material, type Mesh, type Object3D, SkinnedMesh, Vector3 } from 'three'
import { mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { namedPalette } from '../model/palette.js'
import type { AdaptOp } from '../schema/adapt.js'

export interface AdaptReport {
  warnings: string[]
  /** Triangles of every adapted mesh before and after all ops. */
  triangles: { before: number; after: number }
}

const triCount = (g: BufferGeometry): number => (g.index ? g.index.count : (g.getAttribute('position')?.count ?? 0)) / 3

function adaptable(root: Object3D): Mesh[] {
  const out: Mesh[] = []
  root.traverse((o) => {
    const m = o as Mesh
    if (m.isMesh && m.userData.ground !== true) out.push(m)
  })
  return out
}

function allMeshes(root: Object3D): Mesh[] {
  const out: Mesh[] = []
  root.traverse((o) => {
    if ((o as Mesh).isMesh) out.push(o as Mesh)
  })
  return out
}

/** Replaces each distinct geometry of `meshes` by `fn(geometry)` (shared geometries stay shared). */
function mapGeometries(meshes: Mesh[], fn: (g: BufferGeometry, mesh: Mesh) => BufferGeometry | null): void {
  const done = new Map<BufferGeometry, BufferGeometry>()
  for (const mesh of meshes) {
    const old = mesh.geometry
    let next = done.get(old)
    if (!next) {
      next = fn(old, mesh) ?? old
      next.boundingBox = null
      next.boundingSphere = null
      done.set(old, next)
    }
    if (next !== old) mesh.geometry = next
  }
  for (const [old, next] of done) if (old !== next) old.dispose()
}

const posKey = (a: BufferAttribute, i: number): string =>
  `${Math.round(a.getX(i) * 1e4)},${Math.round(a.getY(i) * 1e4)},${Math.round(a.getZ(i) * 1e4)}`

/** Sum of (area weighted) face normals at every distinct position, keyed by rounded position. */
function positionNormals(g: BufferGeometry): Map<string, Vector3> {
  const pos = g.getAttribute('position') as BufferAttribute
  const idx = g.index
  const map = new Map<string, Vector3>()
  const a = new Vector3()
  const b = new Vector3()
  const c = new Vector3()
  const n = new Vector3()
  const tris = triCount(g)
  for (let t = 0; t < tris; t++) {
    const i0 = idx ? idx.getX(t * 3) : t * 3
    const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1
    const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2
    a.fromBufferAttribute(pos, i0)
    b.fromBufferAttribute(pos, i1)
    c.fromBufferAttribute(pos, i2)
    n.crossVectors(b.sub(a), c.sub(a))
    for (const i of [i0, i1, i2]) {
      const k = posKey(pos, i)
      const s = map.get(k)
      if (s) s.add(n)
      else map.set(k, n.clone())
    }
  }
  return map
}

function facet(g: BufferGeometry): BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g
  out.computeVertexNormals()
  return out
}

function smooth(g: BufferGeometry, creaseDeg: number): BufferGeometry {
  const creased = toCreasedNormals(g, (creaseDeg * Math.PI) / 180)
  // Re-index (attributes are compared together, so UV and colour seams survive).
  const merged = mergeVertices(creased, 1e-5)
  if (merged !== creased) creased.dispose()
  return merged
}

function round(g: BufferGeometry, amount: number): BufferGeometry {
  if (!g.getAttribute('normal')) g.computeVertexNormals()
  const pos = g.getAttribute('position') as BufferAttribute
  const nor = g.getAttribute('normal') as BufferAttribute
  const sums = positionNormals(g)
  const v = new Vector3()
  const n = new Vector3()
  for (let i = 0; i < pos.count; i++) {
    const avg = sums.get(posKey(pos, i))
    if (!avg || avg.lengthSq() < 1e-12) continue
    n.fromBufferAttribute(nor, i).normalize()
    v.copy(avg).normalize()
    n.lerp(v, amount).normalize()
    nor.setXYZ(i, n.x, n.y, n.z)
  }
  nor.needsUpdate = true
  return g
}

function inflate(g: BufferGeometry, distance: number): BufferGeometry {
  const pos = g.getAttribute('position') as BufferAttribute
  const sums = positionNormals(g)
  const n = new Vector3()
  for (let i = 0; i < pos.count; i++) {
    const s = sums.get(posKey(pos, i))
    if (!s || s.lengthSq() < 1e-12) continue
    n.copy(s).normalize()
    pos.setXYZ(i, pos.getX(i) + n.x * distance, pos.getY(i) + n.y * distance, pos.getZ(i) + n.z * distance)
  }
  pos.needsUpdate = true
  return g
}

// ---------------------------------------------------------------------------------------------
// Simplify
// ---------------------------------------------------------------------------------------------

type Simplifier = {
  supported: boolean
  ready: Promise<void>
  simplify(i: Uint32Array, p: Float32Array, stride: number, target: number, err: number, flags?: string[]): [Uint32Array, number]
}

let simplifierPromise: Promise<Simplifier | null> | null = null
async function loadSimplifier(): Promise<Simplifier | null> {
  simplifierPromise ??= (async () => {
    try {
      const mod = (await import('meshoptimizer')) as unknown as { MeshoptSimplifier: Simplifier }
      await mod.MeshoptSimplifier.ready
      return mod.MeshoptSimplifier.supported ? mod.MeshoptSimplifier : null
    } catch {
      return null
    }
  })()
  return simplifierPromise
}

/** Keeps the vertices `indices` uses (compacting every attribute) and sets the new index. */
function withIndex(g: BufferGeometry, indices: Uint32Array): BufferGeometry {
  const remap = new Map<number, number>()
  const order: number[] = []
  const next = new Uint32Array(indices.length)
  for (let i = 0; i < indices.length; i++) {
    const old = indices[i]!
    let nv = remap.get(old)
    if (nv === undefined) {
      nv = order.length
      remap.set(old, nv)
      order.push(old)
    }
    next[i] = nv
  }
  const out = new BufferGeometry()
  for (const [name, attr] of Object.entries(g.attributes)) {
    const a = attr as BufferAttribute
    const arr = new (a.array.constructor as new (n: number) => typeof a.array)(order.length * a.itemSize)
    order.forEach((o, k) => {
      for (let c = 0; c < a.itemSize; c++) arr[k * a.itemSize + c] = a.array[o * a.itemSize + c]!
    })
    out.setAttribute(name, new BufferAttribute(arr, a.itemSize, a.normalized))
  }
  out.groups = [] // material groups are rebuilt below by the caller when present
  out.setIndex(new BufferAttribute(next, 1))
  return out
}

/** Vertex-clustering decimation, the fallback when meshoptimizer's WASM is unavailable. */
function clusterDecimate(positions: Float32Array, indices: Uint32Array, targetIndexCount: number): Uint32Array {
  const box = new Box3()
  const v = new Vector3()
  for (let i = 0; i < positions.length; i += 3) box.expandByPoint(v.set(positions[i]!, positions[i + 1]!, positions[i + 2]!))
  const size = box.getSize(new Vector3())
  const extent = Math.max(size.x, size.y, size.z, 1e-6)
  const run = (cells: number): Uint32Array => {
    const cell = extent / cells
    const rep = new Map<string, number>()
    const map = new Uint32Array(positions.length / 3)
    for (let i = 0; i < map.length; i++) {
      const k = `${Math.floor((positions[i * 3]! - box.min.x) / cell)},${Math.floor((positions[i * 3 + 1]! - box.min.y) / cell)},${Math.floor((positions[i * 3 + 2]! - box.min.z) / cell)}`
      const r = rep.get(k)
      if (r === undefined) rep.set(k, i)
      map[i] = r ?? i
    }
    const out: number[] = []
    for (let t = 0; t < indices.length; t += 3) {
      const a = map[indices[t]!]!
      const b = map[indices[t + 1]!]!
      const c = map[indices[t + 2]!]!
      if (a !== b && b !== c && a !== c) out.push(a, b, c)
    }
    return Uint32Array.from(out)
  }
  let lo = 2
  let hi = 512
  let best = run(hi)
  if (best.length <= targetIndexCount) return best
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    const r = run(mid)
    if (r.length > targetIndexCount) hi = mid
    else {
      lo = mid
      best = r
    }
  }
  return best
}

/**
 * Largest deviation simplify may introduce, relative to the mesh extent: the triangle target is a goal, not a licence
 * to collapse whole parts (a character's head or hands are small closed shells that an unbounded error erases).
 */
const SIMPLIFY_MAX_ERROR = 0.025

async function simplifyGeometry(g: BufferGeometry, mesh: Mesh, op: Extract<AdaptOp, { op: 'simplify' }>, warnings: string[]): Promise<BufferGeometry | null> {
  if (g.morphAttributes && Object.keys(g.morphAttributes).length > 0) {
    warnings.push(`simplify skipped on "${mesh.name || 'mesh'}": it has morph targets`)
    return null
  }
  const merged = mergeVertices(g, 1e-5)
  const indices = Uint32Array.from(merged.index!.array as ArrayLike<number>)
  const before = indices.length / 3
  const wanted = op.triangles ?? Math.floor(before * (op.ratio ?? 1))
  const target = Math.max(1, Math.min(before, wanted)) * 3
  if (target >= indices.length) return merged === g ? null : merged
  const pos = merged.getAttribute('position') as BufferAttribute
  const positions = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) positions.set([pos.getX(i), pos.getY(i), pos.getZ(i)], i * 3)
  const s = await loadSimplifier()
  if (!s) warnings.push('simplify used the vertex-clustering fallback: meshoptimizer WASM is unavailable here')
  // Several material groups (a character's skin and outfit): each group is simplified on its own with its share of
  // the target and its borders locked, so the groups stay watertight where they meet.
  const groups = merged.groups.length > 1 ? merged.groups.map((gr) => ({ start: gr.start, count: Math.min(gr.count, indices.length - gr.start), materialIndex: gr.materialIndex ?? 0 })) : [{ start: 0, count: indices.length, materialIndex: 0 }]
  const parts: { tris: Uint32Array; materialIndex: number }[] = []
  for (const gr of groups) {
    const sub = indices.subarray(gr.start, gr.start + gr.count)
    if (sub.length === 0) continue
    const share = Math.max(1, Math.round((target / 3) * (sub.length / indices.length))) * 3
    let result: Uint32Array
    if (share >= sub.length) result = Uint32Array.from(sub)
    else if (s) result = s.simplify(Uint32Array.from(sub), positions, 3, share, SIMPLIFY_MAX_ERROR, groups.length > 1 ? ['LockBorder'] : undefined)[0]
    else result = clusterDecimate(positions, Uint32Array.from(sub), share)
    parts.push({ tris: result.length > 0 ? result : Uint32Array.from(sub), materialIndex: gr.materialIndex })
  }
  const total = parts.reduce((n, p) => n + p.tris.length, 0)
  if (total === 0) {
    warnings.push(`simplify left "${mesh.name || 'mesh'}" unchanged: no triangle survived`)
    return merged
  }
  const all = new Uint32Array(total)
  let at = 0
  for (const p of parts) {
    all.set(p.tris, at)
    at += p.tris.length
  }
  const out = withIndex(merged, all)
  if (groups.length > 1) {
    at = 0
    for (const p of parts) {
      out.addGroup(at, p.tris.length, p.materialIndex)
      at += p.tris.length
    }
  }
  if (merged !== g) merged.dispose()
  return out
}

// ---------------------------------------------------------------------------------------------
// Colours
// ---------------------------------------------------------------------------------------------

/** OKLab of a linear sRGB colour. */
function oklab(r: number, g: number, b: number): [number, number, number] {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]
}

class Snapper {
  private readonly colors: Color[]
  private readonly labs: [number, number, number][]
  constructor(hexes: readonly string[]) {
    this.colors = hexes.map((h) => new Color(h))
    this.labs = this.colors.map((c) => oklab(c.r, c.g, c.b))
  }
  /** Nearest palette colour (linear working space in, linear out). */
  nearest(r: number, g: number, b: number): Color {
    const [L, A, B] = oklab(Math.max(0, r), Math.max(0, g), Math.max(0, b))
    let best = 0
    let bestD = Infinity
    this.labs.forEach(([l, a, bb], i) => {
      const d = (l - L) ** 2 + (a - A) ** 2 + (bb - B) ** 2
      if (d < bestD) {
        bestD = d
        best = i
      }
    })
    return this.colors[best]!
  }
}

function snapColors(root: Object3D, palette: string | string[], warnings: string[]): void {
  const hexes = typeof palette === 'string' ? namedPalette(palette) : palette
  if (!hexes || hexes.length === 0) {
    warnings.push(`snapColors skipped: unknown or empty palette "${String(palette)}"`)
    return
  }
  const snap = new Snapper(hexes)
  const seenMaterials = new Set<Material>()
  const seenGeometries = new Set<BufferGeometry>()
  let textured = false
  const tmp = new Color()
  for (const mesh of allMeshes(root)) {
    const kit: unknown = mesh.userData.color
    if (typeof kit === 'string') {
      const c = snap.nearest(...(tmp.set(kit).toArray() as [number, number, number]))
      mesh.userData.color = `#${c.getHexString()}`
    }
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (seenMaterials.has(m)) continue
      seenMaterials.add(m)
      const mc = (m as Material & { color?: Color; map?: unknown }).color
      if (mc?.isColor) mc.copy(snap.nearest(mc.r, mc.g, mc.b))
      if ((m as { map?: unknown }).map) textured = true
    }
    const g = mesh.geometry
    const col = g.getAttribute('color') as BufferAttribute | undefined
    if (col && !seenGeometries.has(g)) {
      seenGeometries.add(g)
      for (let i = 0; i < col.count; i++) {
        const c = snap.nearest(col.getX(i), col.getY(i), col.getZ(i))
        col.setXYZ(i, c.r, c.g, c.b)
      }
      col.needsUpdate = true
    }
  }
  if (textured) warnings.push('snapColors: texture maps are not changed, only base and vertex colours')
}

// ---------------------------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------------------------

/** Applies `ops` in order to every mesh under `root` (ground surfaces of code-modeled objects are left alone by geometry ops). */
export async function applyAdapt(root: Object3D, ops: readonly AdaptOp[]): Promise<AdaptReport> {
  const warnings: string[] = []
  const count = () => adaptable(root).reduce((n, m) => n + triCount(m.geometry), 0)
  const before = count()
  for (const op of ops) {
    const meshes = adaptable(root)
    switch (op.op) {
      case 'facet':
        mapGeometries(meshes, (g) => facet(g))
        break
      case 'smooth':
        mapGeometries(meshes, (g) => smooth(g, op.creaseAngle ?? 30))
        break
      case 'round':
        mapGeometries(meshes, (g) => round(g, op.amount ?? 0.5))
        break
      case 'inflate': {
        root.updateMatrixWorld(true)
        const size = new Box3().setFromObject(root).getSize(new Vector3())
        const dist = op.amount * Math.max(size.x, size.y, size.z)
        const skipped = meshes.filter((m) => (m as SkinnedMesh).isSkinnedMesh)
        if (skipped.length > 0) warnings.push(`inflate skipped on ${skipped.length} skinned mesh(es): the bind pose cannot be pushed safely`)
        mapGeometries(
          meshes.filter((m) => !(m as SkinnedMesh).isSkinnedMesh),
          (g, mesh) => {
            const s = mesh.getWorldScale(new Vector3())
            const mean = Math.max((Math.abs(s.x) + Math.abs(s.y) + Math.abs(s.z)) / 3, 1e-6)
            return inflate(g, dist / mean)
          },
        )
        break
      }
      case 'simplify': {
        const done = new Map<BufferGeometry, Promise<BufferGeometry | null>>()
        for (const mesh of meshes) {
          const g = mesh.geometry
          if (!done.has(g)) done.set(g, simplifyGeometry(g, mesh, op, warnings))
        }
        const results = new Map<BufferGeometry, BufferGeometry | null>()
        for (const [g, p] of done) results.set(g, await p)
        mapGeometries(meshes, (g) => results.get(g) ?? null)
        break
      }
      case 'snapColors':
        snapColors(root, op.palette, warnings)
        break
    }
  }
  return { warnings, triangles: { before, after: count() } }
}
