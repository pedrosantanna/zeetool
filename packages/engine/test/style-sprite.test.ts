import { MeshStandardMaterial } from 'three'
import { describe, expect, it } from 'vitest'
import { STYLE_CATALOG } from '../src/styles/catalog.js'
import { SPRITE_PALETTES, SPRITE_PALETTE_SIZE } from '../src/styles/catalog/sprite.js'
import { spriteFit } from '../src/styles/fit/sprite.js'
import { isCrease, isSilhouetteEdge, isTopHighlight, isTopNormal, quantiseLevels, spriteShadowed, spriteToneIndex, type SpriteToneRule } from '../src/styles/runtime/sprite/math.js'
import { applyAndSwitch, checkCatalog, checkParamsReachRuntime } from './styleLowResHelpers.js'

const rule: SpriteToneRule = { top: 0.85, lit: 0.84, mid: 0.34, deep: -0.25, tones: 4 }

describe('sprite style: catalog and fit', () => {
  it('has valid defaults and the S03 settings', () => {
    checkCatalog('sprite')
    const p = Object.fromEntries(STYLE_CATALOG.sprite.params.map((d) => [`${d.group}.${d.key}`, d.default]))
    expect(p['post:outline.color']).toBe('#1a1a2e')
    expect(p['background.color']).toBe('#968d80')
    expect(p['post:palette.mode']).toBe('off')
    expect(p['shadow.type']).toBe('none')
    expect(spriteFit.scene).toMatchObject({ projection: 'orthographic', azimuth: 45, elevation: 30 })
    for (const list of Object.values(SPRITE_PALETTES)) expect(list).toHaveLength(SPRITE_PALETTE_SIZE)
  })

  it('every parameter reaches the runtime', () => {
    checkParamsReachRuntime('sprite', ['sprite.ts', 'pixel/grid.ts'], /^(light:key\.(on|azimuth|elevation|follow|softness|shadow)|background\.|shadow\.)/, (id) => id === 'light:key.color')
  })

  it('applies tone materials and cleans up', async () => {
    const { styled } = await applyAndSwitch('sprite')
    expect(styled).not.toBeInstanceOf(MeshStandardMaterial)
    await applyAndSwitch('sprite', { 'post:palette.mode': 'props', 'material.tones': 3, 'post:outline.on': false })
  })
})

describe('sprite style: tone choice mirror', () => {
  it('top faces are lightest, lit sides mid, far sides dark, turned-away faces deepest', () => {
    expect(spriteToneIndex(1, 0.8, rule)).toBe(0)
    expect(spriteToneIndex(0, 0.5, rule)).toBe(1)
    expect(spriteToneIndex(0, 0.1, rule)).toBe(2)
    expect(spriteToneIndex(0, -0.6, rule)).toBe(3)
    expect(spriteToneIndex(0, -0.6, { ...rule, tones: 3 })).toBe(2)
    expect(spriteToneIndex(0.9, -1, rule)).toBe(0)
  })
  it('index never decreases as N·L falls for a vertical face', () => {
    let last = 0
    for (let d = 1; d >= -1; d -= 0.05) {
      const i = spriteToneIndex(0, d, rule)
      expect(i).toBeGreaterThanOrEqual(last)
      last = i
    }
  })
  it('a cast shadow forces the dark tone', () => {
    expect([0, 1, 2, 3].map(spriteShadowed)).toEqual([2, 2, 2, 3])
  })
})

describe('sprite style: quantisation and edges mirror', () => {
  it('snaps to evenly spaced levels and is idempotent', () => {
    expect(quantiseLevels(0.3, 2)).toBe(0)
    expect(quantiseLevels(0.6, 2)).toBe(1)
    expect(quantiseLevels(0.5, 5)).toBeCloseTo(0.5)
    for (const v of [0, 0.13, 0.49, 0.77, 1]) expect(quantiseLevels(quantiseLevels(v, 6), 6)).toBeCloseTo(quantiseLevels(v, 6))
    expect(quantiseLevels(0.37, 1)).toBe(0.37)
  })
  it('silhouette: object next to background, or near side of a depth step', () => {
    expect(isSilhouetteEdge({ object: true, neighbourBackground: true, otherId: true, neighbourFarther: false })).toBe(true)
    expect(isSilhouetteEdge({ object: true, neighbourBackground: false, otherId: true, neighbourFarther: true })).toBe(true)
    expect(isSilhouetteEdge({ object: true, neighbourBackground: false, otherId: true, neighbourFarther: false })).toBe(false)
    expect(isSilhouetteEdge({ object: false, neighbourBackground: true, otherId: true, neighbourFarther: true })).toBe(false)
  })
  it('creases and the top highlight', () => {
    const c = Math.cos((40 * Math.PI) / 180)
    expect(isCrease(0, c, false)).toBe(true)
    expect(isCrease(0.95, c, false)).toBe(false)
    expect(isCrease(0, c, true)).toBe(false)
    expect(isTopHighlight(true, true, false, 0.5, c)).toBe(true)
    expect(isTopHighlight(false, true, false, 0.5, c)).toBe(false)
    expect(isTopHighlight(true, true, true, 0.5, c)).toBe(false)
    expect(isTopNormal(1, 0.85)).toBe(true)
    expect(isTopNormal(0.5, 0.85)).toBe(false)
  })
})
