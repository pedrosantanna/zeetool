import { MeshBasicNodeMaterial } from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { STYLE_CATALOG } from '../src/styles/catalog.js'
import { DITHER_DISTANCES, DITHER_PALETTES, hexToRgb01, nearestPaletteIndex, paletteDistance } from '../src/styles/catalog/dither.js'
import { paletteColors } from '../src/styles/runtime/dither.js'
import { applyAndSwitch, checkCatalog, checkParamsReachRuntime } from './styleLowResHelpers.js'

/** Deterministic pseudo-random sRGB colours. */
function colours(n: number): number[][] {
  let s = 12345
  const r = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648)
  return Array.from({ length: n }, () => [r(), r(), r()])
}

describe('dither style: catalog and palettes', () => {
  it('has valid defaults', () => {
    checkCatalog('dither')
    const p = Object.fromEntries(STYLE_CATALOG.dither.params.map((d) => [`${d.group}.${d.key}`, d.default]))
    expect(p['post:dither.pattern']).toBe('bayer')
    expect(p['post:outline.on']).toBe(true)
    expect(p['material.bands']).toBe(3)
    const patterns = STYLE_CATALOG.dither.params.find((d) => d.key === 'pattern')!.options!.map((o) => o.value)
    expect(patterns).toEqual(['none', 'checker', 'bayer'])
  })

  it('ships at least four named 16-colour palettes, selectable, plus a custom one', () => {
    expect(DITHER_PALETTES.length).toBeGreaterThanOrEqual(4)
    expect(new Set(DITHER_PALETTES.map((p) => p.id)).size).toBe(DITHER_PALETTES.length)
    for (const p of DITHER_PALETTES) {
      expect(p.label.length).toBeGreaterThan(0)
      expect(p.colors).toHaveLength(16)
      for (const c of p.colors) expect(c).toMatch(/^#[0-9a-f]{6}$/)
      expect(new Set(p.colors).size, p.id).toBe(16)
    }
    const options = STYLE_CATALOG.dither.params.find((d) => d.group === 'post:palette' && d.key === 'palette')!.options!.map((o) => o.value)
    expect(options).toEqual([...DITHER_PALETTES.map((p) => p.id), 'custom'])
    expect(paletteColors({ 'post:palette.palette': 'phosphor' })).toEqual(DITHER_PALETTES.find((p) => p.id === 'phosphor')!.colors)
    expect(paletteColors({ 'post:palette.palette': 'custom', 'post:palette.c3': '#123456' })[3]).toBe('#123456')
  })

  it('every parameter reaches the runtime', () => {
    checkParamsReachRuntime('dither', ['dither.ts', 'pixel/grid.ts'], /^(background\.|shadow\.type|shadow\.strength)/, (id) => /^post:palette\.c\d+$/.test(id) || id.startsWith('light:key.') && ['light:key.azimuth', 'light:key.elevation', 'light:key.follow'].includes(id))
  })

  it('applies unlit cel materials and cleans up', async () => {
    const { styled } = await applyAndSwitch('dither')
    expect(styled).toBeInstanceOf(MeshBasicNodeMaterial)
    await applyAndSwitch('dither', { 'post:dither.pattern': 'checker', 'post:palette.palette': 'custom', 'post:outline.on': false })
  })
})

describe('dither style: palette quantization picks the nearest colour', () => {
  it('maps each palette colour to itself', () => {
    for (const p of DITHER_PALETTES) p.colors.forEach((c, i) => expect(nearestPaletteIndex(hexToRgb01(c), p.colors)).toBe(i))
  })

  it('returns the minimum-distance entry for any colour and any distance', () => {
    for (const [name, distance] of Object.entries(DITHER_DISTANCES)) {
      for (const p of DITHER_PALETTES) {
        for (const c of colours(200)) {
          const i = nearestPaletteIndex(c, p.colors, distance)
          const d = paletteDistance(c, hexToRgb01(p.colors[i]!), distance)
          for (const other of p.colors) expect(d, `${name} ${p.id}`).toBeLessThanOrEqual(paletteDistance(c, hexToRgb01(other), distance) + 1e-12)
        }
      }
    }
  })

  it('a small nudge keeps the same colour; the perceptual distance keeps hue (a dull yellow never turns green)', () => {
    const dusk = DITHER_PALETTES[0]!.colors
    const blue = hexToRgb01('#3f6fb5')
    expect(dusk[nearestPaletteIndex([blue[0] + 0.02, blue[1] - 0.02, blue[2] + 0.01], dusk)]).toBe('#3f6fb5')
    expect(dusk[nearestPaletteIndex([0.75, 0.68, 0.5], dusk)]).not.toBe('#7fb07a')
    expect(dusk[nearestPaletteIndex([0.78, 0.62, 0.3], dusk)]).toBe('#c89a48')
    expect(paletteDistance([1, 0, 0], [0, 0, 0], DITHER_DISTANCES.rgb)).toBe(1)
  })
})
