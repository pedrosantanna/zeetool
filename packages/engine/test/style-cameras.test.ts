import { describe, expect, it } from 'vitest'
import type { Vec3 } from '../src/schema/common.js'
import { boxCorners, CAMERA_PRESET_IDS, CAMERA_PRESETS, cameraFromPreset, frameCamera, getCameraPreset, TRUE_ISO_ELEVATION, ORTHO_FOV, type FramedCamera } from '../src/styles/cameras.js'

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a)
  return [a[0] / l, a[1] / l, a[2] / l]
}

/** Projects points to normalised device coordinates (-1..1) the way the Stage does for both projections. */
function project(cam: FramedCamera, points: Vec3[], aspect = 1): [number, number][] {
  const back = norm(sub(cam.position, cam.target))
  const right = norm(cross([0, 1, 0], back))
  const up = cross(back, right)
  const dist = Math.hypot(...sub(cam.position, cam.target))
  const tanY = Math.tan((cam.fov * Math.PI) / 360)
  return points.map((p) => {
    const v = sub(p, cam.position)
    const depth = cam.projection === 'orthographic' ? dist : -dot(v, back)
    return [dot(v, right) / depth / (tanY * aspect), dot(v, up) / depth / tanY]
  })
}

const UNIT: { min: Vec3; max: Vec3 } = { min: [-0.5, 0, -0.5], max: [0.5, 1, 0.5] }
const TALL: { min: Vec3; max: Vec3 } = { min: [-0.3, 0, -0.2], max: [0.3, 1.8, 0.2] }

describe('camera presets', () => {
  it('lists every preset with consistent data', () => {
    for (const id of CAMERA_PRESET_IDS) {
      const p = CAMERA_PRESETS[id]
      expect(p.id).toBe(id)
      expect(p.label.length).toBeGreaterThan(0)
      expect(p.description.length).toBeGreaterThan(0)
      if (p.projection === 'perspective') expect(p.focalLength, id).toBeGreaterThan(0)
      expect(p.margin).toBeGreaterThan(0)
      expect(p.aim).toBeGreaterThanOrEqual(0)
      expect(p.aim).toBeLessThanOrEqual(1)
    }
    expect(getCameraPreset('iso')).toBe(CAMERA_PRESETS.iso)
    expect(getCameraPreset('nope')).toBeUndefined()
  })

  it('frames a box inside the frame with the margin, centred, for every preset and two aspects', () => {
    for (const id of CAMERA_PRESET_IDS) {
      for (const bounds of [UNIT, TALL]) {
        for (const aspect of [1, 16 / 9]) {
          const cam = cameraFromPreset(id, bounds, aspect)
          const ndc = project(cam, boxCorners(bounds.min, bounds.max), aspect)
          const xs = ndc.map((p) => p[0])
          const ys = ndc.map((p) => p[1])
          const limit = 1 / (1 + CAMERA_PRESETS[id].margin * 2) + 1e-3
          expect(Math.max(...xs.map(Math.abs)), `${id} x`).toBeLessThanOrEqual(limit)
          expect(Math.max(...ys.map(Math.abs)), `${id} y`).toBeLessThanOrEqual(limit)
          // Tight on at least one axis, and centred on both.
          expect(Math.max(...xs.map(Math.abs), ...ys.map(Math.abs)), `${id} tight`).toBeGreaterThan(limit - 0.02)
          expect(Math.abs(Math.min(...xs) + Math.max(...xs)), `${id} centred x`).toBeLessThan(0.02)
          expect(Math.abs(Math.min(...ys) + Math.max(...ys)), `${id} centred y`).toBeLessThan(0.02)
          expect(cam.projection).toBe(CAMERA_PRESETS[id].projection)
          if (cam.projection === 'orthographic') expect(cam.fov).toBe(ORTHO_FOV)
        }
      }
    }
  })

  it('iso shows the three axes 120 degrees apart and equally long', () => {
    expect(TRUE_ISO_ELEVATION).toBeCloseTo(35.264, 3)
    const cam = cameraFromPreset('iso', UNIT)
    const [o, x, y, z] = project(cam, [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]]) as [[number, number], [number, number], [number, number], [number, number]]
    const axis = (p: [number, number]) => [p[0] - o[0], p[1] - o[1]] as [number, number]
    const [ax, ay, az] = [axis(x), axis(y), axis(z)]
    const len = (v: [number, number]) => Math.hypot(v[0], v[1])
    const angle = (a: [number, number], b: [number, number]) => (Math.acos((a[0] * b[0] + a[1] * b[1]) / (len(a) * len(b))) * 180) / Math.PI
    expect(len(ax)).toBeCloseTo(len(ay), 2)
    expect(len(ax)).toBeCloseTo(len(az), 2)
    expect(angle(ax, ay)).toBeCloseTo(120, 0)
    expect(angle(ay, az)).toBeCloseTo(120, 0)
    expect(angle(ax, az)).toBeCloseTo(120, 0)
  })

  it('a low camera sits below the middle of the subject and looks up; front is level', () => {
    const low = cameraFromPreset('low-wide', TALL)
    expect(low.position[1]).toBeLessThan(low.target[1])
    const front = cameraFromPreset('front', TALL)
    expect(front.position[1]).toBeCloseTo(front.target[1], 3)
    expect(front.position[0]).toBeCloseTo(front.target[0], 3)
  })

  it('frames arbitrary points for a view taken from fit data and survives no points', () => {
    const cam = frameCamera({ projection: 'perspective', azimuth: 30, elevation: 20, focalLength: 85, margin: 0.2 }, [[2, 0, 0], [-2, 0, 0], [0, 1, 0]])
    const ndc = project(cam, [[2, 0, 0], [-2, 0, 0], [0, 1, 0]])
    expect(Math.max(...ndc.flat().map(Math.abs))).toBeLessThanOrEqual(1 / 1.4 + 1e-3)
    expect(frameCamera({ projection: 'orthographic', azimuth: 0, elevation: 0 }, []).target).toEqual([0, 0, 0])
  })
})
