import { describe, expect, it } from 'vitest'
import type { MaterialPresetDef } from '@zee-tool/engine'
import { bannerMessages, materialsOfPreset, matchMaterialPreset } from '../src/extend/presets'

const red: MaterialPresetDef = { id: 'red-clay', label: 'Red clay', base: 'clay', params: { color: '#C0392B', rough: 0.4 } }
const plain: MaterialPresetDef = { id: 'plain', label: 'Plain', base: 'toon', params: {} }

describe('materialsOfPreset', () => {
  it('writes the base preset with a copy of the params under id main', () => {
    const m = materialsOfPreset(red)
    expect(m).toEqual([{ id: 'main', preset: 'clay', params: { color: '#C0392B', rough: 0.4 } }])
    expect((m[0] as { params: object }).params).not.toBe(red.params)
  })
})

describe('matchMaterialPreset', () => {
  it('matches when the single material equals base + params, ignoring key order and color case', () => {
    expect(matchMaterialPreset([{ id: 'main', preset: 'clay', params: { rough: 0.4, color: '#c0392b' } }], [plain, red])).toBe(red)
  })
  it('does not match another base, other params, extra materials or modules', () => {
    expect(matchMaterialPreset([{ id: 'main', preset: 'toon', params: red.params }], [red])).toBeNull()
    expect(matchMaterialPreset([{ id: 'main', preset: 'clay', params: { color: '#c0392b' } }], [red])).toBeNull()
    expect(matchMaterialPreset([{ id: 'main', preset: 'clay', params: red.params }, { id: 'b', preset: 'pbr', params: {} }], [red])).toBeNull()
    expect(matchMaterialPreset([{ id: 'main', module: './x.tsl.js', params: {} }], [red])).toBeNull()
    expect(matchMaterialPreset([], [red])).toBeNull()
  })
  it('never matches a preset without params (that is the built-in)', () => {
    expect(matchMaterialPreset([{ id: 'main', preset: 'toon', params: {} }], [plain])).toBeNull()
  })
})

describe('bannerMessages', () => {
  it('prefixes the error and each problem', () => {
    expect(bannerMessages({ config: {}, problems: ['a', 'b'], error: 'boom' })).toEqual([
      'zee.config.ts: boom',
      'zee.config.ts: a',
      'zee.config.ts: b',
    ])
    expect(bannerMessages({ config: {}, problems: [], error: null })).toEqual([])
    expect(bannerMessages(null)).toEqual([])
  })
})
