import { MeshLambertNodeMaterial } from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { STYLE_CATALOG } from '../src/styles/catalog.js'
import { quantizeChannel, retroLevels } from '../src/styles/runtime/retro.js'
import { applyAndSwitch, checkCatalog, checkParamsReachRuntime } from './styleLowResHelpers.js'

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16)

describe('retro style', () => {
  it('has valid defaults: 4 px pixels, 5-bit colour, Bayer dither, snap, grey background, no shadow', () => {
    checkCatalog('retro')
    const p = Object.fromEntries(STYLE_CATALOG.retro.params.map((d) => [`${d.group}.${d.key}`, d.default]))
    expect(p['post:retro.size']).toBe(4)
    expect(p['post:retro.bits']).toBe(5)
    expect(p['material.snap']).toBe(0.5)
    expect(p['material.shading']).toBe('flat')
    expect(p['background.color']).toBe('#8a8a8a')
    expect(p['shadow.type']).toBe('none')
  })

  it('every parameter reaches the runtime', () => {
    checkParamsReachRuntime('retro', ['retro.ts', 'pixel/grid.ts'], /^(light:|background\.|shadow\.)/)
  })

  it('applies faceted Lambert materials with the snapping vertex stage and cleans up', async () => {
    const { styled } = await applyAndSwitch('retro')
    expect(styled).toBeInstanceOf(MeshLambertNodeMaterial)
    expect((styled as MeshLambertNodeMaterial).flatShading).toBe(true)
    expect((styled as MeshLambertNodeMaterial).vertexNode).toBeTruthy()
    const smooth = await applyAndSwitch('retro', { 'material.shading': 'smooth' })
    expect((smooth.styled as MeshLambertNodeMaterial).flatShading).toBe(false)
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
