import { describe, expect, it } from 'vitest'
import { defineZeeConfig, validateZeeConfig } from '../src/extend/config.js'

const render = { id: 'banner', label: 'Banner', group: 'social', width: 1500, height: 500, format: 'png', transparent: false, supersample: 2 }
const video = { id: 'tall', label: 'Tall', group: 'social', width: 720, height: 1280, fps: 30, container: 'mp4', codec: 'avc', bitrateMbps: 8 }

describe('defineZeeConfig', () => {
  it('returns its argument', () => {
    const c = { budgets: { maxTriangles: 10 } }
    expect(defineZeeConfig(c)).toBe(c)
  })
})

describe('validateZeeConfig', () => {
  it('accepts a good config', () => {
    const input = {
      presets: {
        materials: [{ id: 'red-clay', label: 'Red clay', base: 'clay', params: { color: '#ff0000', rough: 0.5, flag: true } }],
        render: [render],
        video: [video],
      },
      budgets: { maxTriangles: 1000, maxTexture: 2048 },
    }
    const r = validateZeeConfig(input)
    expect(r.problems).toEqual([])
    expect(r.config.presets?.materials?.[0]?.base).toBe('clay')
    expect(r.config.presets?.render).toHaveLength(1)
    expect(r.config.presets?.video).toHaveLength(1)
    expect(r.config.budgets).toEqual({ maxTriangles: 1000, maxTexture: 2048 })
  })

  it('treats an empty object, undefined and null as an empty config', () => {
    for (const input of [{}, undefined, null]) expect(validateZeeConfig(input)).toEqual({ config: {}, problems: [] })
  })

  it('reports unknown keys without throwing', () => {
    const r = validateZeeConfig({ colour: 1, presets: { sounds: [] }, budgets: { maxPolys: 3 } })
    expect(r.problems).toEqual(
      expect.arrayContaining([
        expect.stringContaining('unknown key "colour"'),
        expect.stringContaining('unknown key "presets.sounds"'),
        expect.stringContaining('unknown key "budgets.maxPolys"'),
      ]),
    )
    expect(r.config).toEqual({})
  })

  it('reports planned keys (panels, lighting) as unknown', () => {
    const r = validateZeeConfig({ panels: [], presets: { lighting: [] } })
    expect(r.problems.length).toBe(2)
  })

  it('reports wrong types and keeps the valid parts', () => {
    const r = validateZeeConfig({
      presets: { materials: 'nope', render: [render, 5] },
      budgets: { maxTriangles: -1, maxTexture: 2048 },
    })
    expect(r.problems.some((p) => p.includes('presets.materials'))).toBe(true)
    expect(r.problems.some((p) => p.includes('presets.render[1]'))).toBe(true)
    expect(r.problems.some((p) => p.includes('budgets.maxTriangles'))).toBe(true)
    expect(r.config.presets?.render?.map((p) => p.id)).toEqual(['banner'])
    expect(r.config.budgets).toEqual({ maxTexture: 2048 })
  })

  it('reports a non-object config', () => {
    expect(validateZeeConfig('x').problems).toEqual([expect.stringContaining('must be an object')])
    expect(validateZeeConfig([]).problems).toHaveLength(1)
  })

  it('skips invalid material presets', () => {
    const r = validateZeeConfig({
      presets: {
        materials: [
          { id: 'a', label: 'A', base: 'unknown', params: {} },
          { id: 'b', label: 'B', base: 'toon', params: { x: { nested: 1 } } },
          { id: 'c', label: 'C', base: 'toon', params: {} },
        ],
      },
    })
    expect(r.config.presets?.materials?.map((m) => m.id)).toEqual(['c'])
    expect(r.problems).toHaveLength(2)
  })

  it('skips render presets that fail validateRenderPreset and video presets with bad shapes', () => {
    const r = validateZeeConfig({
      presets: {
        render: [{ ...render, width: 3 }, { ...render, id: 'jpgt', format: 'jpg', transparent: true }, render],
        video: [{ ...video, fps: 25 }, video],
      },
    })
    expect(r.config.presets?.render?.map((p) => p.id)).toEqual(['banner'])
    expect(r.config.presets?.video?.map((p) => p.id)).toEqual(['tall'])
    expect(r.problems.some((p) => p.includes('presets.render[0]') && p.includes('width'))).toBe(true)
    expect(r.problems.some((p) => p.includes('presets.video[0]'))).toBe(true)
  })

  it('skips presets whose id repeats a built-in or an earlier entry', () => {
    const r = validateZeeConfig({ presets: { render: [{ ...render, id: 'hd' }, render, render], video: [{ ...video, id: 'reel' }] } })
    expect(r.config.presets?.render?.map((p) => p.id)).toEqual(['banner'])
    expect(r.config.presets?.video).toBeUndefined()
    expect(r.problems).toHaveLength(3)
  })
})
