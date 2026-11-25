// Node-safe (three core only): the wire overlay geometry of a mesh. The mesh is de-indexed so every triangle carries
// barycentric coordinates (`zeeBary`) and, per edge, a kind (`zeeEdge`, component i = the edge opposite vertex i):
// 0 a quad diagonal (two near-coplanar triangles sharing their longest edge), 1 a plain wire edge, 2 a feature edge
// (boundary, or a dihedral angle above the crease angle). Skinning, morph and uv attributes are kept.
import { BufferAttribute, BufferGeometry, Vector3 } from 'three'

export const EDGE_DIAGONAL = 0
export const EDGE_WIRE = 1
export const EDGE_FEATURE = 2

/** Largest dihedral angle (degrees) at which a shared longest edge still counts as a quad diagonal. */
export const DIAGONAL_MAX_ANGLE = 25

export interface WireGeometryStats {
  triangles: number
  diagonals: number
  features: number
}

export function buildWireGeometry(source: BufferGeometry, creaseDeg: number): { geometry: BufferGeometry; stats: WireGeometryStats } {
  const g = source.index ? source.toNonIndexed() : source.clone()
  const pos = g.getAttribute('position')
  const tris = Math.floor(pos.count / 3)
  g.computeBoundingBox()
  const size = g.boundingBox!.getSize(new Vector3()).length() || 1
  const q = 1e5 / size
  const keys: string[] = []
  const v = new Vector3()
  for (let i = 0; i < tris * 3; i++) {
    v.fromBufferAttribute(pos, i)
    keys.push(`${Math.round(v.x * q)},${Math.round(v.y * q)},${Math.round(v.z * q)}`)
  }
  // Face normals and edge lengths.
  const normals: Vector3[] = []
  const lengths: number[] = []
  const a = new Vector3()
  const b = new Vector3()
  const c = new Vector3()
  for (let t = 0; t < tris; t++) {
    a.fromBufferAttribute(pos, t * 3)
    b.fromBufferAttribute(pos, t * 3 + 1)
    c.fromBufferAttribute(pos, t * 3 + 2)
    normals.push(new Vector3().subVectors(c, b).cross(new Vector3().subVectors(a, b)).normalize())
    // edge i is opposite vertex i
    lengths.push(b.distanceTo(c), c.distanceTo(a), a.distanceTo(b))
  }
  const edges = new Map<string, number[]>() // key → [t*3+i, …]
  for (let t = 0; t < tris; t++) {
    for (let i = 0; i < 3; i++) {
      const k1 = keys[t * 3 + ((i + 1) % 3)]!
      const k2 = keys[t * 3 + ((i + 2) % 3)]!
      if (k1 === k2) continue
      const key = k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`
      let list = edges.get(key)
      if (!list) edges.set(key, (list = []))
      list.push(t * 3 + i)
    }
  }
  const kind = new Float32Array(tris * 3).fill(EDGE_WIRE)
  const creaseCos = Math.cos((creaseDeg * Math.PI) / 180)
  const diagCos = Math.cos((DIAGONAL_MAX_ANGLE * Math.PI) / 180)
  const candidates: { e: [number, number]; len: number }[] = []
  let features = 0
  for (const list of edges.values()) {
    if (list.length !== 2) {
      for (const e of list) kind[e] = EDGE_FEATURE
      features++
      continue
    }
    const [e1, e2] = list as [number, number]
    const t1 = Math.floor(e1 / 3)
    const t2 = Math.floor(e2 / 3)
    const n1 = normals[t1]!
    const n2 = normals[t2]!
    const cos = n1.dot(n2)
    if (cos < creaseCos) {
      kind[e1] = kind[e2] = EDGE_FEATURE
      features++
      continue
    }
    const longest = (e: number) => {
      const t = Math.floor(e / 3)
      const l = lengths[e]!
      return l >= lengths[t * 3]! * 0.999 && l >= lengths[t * 3 + 1]! * 0.999 && l >= lengths[t * 3 + 2]! * 0.999
    }
    if (cos > diagCos && longest(e1) && longest(e2)) candidates.push({ e: [e1, e2], len: lengths[e1]! })
  }
  // Each triangle joins at most one quad: longest diagonals first.
  candidates.sort((x, y) => y.len - x.len)
  const paired = new Uint8Array(tris)
  let diagonals = 0
  for (const { e } of candidates) {
    const t1 = Math.floor(e[0] / 3)
    const t2 = Math.floor(e[1] / 3)
    if (paired[t1] || paired[t2]) continue
    paired[t1] = paired[t2] = 1
    kind[e[0]] = kind[e[1]] = EDGE_DIAGONAL
    diagonals++
  }
  const bary = new Float32Array(tris * 9)
  const edgeKind = new Float32Array(tris * 9)
  for (let t = 0; t < tris; t++) {
    for (let j = 0; j < 3; j++) {
      bary[t * 9 + j * 3 + j] = 1
      for (let i = 0; i < 3; i++) edgeKind[t * 9 + j * 3 + i] = kind[t * 3 + i]!
    }
  }
  g.setAttribute('zeeBary', new BufferAttribute(bary, 3))
  g.setAttribute('zeeEdge', new BufferAttribute(edgeKind, 3))
  g.clearGroups()
  return { geometry: g, stats: { triangles: tris, diagonals, features } }
}
