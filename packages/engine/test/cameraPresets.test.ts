import { describe, expect, it } from 'vitest'
import { CAMERA_PRESETS, type CameraPreset } from '../src/stage/cameraPresets.js'

describe('CAMERA_PRESETS', () => {
  it('front looks down -Z from +Z', () => {
    expect(CAMERA_PRESETS.front.direction).toEqual([0, 0, 1])
  })

  it('top uses -Z as up', () => {
    expect(CAMERA_PRESETS.top.up).toEqual([0, 0, -1])
  })

  it('every direction is a unit vector', () => {
    for (const key of Object.keys(CAMERA_PRESETS) as CameraPreset[]) {
      const [x, y, z] = CAMERA_PRESETS[key].direction
      expect(Math.abs(Math.hypot(x, y, z) - 1)).toBeLessThan(1e-6)
    }
  })
})
