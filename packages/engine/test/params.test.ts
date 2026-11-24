import { describe, expect, it } from 'vitest'
import { SHADER_PRESETS } from '../src/schema/material.js'
import {
  BUILTIN_TEXTURES,
  PRESET_LABELS,
  PRESET_PARAMS,
  resolveParams,
  validateParamDefs,
  type ParamDef,
} from '../src/shaders/params.js'

const defs: ParamDef[] = [
  { key: 'n', label: 'N', type: 'number', default: 0.5, min: 0, max: 1 },
  { key: 'i', label: 'I', type: 'number', default: 3, min: 2, max: 8, integer: true },
  { key: 'c', label: 'C', type: 'color', default: '#112233' },
  { key: 'b', label: 'B', type: 'boolean', default: true },
  { key: 't', label: 'T', type: 'texture', default: 'builtin:matcaps/clay.png' },
]

describe('resolveParams', () => {
  it('uses defaults for missing keys without warnings', () => {
    const r = resolveParams(defs, {})
    expect(r.values).toEqual({ n: 0.5, i: 3, c: '#112233', b: true, t: 'builtin:matcaps/clay.png' })
    expect(r.warnings).toEqual([])
  })

  it('falls back to the default on a wrong type', () => {
    const r = resolveParams(defs, { n: 'high', b: 1, t: '' })
    expect(r.values.n).toBe(0.5)
    expect(r.values.b).toBe(true)
    expect(r.values.t).toBe('builtin:matcaps/clay.png')
    expect(r.warnings).toEqual([
      'n: expected number, using default',
      'b: expected boolean, using default',
      't: expected texture, using default',
    ])
  })

  it('clamps numbers outside the range', () => {
    const r = resolveParams(defs, { n: 5, i: 50 })
    expect(r.values.n).toBe(1)
    expect(r.values.i).toBe(8)
    expect(r.warnings).toEqual(['n: 5 is outside 0–1, clamped to 1', 'i: 50 is outside 2–8, clamped to 8'])
  })

  it('rounds integers silently when in range', () => {
    expect(resolveParams(defs, { i: 4 })).toEqual({
      values: expect.objectContaining({ i: 4 }),
      warnings: [],
    })
    const r = resolveParams(defs, { i: 4.6 })
    expect(r.values.i).toBe(5)
  })

  it('rejects non-#rrggbb colors', () => {
    const r = resolveParams(defs, { c: 'red' })
    expect(r.values.c).toBe('#112233')
    expect(r.warnings).toEqual(['c: "red" is not a #rrggbb color, using default'])
    expect(resolveParams(defs, { c: '#ABCDEF' }).warnings).toEqual([])
  })

  it('drops unknown keys with a warning', () => {
    const r = resolveParams(defs, { zzz: 1 })
    expect(r.values).not.toHaveProperty('zzz')
    expect(r.warnings).toEqual(['zzz: unknown parameter, ignored'])
  })
})

describe('PRESET_PARAMS', () => {
  it('covers every preset with a label', () => {
    for (const p of SHADER_PRESETS) {
      expect(PRESET_LABELS[p]).toBeTruthy()
      expect(PRESET_PARAMS[p].length).toBeGreaterThan(0)
    }
    expect(PRESET_LABELS).toEqual({
      pbr: 'PBR',
      toon: 'Toon',
      pixel: 'Pixel',
      matcap: 'Matcap',
      clay: 'Clay',
      glass: 'Glass',
      illustration: 'Illustration',
      plush: 'Plush',
    })
  })

  it('every default resolves with zero warnings', () => {
    for (const p of SHADER_PRESETS) {
      const r = resolveParams(PRESET_PARAMS[p], {})
      expect(r.warnings).toEqual([])
      expect(Object.keys(r.values)).toEqual(PRESET_PARAMS[p].map((d) => d.key))
    }
  })

  it('lists the built-in textures', () => {
    expect(BUILTIN_TEXTURES.map((t) => t.ref)).toEqual([
      'builtin:matcaps/clay.png',
      'builtin:matcaps/studio.png',
      'builtin:matcaps/chrome.png',
    ])
  })
})

describe('validateParamDefs', () => {
  it('accepts valid defs', () => {
    expect(validateParamDefs(defs)).toEqual(defs)
  })
  it('rejects a def missing label and default with an indexed message', () => {
    expect(() => validateParamDefs([{ key: 'x', type: 'number' }])).toThrow(/^0\./)
  })
  it('rejects non-arrays', () => {
    expect(() => validateParamDefs({})).toThrow()
  })
})
