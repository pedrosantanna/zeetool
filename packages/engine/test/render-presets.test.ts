import { describe, expect, it } from 'vitest'
import {
  MAX_RENDER_DIMENSION,
  RENDER_PRESETS,
  effectiveSupersample,
  getRenderPreset,
  imageMimeType,
  renderFileName,
  validateRenderPreset,
  type RenderPreset,
} from '../src/render/presets.js'

describe('RENDER_PRESETS', () => {
  it('lists ten presets with unique ids in order', () => {
    expect(RENDER_PRESETS.map((p) => p.id)).toEqual([
      'instagram-post',
      'instagram-portrait',
      'instagram-story',
      'x-post',
      'linkedin-post',
      'hd',
      'uhd',
      'appstore-6.9',
      'app-icon',
      'sticker',
    ])
    expect(new Set(RENDER_PRESETS.map((p) => p.id)).size).toBe(10)
  })

  it('every built-in validates with zero problems', () => {
    for (const p of RENDER_PRESETS) expect(validateRenderPreset(p)).toEqual([])
  })

  it('getRenderPreset returns a copy that cannot mutate the built-in', () => {
    const copy = getRenderPreset('hd')
    expect(copy).toMatchObject({ id: 'hd', width: 1920, height: 1080 })
    copy!.width = 1
    expect(getRenderPreset('hd')!.width).toBe(1920)
    expect(getRenderPreset('nope')).toBeUndefined()
  })
})

describe('effectiveSupersample', () => {
  it('uhd is 2 at 3840 wide', () => {
    expect(effectiveSupersample(getRenderPreset('uhd')!)).toBe(2)
    expect(effectiveSupersample({ width: 3840, height: 2160, supersample: 4 })).toBe(2)
  })

  it('falls back to 1 when even 2 exceeds the max dimension', () => {
    expect(effectiveSupersample({ width: 8192, height: 8192, supersample: 4 })).toBe(1)
  })

  it('app-icon keeps 4', () => {
    expect(effectiveSupersample(getRenderPreset('app-icon')!)).toBe(4)
  })

  it('max dimension constant is 8192', () => {
    expect(MAX_RENDER_DIMENSION).toBe(8192)
  })
})

describe('validateRenderPreset', () => {
  it('reports every problem for a 10x10 transparent jpg with quality 2', () => {
    const bad: RenderPreset = {
      id: 'bad',
      label: 'Bad',
      group: 'social',
      width: 10,
      height: 10,
      format: 'jpg',
      transparent: true,
      supersample: 1,
      quality: 2,
    }
    expect(validateRenderPreset(bad)).toEqual([
      'width must be an integer between 16 and 8192',
      'height must be an integer between 16 and 8192',
      'jpg cannot be transparent',
      'quality must be between 0 and 1',
    ])
  })
})

describe('renderFileName and imageMimeType', () => {
  it('builds the file name', () => {
    expect(renderFileName('hero', 'app-icon', 'png')).toBe('hero-app-icon.png')
  })

  it('maps formats to mime types', () => {
    expect(imageMimeType('png')).toBe('image/png')
    expect(imageMimeType('webp')).toBe('image/webp')
    expect(imageMimeType('jpg')).toBe('image/jpeg')
  })
})
