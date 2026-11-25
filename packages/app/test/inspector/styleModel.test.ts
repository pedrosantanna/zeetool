import { describe, expect, it } from 'vitest'
import { STYLE_DEFS, resolveLook } from '@zee-tool/engine'
import { FAKE } from './fakeStyle'
import { assignParams, groupTitle, isModified, paramGroups, primaryParams, resetStyle, selectStyle, shortLabel, styleIdOf } from '../../src/components/inspector/styleModel'

describe('styleIdOf', () => {
  it('reads the catalog id; plush reads as felt; no look is source', () => {
    expect(styleIdOf(undefined)).toBe('source')
    expect(styleIdOf(resolveLook({ style: 'plush' }))).toBe('felt')
    expect(styleIdOf(resolveLook({ style: 'toon' }))).toBe('toon')
  })
})

describe('selectStyle', () => {
  it('writes only the style and drops the params of the previous one', () => {
    const before = assignParams(resolveLook({ style: 'toon' }), FAKE, { 'material.strength': 0.9 })
    expect(before.params).toEqual({ 'material.strength': 0.9 })
    const next = selectStyle(before, 'clay')
    expect(next.style).toBe('clay')
    expect(next.params).toBeUndefined()
  })
})

describe('assignParams', () => {
  const start = resolveLook({ style: 'toon' })

  it('writes a changed value and removes the key when it returns to the default', () => {
    const a = assignParams(start, FAKE, { 'material.strength': 0.8 })
    expect(a.params).toEqual({ 'material.strength': 0.8 })
    const b = assignParams(a, FAKE, { 'material.strength': 0.5 })
    expect(b.params).toBeUndefined()
  })

  it('compares colours without case and keeps only differing values', () => {
    const a = assignParams(start, FAKE, { 'material.tint': '#FF0000', 'material.strength': 0.7 })
    expect(a.params).toEqual({ 'material.strength': 0.7 })
  })

  it('resets (undefined) a parameter, a group and the whole style', () => {
    const edited = assignParams(start, FAKE, { 'material.strength': 0.8, 'material.depth': 5, 'shadow.type': 'soft' })
    expect(assignParams(edited, FAKE, { 'material.strength': undefined }).params).toEqual({ 'material.depth': 5, 'shadow.type': 'soft' })
    expect(resetStyle(edited, FAKE).params).toBeUndefined()
  })

  it('keeps a default as an explicit entry while a legacy look field would override it', () => {
    // look.shadow 'contact' differs from the generic default, so it drives shadow.type until the param says otherwise.
    const legacy = resolveLook({ style: 'toon', shadow: 'contact' })
    const back = assignParams(legacy, FAKE, { 'shadow.type': 'flat' })
    expect(back.params).toEqual({ 'shadow.type': 'flat' })
    expect(isModified(FAKE, legacy, FAKE.params.find((p) => p.group === 'shadow' && p.key === 'type')!)).toBe(true)
  })
})

describe('groups', () => {
  it('orders Material, lights, Shadow, then post passes, regardless of definition order', () => {
    expect(paramGroups(FAKE).map((g) => g.group)).toEqual(['material', 'light:key', 'shadow', 'post:grain'])
  })

  it('titles lights by their label and posts by id; toggles leave the body; primaries lead', () => {
    expect(groupTitle(FAKE, 'light:key')).toBe('Key light')
    expect(groupTitle(FAKE, 'post:grain')).toBe('Grain')
    const post = paramGroups(FAKE).find((g) => g.group === 'post:grain')!
    expect(post.toggle?.key).toBe('on')
    expect(post.body.map((p) => p.key)).toEqual(['amount'])
    expect(primaryParams(FAKE).map((p) => p.key)).toEqual(['strength'])
    expect(paramGroups(FAKE).find((g) => g.group === 'material')!.body.map((p) => p.key)).toEqual(['tint', 'depth'])
    expect(shortLabel(FAKE.params.find((p) => p.key === 'intensity')!, 'Key light')).toBe('Intensity')
    expect(shortLabel({ ...FAKE.params[0]!, label: 'Grain amount' }, 'Grain')).toBe('Amount')
  })

  it('every real catalog entry groups without losing a parameter', () => {
    for (const def of STYLE_DEFS) {
      const grouped = paramGroups(def).flatMap((g) => g.params)
      expect(grouped.length).toBe(def.params.length)
    }
  })
})
