import { describe, expect, it } from 'vitest'
import { STYLE_IDS } from '../src/styles/catalog.js'
import { getStyleFit, STYLE_FIT } from '../src/styles/fit.js'
import { NAMED_PALETTES } from '../src/model/palette.js'
import { adaptSchema } from '../src/schema/adapt.js'
import { createKit } from '../src/model/kit.js'

describe('style fit data', () => {
  it('covers every style id', () => {
    for (const id of STYLE_IDS) expect(STYLE_FIT[id], id).toBeDefined()
    expect(getStyleFit('poster').geometry.normals).toBe('facet')
  })
  it('is consistent: ranges, palettes, adapt ops', () => {
    for (const id of STYLE_IDS) {
      const f = STYLE_FIT[id]
      expect(f.geometry.roundness).toBeGreaterThanOrEqual(0)
      expect(f.geometry.roundness).toBeLessThanOrEqual(1)
      expect(f.geometry.bevelRadius).toBeGreaterThanOrEqual(0)
      expect(f.geometry.bevelRadius).toBeLessThan(0.1)
      expect(f.scene.margin).toBeGreaterThan(0)
      expect(f.palette.names.length).toBeGreaterThan(0)
      f.palette.names.forEach((n, i) => expect(f.palette.suggested[i]).toEqual([...NAMED_PALETTES[n]!]))
      expect(f.palette.suggested[0]!.length).toBeLessThanOrEqual(Math.max(f.palette.maxColors, 16))
      expect(adaptSchema.safeParse(f.adapt).success, id).toBe(true)
      if (f.scene.projection === 'perspective') expect(f.scene.focalLength, id).toBeGreaterThan(0)
    }
  })
  it('faceted styles recommend facet or no smoothing; smooth styles never facet', () => {
    for (const id of STYLE_IDS) {
      const ops = STYLE_FIT[id].adapt.map((o) => o.op)
      if (STYLE_FIT[id].geometry.normals === 'smooth') expect(ops, id).not.toContain('facet')
      else expect(ops, id).not.toContain('smooth')
    }
  })
})

describe('kit style additions', () => {
  const kit = createKit()
  it('palette(style) returns the suggested colours and keeps the ramps', () => {
    expect(kit.palette('felt')).toEqual([...NAMED_PALETTES['felt-warm']!])
    expect(kit.palette.indigo[600]).toBe('#5F63E8')
    expect(kit.palette('nonsense')).toEqual(kit.palette('source'))
  })
  it('roundedBox rounds the corners and clamps the radius', () => {
    const m = kit.roundedBox(2, 1, 1, 0.2, '#ff0000', [1, 2, 3])
    expect(m.position.toArray()).toEqual([1, 2, 3])
    m.geometry.computeBoundingBox()
    expect(m.geometry.boundingBox!.getSize(new kit.THREE.Vector3()).x).toBeCloseTo(2)
    const pos = m.geometry.getAttribute('position')
    const corner = Math.hypot(pos.getX(0), pos.getY(0), pos.getZ(0))
    expect(Math.max(...Array.from({ length: pos.count }, (_, i) => Math.hypot(pos.getX(i), pos.getY(i), pos.getZ(i))))).toBeLessThan(Math.hypot(1, 0.5, 0.5) - 0.01)
    expect(corner).toBeGreaterThan(0)
    expect(() => kit.roundedBox(1, 1, 1, 9, '#000')).not.toThrow()
  })
  it('box bevel and seg presets', () => {
    const sharp = kit.box(1, 1, 1, '#fff')
    const bevelled = kit.box(1, 1, 1, '#fff', undefined, { bevel: 0.1 })
    expect(bevelled.geometry.getAttribute('position').count).toBeGreaterThan(sharp.geometry.getAttribute('position').count)
    const low = kit.sphere(1, '#fff', undefined, { seg: 'lowpoly' })
    const smooth = kit.sphere(1, '#fff', undefined, { seg: 'smooth' })
    expect(low.geometry.getAttribute('position').count).toBeLessThan(smooth.geometry.getAttribute('position').count)
    expect((low.geometry as { parameters: { widthSegments: number } }).parameters.widthSegments).toBe(8)
  })
})
