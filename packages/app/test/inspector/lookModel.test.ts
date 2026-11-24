import { describe, expect, it } from 'vitest'
import { defaultObjectFile, resolveLook, type ObjectFile } from '@zee-tool/engine'
import {
  activeMotion,
  applyColor,
  applyMotion,
  applyPartMotion,
  applySpeed,
  applyStyle,
  backgroundFor,
  backgroundOf,
  colorOf,
  lightPresetOf,
  motionChoices,
  styleOf,
  withOptional,
} from '../../src/components/inspector/lookModel'

const cube = (patch: Partial<ObjectFile> = {}): ObjectFile => ({ ...defaultObjectFile('cube', 'Cube', { kind: 'primitive', primitive: 'box' }), ...patch })

describe('styleOf / colorOf', () => {
  it('reads the first preset, the look style for own materials, or custom for modules and graphs', () => {
    expect(styleOf([])).toBe('source')
    expect(styleOf([{ id: 'main', preset: 'toon', params: {} }])).toBe('toon')
    expect(styleOf([], resolveLook({ style: 'illustration' }))).toBe('illustration')
    expect(styleOf([{ id: 'm', module: './x.tsl.js', params: {} }])).toBe('custom')
    expect(colorOf([{ id: 'main', preset: 'toon', params: { color: '#FF0000' } }])).toBe('#ff0000')
    expect(colorOf([])).toBe('auto')
  })
})

describe('applyStyle', () => {
  it('a preset replaces the materials and keeps the colour; source empties them', () => {
    const start = { materials: [{ id: 'body', preset: 'pbr' as const, params: { color: '#112233', roughness: 0.2 } }], look: undefined }
    expect(applyStyle(start, 'toon')).toEqual({ materials: [{ id: 'body', preset: 'toon', params: { color: '#112233' } }], look: undefined })
    expect(applyStyle(start, 'source')).toEqual({ materials: [], look: undefined })
  })

  it('illustration on own colours sets the look (outlines on) and keeps materials empty', () => {
    const next = applyStyle({ materials: [], look: undefined }, 'illustration')
    expect(next.materials).toEqual([])
    expect(next.look?.style).toBe('illustration')
    expect(next.look?.outline.enabled).toBe(true)
    expect(next.look?.shadow).toBe('flat')
  })

  it('leaving illustration for a preset turns the look back to source without outlines', () => {
    const next = applyStyle({ materials: [], look: resolveLook({ style: 'illustration' }) }, 'clay')
    expect(next.materials).toEqual([{ id: 'main', preset: 'clay', params: {} }])
    expect(next.look).toMatchObject({ style: 'source', outline: { enabled: false } })
  })

  it('without the look (scene instances) every style is a material', () => {
    expect(applyStyle({ materials: [], look: undefined }, 'plush', false)).toEqual({ materials: [{ id: 'main', preset: 'plush', params: {} }], look: undefined })
  })
})

describe('applyColor', () => {
  it('sets or clears the preset colour; Own colors returns illustration to the mesh materials', () => {
    const toon = { materials: [{ id: 'main', preset: 'toon' as const, params: { bands: 4 } }], look: undefined }
    expect(applyColor(toon, 'toon', '#ff0000').materials).toEqual([{ id: 'main', preset: 'toon', params: { bands: 4, color: '#ff0000' } }])
    const ill = { materials: [], look: resolveLook({ style: 'illustration' }) }
    const tinted = applyColor(ill, 'illustration', '#00ff00')
    expect(tinted.materials).toEqual([{ id: 'main', preset: 'illustration', params: { color: '#00ff00' } }])
    expect(applyColor(tinted, 'illustration', 'auto').materials).toEqual([])
  })
})

describe('light and background', () => {
  it('names the preset of a light, else custom', () => {
    expect(lightPresetOf({ azimuth: -30, elevation: 62, followCamera: false })).toBe('key-left')
    expect(lightPresetOf({ azimuth: 12, elevation: 62, followCamera: false })).toBe('custom')
  })
  it('backgrounds carry their own dark tone; unknown colours get ink or indigo', () => {
    expect(backgroundFor('auto')).toBe('auto')
    expect(backgroundFor('#FFFFFF')).toEqual({ color: '#ffffff', dark: '#1a1714' })
    expect(backgroundFor('#050505')).toEqual({ color: '#050505', dark: '#222169' })
    expect(backgroundOf(resolveLook({ background: { color: '#F4F1ED', dark: '#1a1714' } }))).toBe('#f4f1ed')
  })
})

describe('motion', () => {
  it('a preset adds its entry and plays it; another replaces it; none stops', () => {
    const spin = applyMotion(cube(), 'spin')
    expect(spin).toEqual({ animations: [{ id: 'spin', source: { kind: 'motion', motion: 'spin' }, speed: 1, loop: true }], activeAnimation: 'spin' })
    const float = applyMotion(cube(spin), 'float')
    expect(float.animations.map((a) => a.id)).toEqual(['float'])
    expect(float.activeAnimation).toBe('float')
    expect(applyMotion(cube(float), 'none')).toEqual({ animations: [], activeAnimation: null })
  })

  it('keeps entries it did not add and reuses an existing one', () => {
    const own = cube({ animations: [{ id: 'twirl', source: { kind: 'motion', motion: 'spin' }, speed: 2, loop: true }], activeAnimation: null })
    expect(applyMotion(own, 'spin')).toEqual({ animations: own.animations, activeAnimation: 'twirl' })
    expect(activeMotion({ animations: own.animations, activeAnimation: 'twirl' })).toBe('spin')
  })

  it('characters also offer loops; speed is clamped; entry/idle off removes motion', () => {
    const hero = { ...cube(), mesh: { kind: 'character', style: 'stylized', params: { height: 0.5, build: 0.5, genderPresentation: 0, headScale: 0.5, legLength: 0.5, shoulderWidth: 0.5 }, skin: '#e8b996', outfit: '#3b5bdb' } } as ObjectFile
    expect(motionChoices(hero)).toContain('walk')
    expect(motionChoices(cube())).not.toContain('walk')
    const spin = applyMotion(cube(), 'spin')
    expect(applySpeed(spin, 9)[0]!.speed).toBe(4)
    expect(applyPartMotion(undefined, 'entry', true)).toEqual({ entry: true, idle: false })
    expect(applyPartMotion({ entry: true, idle: false }, 'entry', false)).toBeUndefined()
    expect('motion' in withOptional(cube({ motion: { entry: true, idle: true } }), { motion: undefined })).toBe(false)
  })
})
