import { MeshLambertNodeMaterial } from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { STYLE_CATALOG } from '../src/styles/catalog.js'
import { facetIndex, facetNormal, quantizeChannel, RETRO_SHADING, retroLevels } from '../src/styles/runtime/retro.js'
import { applyAndSwitch, checkCatalog, checkParamsReachRuntime } from './styleLowResHelpers.js'

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16)

describe('retro style', () => {
  it('has valid defaults: 12 px pixels, 4-bit colour, coarse facets, snap, plain grey background, no shadow', () => {
    checkCatalog('retro')
    const p = Object.fromEntries(STYLE_CATALOG.retro.params.map((d) => [`${d.group}.${d.key}`, d.default]))
    expect(p['post:retro.size']).toBe(12)
    expect(p['post:retro.bits']).toBe(4)
    expect(p['post:retro.ditherBackground']).toBe(false)
    expect(p['material.facets']).toBe(8)
    expect(p['material.snap']).toBe(1)
    expect(p['material.shading']).toBe('facets')
    expect(p['background.color']).toBe('#8a8a8a')
    expect(p['shadow.type']).toBe('none')
  })

  it('every parameter reaches the runtime', () => {
    checkParamsReachRuntime('retro', ['retro.ts', 'pixel/grid.ts'], /^(light:|background\.|shadow\.)/)
  })

  it('applies Lambert materials with the facet normal and the snapping vertex stage, and cleans up', async () => {
    const { styled } = await applyAndSwitch('retro')
    expect(styled).toBeInstanceOf(MeshLambertNodeMaterial)
    expect((styled as MeshLambertNodeMaterial).normalNode).toBeTruthy()
    expect((styled as MeshLambertNodeMaterial).vertexNode).toBeTruthy()
    expect((styled as MeshLambertNodeMaterial).flatShading).toBe(false)
    const flat = await applyAndSwitch('retro', { 'material.shading': 'flat' })
    expect((flat.styled as MeshLambertNodeMaterial).flatShading).toBe(true)
    expect(RETRO_SHADING).toEqual(STYLE_CATALOG.retro.params.find((d) => d.key === 'shading')!.options!.map((o) => o.value))
  })

  it('coarse facets: a dense sphere collapses to a low-poly set of normals; axis faces stay exact', () => {
    const seen = new Set<string>()
    for (let i = 0; i < 4000; i++) {
      const z = 2 * ((i + 0.5) / 4000) - 1
      const a = i * 2.399963 // golden angle: an even spread over the sphere
      const r = Math.sqrt(1 - z * z)
      seen.add(facetIndex([r * Math.cos(a), z, r * Math.sin(a)], 8).join(','))
    }
    expect(seen.size).toBeLessThanOrEqual(9 * 17)
    expect(seen.size).toBeGreaterThan(40)
    for (const n of [[0, 0, 1], [1, 0, 0], [0, 0, -1], [-1, 0, 0], [0, 1, 0], [0, -1, 0]]) {
      const f = facetNormal(n, 8)
      expect(f[0]).toBeCloseTo(n[0]!, 6)
      expect(f[1]).toBeCloseTo(n[1]!, 6)
      expect(f[2]).toBeCloseTo(n[2]!, 6)
    }
    // A normal 5° off an axis snaps back onto it (flat-ish areas read as one facet).
    const t = (5 * Math.PI) / 180
    expect(facetNormal([Math.sin(t), 0, Math.cos(t)], 8)[2]).toBeCloseTo(1, 6)
  })

  it('reduces colour depth to 2^bits levels; the ordered dither preserves the mean', () => {
    expect(retroLevels(5)).toBe(31)
    expect(retroLevels(8)).toBe(255)
    expect(quantizeChannel(0.48, 31, 0)).toBeCloseTo(15 / 31)
    expect(quantizeChannel(1.2, 31, 0.4)).toBe(1)
    for (const c of [0.1, 0.37, 0.5, 0.82]) {
      const mean = BAYER4.reduce((s, b) => s + quantizeChannel(c, 31, b - 0.5), 0) / 16
      expect(Math.abs(mean - c)).toBeLessThan(1 / 31 / 8)
      const plain = quantizeChannel(c, 31, 0)
      expect(Math.abs(mean - c)).toBeLessThanOrEqual(Math.abs(plain - c) + 1e-9)
    }
  })
})
