import { describe, expect, it } from 'vitest'
import { getRenderPreset } from '../src/render/presets.js'
import { renderBackingSize } from '../src/render/renderImage.js'

function backing(id: string) {
  const preset = getRenderPreset(id)
  if (!preset) throw new Error(`missing preset ${id}`)
  return renderBackingSize(preset)
}

describe('renderBackingSize', () => {
  it('doubles an instagram post', () => {
    expect(backing('instagram-post')).toEqual({ width: 2160, height: 2160, supersample: 2 })
  })
  it('keeps uhd at 2x', () => {
    expect(backing('uhd')).toEqual({ width: 7680, height: 4320, supersample: 2 })
  })
  it('uses 4x for the app icon', () => {
    expect(backing('app-icon')).toEqual({ width: 4096, height: 4096, supersample: 4 })
  })
  it('reduces supersample to stay within the maximum dimension', () => {
    const preset = { ...getRenderPreset('uhd')!, width: 4096, height: 2160, supersample: 4 as const }
    expect(renderBackingSize(preset)).toEqual({ width: 8192, height: 4320, supersample: 2 })
  })
})
