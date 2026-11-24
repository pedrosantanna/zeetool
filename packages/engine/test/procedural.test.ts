import { Box3, type BufferGeometry, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import type { MeshOp } from '../src/schema/meshOps.js'
import { buildProcedural } from '../src/mesh/procedural.js'
import { isWatertight } from '../src/mesh/watertight.js'

const triangles = (g: BufferGeometry): number => (g.index ? g.index.count : (g.getAttribute('position')?.count ?? 0)) / 3
const bbox = (g: BufferGeometry): Box3 => new Box3().setFromBufferAttribute(g.getAttribute('position') as never)
const box = (size: [number, number, number] = [1, 1, 1]): MeshOp => ({ op: 'primitive', primitive: 'box', size })

describe('buildProcedural', () => {
  it('builds a primitive box', () => {
    const { geometry, warnings } = buildProcedural(box())
    expect(warnings).toEqual([])
    expect(triangles(geometry)).toBe(12)
    const b = bbox(geometry)
    expect(b.min.x).toBeCloseTo(-0.5, 6)
    expect(b.max.z).toBeCloseTo(0.5, 6)
  })

  it('unions two separated boxes', () => {
    const { geometry } = buildProcedural({
      op: 'union',
      a: { op: 'transform', of: box(), position: [-1.5, 0, 0] },
      b: { op: 'transform', of: box(), position: [1.5, 0, 0] },
    })
    expect(triangles(geometry)).toBe(24)
    expect(isWatertight(geometry)).toBe(true)
  })

  it('subtracts a sphere from a box', () => {
    const { geometry, warnings } = buildProcedural({
      op: 'subtract',
      a: box(),
      b: { op: 'primitive', primitive: 'sphere', size: [1.2, 1.2, 1.2] },
    })
    expect(warnings).toEqual([])
    expect(triangles(geometry)).toBeGreaterThan(12)
    const b = bbox(geometry)
    for (const v of [b.min.x, b.min.y, b.min.z]) expect(v).toBeCloseTo(-0.5, 6)
    for (const v of [b.max.x, b.max.y, b.max.z]) expect(v).toBeCloseTo(0.5, 6)
  })

  it('warns on an empty result', () => {
    const { geometry, warnings } = buildProcedural({ op: 'subtract', a: box([0.5, 0.5, 0.5]), b: box([2, 2, 2]) })
    expect(triangles(geometry)).toBe(0)
    expect(warnings).toEqual(['procedural mesh is empty'])
  })

  it('applies transform position and rotation', () => {
    const { geometry } = buildProcedural({
      op: 'transform',
      of: box([2, 1, 1]),
      position: [2, 0, 0],
      rotation: [0, 90, 0],
    })
    const c = bbox(geometry).getCenter(new Vector3())
    expect(c.x).toBeCloseTo(2, 6)
    const b = bbox(geometry)
    expect(b.max.z - b.min.z).toBeCloseTo(2, 6)
  })

  it('extrudes a profile centered on z', () => {
    const { geometry } = buildProcedural({
      op: 'extrude',
      profile: [
        [0, 0],
        [1, 0],
        [0, 1],
      ],
      depth: 1,
    })
    expect(isWatertight(geometry)).toBe(true)
    const b = bbox(geometry)
    expect(b.min.z).toBeCloseTo(-0.5, 6)
    expect(b.max.z).toBeCloseTo(0.5, 6)
  })
})
