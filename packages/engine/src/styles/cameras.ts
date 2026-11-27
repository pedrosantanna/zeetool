// Node-safe: named camera presets for a design system (isometric, flat frontal, low wide angle, portrait…) and the
// framing maths that turns one into a scene camera around given bounds. The style sheet, `system.json` cameras and
// the style fit data use them; nothing here touches three.js.
import type { Vec3 } from '../schema/common.js'
import { focalToFov } from './fit/types.js'

export const CAMERA_PRESET_IDS = ['iso', 'iso-pixel', 'front', 'three-quarter', 'low-wide', 'portrait', 'catalogue'] as const
export type CameraPresetId = (typeof CAMERA_PRESET_IDS)[number]

export interface CameraPreset {
  id: CameraPresetId
  label: string
  /** One line: what it is for. */
  description: string
  projection: 'perspective' | 'orthographic'
  /** Degrees around +Y (0 looks from +Z, 45 from +X+Z). */
  azimuth: number
  /** Degrees above the ground; negative looks up from below the target. */
  elevation: number
  /** 35 mm-equivalent focal length (perspective only). */
  focalLength?: number
  /** Free space around the subject as a fraction of the frame. */
  margin: number
  /**
   * Where the camera aims, as a fraction of the subject's height (0 its base, 1 its top). The framing still keeps the
   * whole subject in view; this tilts the view (a low camera aims high).
   */
  aim: number
  /** Depth of field for looks that have it: aperture as a fraction of the subject size that stays sharp (smaller = blurrier). */
  depthOfField?: { sharp: number }
}

/** The true isometric elevation: atan(1/√2). */
export const TRUE_ISO_ELEVATION = (Math.atan(Math.SQRT1_2) * 180) / Math.PI

export const CAMERA_PRESETS: Readonly<Record<CameraPresetId, CameraPreset>> = Object.freeze({
  iso: { id: 'iso', label: 'Isometric', description: 'Orthographic true isometric: the three axes at 120 degrees. Dioramas, product sets, line illustration.', projection: 'orthographic', azimuth: 45, elevation: Math.round(TRUE_ISO_ELEVATION * 1000) / 1000, margin: 0.1, aim: 0.5 },
  'iso-pixel': { id: 'iso-pixel', label: 'Pixel isometric', description: 'Orthographic at 30 degrees: the two-to-one line of pixel art.', projection: 'orthographic', azimuth: 45, elevation: 30, margin: 0.1, aim: 0.5 },
  front: { id: 'front', label: 'Flat front', description: 'Orthographic from the front at eye level: flat vector figures, icons, elevation drawings.', projection: 'orthographic', azimuth: 0, elevation: 0, margin: 0.1, aim: 0.5 },
  'three-quarter': { id: 'three-quarter', label: 'Three-quarter', description: 'A 50 mm view from slightly above, turned 30 degrees: the neutral product and character view.', projection: 'perspective', azimuth: 30, elevation: 18, focalLength: 50, margin: 0.12, aim: 0.5 },
  'low-wide': { id: 'low-wide', label: 'Low wide angle', description: 'A 24 mm lens near the ground looking up: figures that tower, big feet in front.', projection: 'perspective', azimuth: 25, elevation: -12, focalLength: 24, margin: 0.06, aim: 0.6 },
  portrait: { id: 'portrait', label: 'Portrait', description: 'An 85 mm lens at eye level with a shallow depth of field: busts and character close-ups.', projection: 'perspective', azimuth: -25, elevation: 2, focalLength: 85, margin: 0.08, aim: 0.55, depthOfField: { sharp: 0.6 } },
  catalogue: { id: 'catalogue', label: 'Catalogue', description: 'A long lens from 40 degrees above: sets of props laid out on a floor.', projection: 'perspective', azimuth: 20, elevation: 40, focalLength: 100, margin: 0.08, aim: 0.5 },
})

/** The preset of an id, or undefined. */
export function getCameraPreset(id: string): CameraPreset | undefined {
  return (CAMERA_PRESET_IDS as readonly string[]).includes(id) ? CAMERA_PRESETS[id as CameraPresetId] : undefined
}

/** A view to frame with: a preset, or the same fields from anywhere else (a style's fit data). */
export interface CameraView {
  projection: 'perspective' | 'orthographic'
  azimuth: number
  elevation: number
  focalLength?: number
  /** Vertical field of view in degrees; overrides `focalLength`. Orthographic views use it with the distance for their size. */
  fov?: number
  margin?: number
  aim?: number
}

/** The scene camera object of a scene file. */
export interface FramedCamera {
  projection: 'perspective' | 'orthographic'
  fov: number
  position: Vec3
  target: Vec3
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const normalize = (a: Vec3): Vec3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4

/** Fov used for orthographic views: the Stage sizes an orthographic frustum from the fov and the camera distance. */
export const ORTHO_FOV = 30

/** The eight corners of a box. */
export function boxCorners(min: Vec3, max: Vec3): Vec3[] {
  const out: Vec3[] = []
  for (const x of [min[0], max[0]]) for (const y of [min[1], max[1]]) for (const z of [min[2], max[2]]) out.push([x, y, z])
  return out
}

/**
 * A scene camera looking along `view` that keeps every point in the frame with `margin` to spare and centres them.
 * `aspect` is width / height of the output. Works for both projections (an orthographic view keeps `ORTHO_FOV` and
 * sizes itself by distance, as the Stage does).
 */
export function frameCamera(view: CameraView, points: readonly Vec3[], aspect = 1): FramedCamera {
  const ortho = view.projection === 'orthographic'
  const fov = ortho ? ORTHO_FOV : (view.fov ?? (view.focalLength ? focalToFov(view.focalLength) : 30))
  const margin = view.margin ?? 0.1
  const tanY = Math.tan((fov * Math.PI) / 360)
  const tanX = tanY * aspect
  const az = (view.azimuth * Math.PI) / 180
  const el = (Math.max(-89, Math.min(89, view.elevation)) * Math.PI) / 180
  const dir: Vec3 = [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)] // target → camera
  const right = normalize(cross([0, 1, 0], dir))
  const up = cross(dir, right)
  if (points.length === 0) return { projection: view.projection, fov: round4(fov), position: [round4(dir[0] * 5), round4(dir[1] * 5), round4(dir[2] * 5)], target: [0, 0, 0] }
  let lowY = Infinity
  let highY = -Infinity
  const centre: Vec3 = [0, 0, 0]
  for (const p of points) {
    lowY = Math.min(lowY, p[1])
    highY = Math.max(highY, p[1])
    for (let i = 0; i < 3; i++) centre[i]! += p[i]! / points.length
  }
  let target: Vec3 = [centre[0], lowY + (highY - lowY) * (view.aim ?? 0.5), centre[2]]
  // Extent of the points as tangents of the half angles (perspective) or as world units over the distance (orthographic).
  const extents = (dist: number, t: Vec3) => {
    const cam: Vec3 = [t[0] + dir[0] * dist, t[1] + dir[1] * dist, t[2] + dir[2] * dist]
    let minX = Infinity
    let maxX = -Infinity
    let minY = Infinity
    let maxY = -Infinity
    let near = Infinity
    for (const p of points) {
      const v = sub(p, cam)
      const depth = -dot(v, dir)
      near = Math.min(near, depth)
      const d = ortho ? dist : Math.max(depth, 1e-4)
      const x = dot(v, right) / d
      const y = dot(v, up) / d
      minX = Math.min(minX, x)
      maxX = Math.max(maxX, x)
      minY = Math.min(minY, y)
      maxY = Math.max(maxY, y)
    }
    return { minX, maxX, minY, maxY, near }
  }
  const fits = (dist: number, t: Vec3): boolean => {
    const e = extents(dist, t)
    if (!ortho && e.near <= 1e-3) return false
    const k = 1 + margin * 2
    return Math.max(Math.abs(e.minX), Math.abs(e.maxX)) * k <= tanX && Math.max(Math.abs(e.minY), Math.abs(e.maxY)) * k <= tanY
  }
  let size = 0
  for (const p of points) size = Math.max(size, Math.hypot(...sub(p, centre)))
  size = Math.max(size, 1e-3)
  let dist = size * 4
  for (let pass = 0; pass < 6; pass++) {
    let lo = size * 0.05
    let hi = size * 400
    for (let i = 0; i < 48; i++) {
      const mid = (lo + hi) / 2
      if (fits(mid, target)) hi = mid
      else lo = mid
    }
    dist = hi
    // Centre the points in the frame by sliding the target in the view plane, then fit the distance again.
    const e = extents(dist, target)
    const cx = ((e.minX + e.maxX) / 2) * dist
    const cy = ((e.minY + e.maxY) / 2) * dist
    if (Math.abs(cx) + Math.abs(cy) < size * 1e-4) break
    target = [target[0] + right[0] * cx + up[0] * cy, target[1] + right[1] * cx + up[1] * cy, target[2] + right[2] * cx + up[2] * cy]
  }
  return {
    projection: view.projection,
    fov: round4(fov),
    position: [round4(target[0] + dir[0] * dist), round4(target[1] + dir[1] * dist), round4(target[2] + dir[2] * dist)],
    target: [round4(target[0]), round4(target[1]), round4(target[2])],
  }
}

/** The scene camera of a preset around a bounding box. */
export function cameraFromPreset(id: CameraPresetId, bounds: { min: Vec3; max: Vec3 }, aspect = 1): FramedCamera {
  return frameCamera(CAMERA_PRESETS[id], boxCorners(bounds.min, bounds.max), aspect)
}
