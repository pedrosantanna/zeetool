// Node-safe (three core only): the construction-line geometry of a mesh for the sketch look. The mesh's feature edges
// (boundaries and edges whose faces meet above the crease angle) are welded by position, chained where they continue
// in a straight line, and the straight runs at least `minLength` of the mesh size long become one segment each. Every
// segment is a ribbon of four vertices (two at each end); the material widens it in screen space, extends it past its
// corners along the (skinned) direction stored in `normal`, and fades its tips. Skin indices and weights of the end
// vertices are kept, so a layer bound to the mesh's skeleton follows the pose.
import { BufferAttribute, BufferGeometry, Vector3 } from 'three'

/** Most segments per mesh (longest first). */
export const MAX_CONSTRUCTION_SEGMENTS = 3000
/** Two feature edges continue one straight line when their directions differ by less than this (degrees). */
export const STRAIGHT_ANGLE = 4
/** Edges whose faces meet at less than this (degrees) are smooth surface, never part of a fold. */
export const MIN_FOLD = 6
/** Parallel runs closer than this fraction of the mesh size make one fold (a bevel's strip of edges). */
export const FOLD_WIDTH = 0.04
/** Most straight runs considered per mesh (longest first). */
export const MAX_RUNS = 4000
/** Edges considered for centre lines (longest first). */
export const MAX_CENTRE_EDGES = 200

interface Run {
  a: number
  b: number
  len: number
  /** Length-weighted mean fold angle (degrees). */
  angle: number
  dir: Vector3
}

export interface ConstructionSegment {
  a: Vector3
  b: Vector3
  /** Source vertex indices whose skin attributes the ends take. */
  ia: number
  ib: number
  /** 0 an edge, 1 a centre line between two parallel edges of a face. */
  kind?: number
}

export interface ConstructionResult {
  /** Null when the mesh has no segment. */
  geometry: BufferGeometry | null
  segments: ConstructionSegment[]
  /** Feature edges found before chaining and filtering. */
  featureEdges: number
}

/** The straight feature runs of `source` (positions in the geometry's own space). */
export function constructionSegments(source: BufferGeometry, creaseDeg: number, minLength: number): { segments: ConstructionSegment[]; featureEdges: number } {
  const pos = source.getAttribute('position')
  if (!pos || pos.count < 3) return { segments: [], featureEdges: 0 }
  const index = source.index
  const triCount = Math.floor((index ? index.count : pos.count) / 3)
  const vi = (t: number, k: number) => (index ? index.getX(t * 3 + k) : t * 3 + k)
  if (!source.boundingBox) source.computeBoundingBox()
  const size = source.boundingBox!.getSize(new Vector3()).length() || 1
  const q = 1e5 / size

  // Weld by quantised position: welded id per source vertex, a representative source vertex and position per id.
  const ids = new Map<string, number>()
  const weld = new Int32Array(pos.count)
  const rep: number[] = []
  const points: Vector3[] = []
  const v = new Vector3()
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    const key = `${Math.round(v.x * q)},${Math.round(v.y * q)},${Math.round(v.z * q)}`
    let id = ids.get(key)
    if (id === undefined) {
      id = points.length
      ids.set(key, id)
      rep.push(i)
      points.push(v.clone())
    }
    weld[i] = id
  }

  // Face normals per edge of welded ids.
  const edgeFaces = new Map<number, Vector3[]>()
  const ekey = (x: number, y: number) => (x < y ? x * points.length + y : y * points.length + x)
  const ab = new Vector3()
  const ac = new Vector3()
  for (let t = 0; t < triCount; t++) {
    const w = [weld[vi(t, 0)]!, weld[vi(t, 1)]!, weld[vi(t, 2)]!]
    if (w[0] === w[1] || w[1] === w[2] || w[0] === w[2]) continue
    ab.subVectors(points[w[1]!]!, points[w[0]!]!)
    ac.subVectors(points[w[2]!]!, points[w[0]!]!)
    const n = new Vector3().crossVectors(ab, ac)
    if (n.lengthSq() < 1e-20) continue
    n.normalize()
    for (let k = 0; k < 3; k++) {
      const key = ekey(w[k]!, w[(k + 1) % 3]!)
      let list = edgeFaces.get(key)
      if (!list) edgeFaces.set(key, (list = []))
      list.push(n)
    }
  }
  // Fold edges: boundaries (counted as 90°) and edges whose faces meet at MIN_FOLD or more. A rounded edge (bevel) is
  // several parallel folds side by side; they are summed into one fold below.
  const foldCos = Math.cos((MIN_FOLD * Math.PI) / 180)
  const adj = new Map<number, number[]>()
  const feature: [number, number][] = []
  const angleOf = new Map<number, number>()
  for (const [key, normals] of edgeFaces) {
    const c = normals.length === 2 ? Math.min(1, Math.max(-1, normals[0]!.dot(normals[1]!))) : 0
    if (normals.length === 2 && c > foldCos) continue
    const x = Math.floor(key / points.length)
    const y = key % points.length
    feature.push([x, y])
    angleOf.set(key, (Math.acos(c) * 180) / Math.PI)
    for (const [p, o] of [[x, y], [y, x]] as const) {
      let l = adj.get(p)
      if (!l) adj.set(p, (l = []))
      l.push(o)
    }
  }

  // Chain straight runs: from each unvisited edge, walk both ways while the next edge continues the run's direction.
  const straightCos = Math.cos((STRAIGHT_ANGLE * Math.PI) / 180)
  const visited = new Set<number>()
  const runs: Run[] = []
  const dir = new Vector3()
  const step = new Vector3()
  let walked = { len: 0, angle: 0 }
  const extend = (from: number, prev: number, d: Vector3): number => {
    let cur = from
    let back = prev
    for (let guard = 0; guard < points.length; guard++) {
      const next = (adj.get(cur) ?? []).filter((o) => o !== back && !visited.has(ekey(cur, o)))
      let best = -1
      for (const o of next) {
        step.subVectors(points[o]!, points[cur]!).normalize()
        if (step.dot(d) > straightCos) {
          best = o
          break
        }
      }
      if (best < 0) return cur
      const k = ekey(cur, best)
      visited.add(k)
      const l = points[cur]!.distanceTo(points[best]!)
      walked.len += l
      walked.angle += l * angleOf.get(k)!
      back = cur
      cur = best
    }
    return cur
  }
  const shortest = minLength * size
  for (const [x, y] of feature) {
    const k = ekey(x, y)
    if (visited.has(k)) continue
    visited.add(k)
    const l0 = points[x]!.distanceTo(points[y]!)
    walked = { len: l0, angle: l0 * angleOf.get(k)! }
    dir.subVectors(points[y]!, points[x]!).normalize()
    const b = extend(y, x, dir)
    const a = extend(x, y, dir.clone().negate())
    const len = points[a]!.distanceTo(points[b]!)
    // Runs well under the shortest length cannot reach it even summed with their neighbours.
    if (len > 0 && len >= shortest * 0.5) runs.push({ a, b, len, angle: walked.angle / Math.max(walked.len, 1e-9), dir: new Vector3().subVectors(points[b]!, points[a]!).normalize() })
  }
  runs.sort((r, s) => s.len - r.len)
  if (runs.length > MAX_RUNS) runs.length = MAX_RUNS

  // Folds: parallel runs within FOLD_WIDTH of the longest one and overlapping it make one fold, their angles summed;
  // a fold at the crease angle or more draws one segment along its angle-weighted middle, over their union extent.
  const width = FOLD_WIDTH * size
  const used = new Uint8Array(runs.length)
  const segments: ConstructionSegment[] = []
  const rel = new Vector3()
  for (let i = 0; i < runs.length && segments.length < MAX_CONSTRUCTION_SEGMENTS; i++) {
    if (used[i]) continue
    used[i] = 1
    const r = runs[i]!
    const o = points[r.a]!
    const members = [r]
    for (let j = i + 1; j < runs.length; j++) {
      if (used[j]) continue
      const s = runs[j]!
      if (Math.abs(s.dir.dot(r.dir)) < straightCos) continue
      const pa = points[s.a]!
      const pb = points[s.b]!
      const ta = rel.subVectors(pa, o).dot(r.dir)
      const da = rel.addScaledVector(r.dir, -ta).length()
      const tb = rel.subVectors(pb, o).dot(r.dir)
      const db = rel.addScaledVector(r.dir, -tb).length()
      if (da > width || db > width) continue
      const overlap = Math.min(Math.max(ta, tb), r.len) - Math.max(Math.min(ta, tb), 0)
      if (overlap < 0.5 * Math.min(s.len, r.len)) continue
      used[j] = 1
      members.push(s)
    }
    const total = members.reduce((acc, m) => acc + m.angle, 0)
    if (total < creaseDeg) continue
    let tMin = 0
    let tMax = r.len
    const mid = new Vector3()
    for (const m of members) {
      const ta = rel.subVectors(points[m.a]!, o).dot(r.dir)
      const tb = rel.subVectors(points[m.b]!, o).dot(r.dir)
      tMin = Math.min(tMin, ta, tb)
      tMax = Math.max(tMax, ta, tb)
      // Offset of the member's line from r's line, weighted by its angle.
      const off = rel.subVectors(points[m.a]!, o).addScaledVector(r.dir, -ta)
      mid.addScaledVector(off, m.angle / total)
    }
    if (tMax - tMin < shortest) continue
    const base = o.clone().add(mid)
    segments.push({ a: base.clone().addScaledVector(r.dir, tMin), b: base.clone().addScaledVector(r.dir, tMax), ia: rep[r.a]!, ib: rep[r.b]!, kind: 0 })
  }
  segments.push(...centreLines(segments, size, straightCos))
  return { segments, featureEdges: feature.length }
}

/**
 * Centre lines: for two parallel edges of about the same length facing each other (opposite edges of a face, or of
 * the volume, where the depth test hides the line), the line halfway between them. The material draws a share.
 */
export function centreLines(edges: readonly ConstructionSegment[], size: number, straightCos: number): ConstructionSegment[] {
  const out: ConstructionSegment[] = []
  const n = Math.min(edges.length, MAX_CENTRE_EDGES)
  const d1 = new Vector3()
  const d2 = new Vector3()
  const rel = new Vector3()
  for (let i = 0; i < n; i++) {
    const e = edges[i]!
    d1.subVectors(e.b, e.a)
    const l1 = d1.length()
    d1.divideScalar(l1 || 1)
    for (let j = i + 1; j < n; j++) {
      const f = edges[j]!
      d2.subVectors(f.b, f.a)
      const l2 = d2.length()
      d2.divideScalar(l2 || 1)
      const c = d1.dot(d2)
      if (Math.abs(c) < straightCos || Math.abs(l1 - l2) > 0.15 * Math.max(l1, l2)) continue
      // f's ends in e's frame, with f oriented like e.
      const [fa, fb] = c > 0 ? [f.a, f.b] : [f.b, f.a]
      const ta = rel.subVectors(fa, e.a).dot(d1)
      const dist = rel.addScaledVector(d1, -ta).length()
      const tb = rel.subVectors(fb, e.a).dot(d1)
      if (dist < 0.05 * size || Math.abs(ta) > 0.15 * l1 || Math.abs(tb - l1) > 0.15 * l1) continue
      out.push({ a: e.a.clone().add(fa).multiplyScalar(0.5), b: e.b.clone().add(fb).multiplyScalar(0.5), ia: e.ia, ib: e.ib, kind: 1 })
    }
  }
  return out
}

/**
 * Ribbon geometry of the construction lines: per segment four vertices (end A twice, end B twice). Attributes:
 * `position` (the end), `normal` (unit direction A→B, skinned like a normal), `zeeLine` (x: end −1/+1, y: side −1/+1,
 * z: segment length, w: segment index), and the source's `skinIndex` / `skinWeight` of each end when present.
 */
export function buildConstructionGeometry(source: BufferGeometry, creaseDeg: number, minLength: number): ConstructionResult {
  const { segments, featureEdges } = constructionSegments(source, creaseDeg, minLength)
  if (segments.length === 0) return { geometry: null, segments, featureEdges }
  const n = segments.length
  const position = new Float32Array(n * 12)
  const normal = new Float32Array(n * 12)
  const line = new Float32Array(n * 16)
  const kind = new Float32Array(n * 4)
  const indices = new Uint32Array(n * 6)
  const skinIndex = source.getAttribute('skinIndex')
  const skinWeight = source.getAttribute('skinWeight')
  const skinned = !!skinIndex && !!skinWeight
  const si = skinned ? new Float32Array(n * 16) : null
  const sw = skinned ? new Float32Array(n * 16) : null
  const d = new Vector3()
  segments.forEach((s, i) => {
    d.subVectors(s.b, s.a)
    const len = d.length()
    d.divideScalar(len || 1)
    for (let k = 0; k < 4; k++) {
      const end = k < 2 ? -1 : 1
      const side = k % 2 === 0 ? -1 : 1
      const p = end < 0 ? s.a : s.b
      const o = (i * 4 + k) * 3
      position[o] = p.x
      position[o + 1] = p.y
      position[o + 2] = p.z
      normal[o] = d.x
      normal[o + 1] = d.y
      normal[o + 2] = d.z
      const l = (i * 4 + k) * 4
      line[l] = end
      line[l + 1] = side
      line[l + 2] = len
      line[l + 3] = i
      kind[i * 4 + k] = s.kind ?? 0
      if (si && sw) {
        const src = end < 0 ? s.ia : s.ib
        for (let c = 0; c < 4; c++) {
          si[l + c] = skinIndex!.getComponent(src, c)
          sw[l + c] = skinWeight!.getComponent(src, c)
        }
      }
    }
    const b = i * 4
    indices.set([b, b + 1, b + 2, b + 2, b + 1, b + 3], i * 6)
  })
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(position, 3))
  g.setAttribute('normal', new BufferAttribute(normal, 3))
  g.setAttribute('zeeLine', new BufferAttribute(line, 4))
  g.setAttribute('zeeKind', new BufferAttribute(kind, 1))
  if (si && sw) {
    g.setAttribute('skinIndex', new BufferAttribute(si, 4))
    g.setAttribute('skinWeight', new BufferAttribute(sw, 4))
  }
  g.setIndex(new BufferAttribute(indices, 1))
  g.computeBoundingSphere()
  // The overshoot reaches past the mesh: grow the bounds so the layer is not culled early.
  if (g.boundingSphere) g.boundingSphere.radius *= 3
  return { geometry: g, segments, featureEdges }
}

/** Deterministic 0..1 hash of a segment index and seed (CPU mirror of the shader's `hash12(vec2(i, seed))`). */
export function segmentHash(i: number, seed: number): number {
  const fract = (x: number) => x - Math.floor(x)
  let p0 = fract(i * 0.1031)
  let p1 = fract(seed * 0.1031)
  let p2 = fract(i * 0.1031)
  const d = p0 * (p1 + 33.33) + p1 * (p2 + 33.33) + p2 * (p0 + 33.33)
  p0 += d
  p1 += d
  p2 += d
  return fract((p0 + p1) * p2)
}
