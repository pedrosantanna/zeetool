import type { BufferGeometry } from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

/**
 * True when, after welding positions within `tolerance`, every undirected edge belongs to exactly two triangles.
 * Note: BVH CSG output can contain T-junctions and then reports false even when visually closed.
 */
export function isWatertight(geometry: BufferGeometry, tolerance = 1e-4): boolean {
  const clone = geometry.clone()
  clone.deleteAttribute('normal')
  clone.deleteAttribute('uv')
  const welded = mergeVertices(clone, tolerance)
  const position = welded.getAttribute('position')
  if (!position) return false
  const index = welded.getIndex()
  const count = index ? index.count : position.count
  if (count === 0) return false
  const at = (i: number): number => (index ? index.getX(i) : i)
  const edges = new Map<string, number>()
  const add = (a: number, b: number): void => {
    const key = a < b ? `${a}_${b}` : `${b}_${a}`
    edges.set(key, (edges.get(key) ?? 0) + 1)
  }
  for (let i = 0; i < count; i += 3) {
    const a = at(i)
    const b = at(i + 1)
    const c = at(i + 2)
    if (a === b || b === c || a === c) continue // degenerate after welding
    add(a, b)
    add(b, c)
    add(c, a)
  }
  if (edges.size === 0) return false
  for (const n of edges.values()) if (n !== 2) return false
  return true
}
