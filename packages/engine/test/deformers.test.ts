import { BoxGeometry, BufferGeometry } from 'three'
import { describe, expect, it } from 'vitest'
import { applyDeformers } from '../src/rig/deformers.js'

function box(): BufferGeometry {
  const g = new BoxGeometry(1, 1, 1)
  g.translate(0, 0.5, 0) // y in [0, 1]
  return g
}

function positions(g: BufferGeometry): Float32Array {
  return g.getAttribute('position').array as Float32Array
}

describe('applyDeformers', () => {
  it('identity lattice leaves positions unchanged', () => {
    const g = box()
    const res: [number, number, number] = [3, 3, 3]
    const out = applyDeformers(g, [
      { kind: 'lattice', resolution: res, offsets: Array.from({ length: 27 }, () => [0, 0, 0] as [number, number, number]) },
    ])
    const a = positions(g)
    const b = positions(out)
    for (let i = 0; i < a.length; i++) expect(Math.abs(a[i]! - b[i]!)).toBeLessThan(1e-6)
  })

  it('lattice offset on a corner point moves that corner', () => {
    const g = box()
    const offsets = Array.from({ length: 8 }, () => [0, 0, 0] as [number, number, number])
    offsets[7] = [1, 0, 0] // x max, y max, z max
    const out = applyDeformers(g, [{ kind: 'lattice', resolution: [2, 2, 2], offsets }])
    const p = positions(out)
    const o = positions(g)
    let moved = 0
    for (let i = 0; i < p.length; i += 3) {
      if (o[i]! > 0.49 && o[i + 1]! > 0.99 && o[i + 2]! > 0.49) {
        expect(p[i]!).toBeCloseTo(o[i]! + 1, 5)
        moved++
      }
    }
    expect(moved).toBeGreaterThan(0)
  })

  it('bend 90 degrees over 1 m moves the tip to x = 2/pi', () => {
    const out = applyDeformers(box(), [{ kind: 'bend', axis: 'y', angle: Math.PI / 2, center: 0, extent: 1 }])
    const p = positions(out)
    const o = positions(box())
    let tips = 0
    for (let i = 0; i < p.length; i += 3) {
      if (o[i + 1]! > 0.999) {
        // top of the box lands at x = R; height = R - original x offset
        expect(p[i]!).toBeCloseTo(2 / Math.PI, 5)
        expect(p[i + 1]!).toBeCloseTo(2 / Math.PI - o[i]!, 5)
        tips++
      }
    }
    expect(tips).toBeGreaterThan(0)
    // base untouched
    for (let i = 0; i < p.length; i += 3) {
      if (o[i + 1]! < 1e-6) expect(p[i]!).toBeCloseTo(o[i]!, 6)
    }
  })

  it('twist 180 degrees flips the top face', () => {
    const g = box()
    const out = applyDeformers(g, [{ kind: 'twist', axis: 'y', angle: Math.PI, extent: 1 }])
    const o = positions(g)
    const p = positions(out)
    for (let i = 0; i < p.length; i += 3) {
      if (o[i + 1]! > 0.999) {
        expect(p[i]!).toBeCloseTo(-o[i]!, 5)
        expect(p[i + 2]!).toBeCloseTo(-o[i + 2]!, 5)
      }
    }
  })

  it('taper -1 collapses the top to the axis', () => {
    const out = applyDeformers(box(), [{ kind: 'taper', axis: 'y', amount: -1, extent: 1 }])
    const p = positions(out)
    const o = positions(box())
    for (let i = 0; i < p.length; i += 3) {
      if (o[i + 1]! > 0.999) {
        expect(Math.abs(p[i]!)).toBeLessThan(1e-6)
        expect(Math.abs(p[i + 2]!)).toBeLessThan(1e-6)
      }
    }
  })

  it('does not mutate the input and returns a new geometry', () => {
    const g = box()
    const before = Array.from(positions(g))
    const out = applyDeformers(g, [
      { kind: 'bend', axis: 'y', angle: 1, center: 0, extent: 1 },
      { kind: 'twist', axis: 'y', angle: 1, extent: 1 },
      { kind: 'taper', axis: 'y', amount: 0.5, extent: 1 },
    ])
    expect(out).not.toBe(g)
    expect(Array.from(positions(g))).toEqual(before)
    expect(out.getAttribute('normal')).toBeDefined()
    expect(out.boundingBox).not.toBeNull()
  })
})
