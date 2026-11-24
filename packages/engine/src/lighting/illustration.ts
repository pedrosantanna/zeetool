// Node-safe math of the illustration look: key light direction, the isometric camera, flat shadow
// projection and the background-derived tones. No three import, so the engine root can export it.
import type { Vec3 } from '../schema/common.js'

/** Defaults of the reference illustrations. */
export const ILLUSTRATION_SHADE = 0.56
export const ILLUSTRATION_K = 0.36
/** Pull of the cast shadow toward the dark tone. */
export const ILLUSTRATION_KS = 0.5
export const ILLUSTRATION_TINT = 0.5

/** True isometric camera: elevation atan(1/√2) ≈ 35.264°, azimuth 45°. */
export const ISO_ELEVATION = (Math.atan(1 / Math.SQRT2) * 180) / Math.PI
export const ISO_AZIMUTH = 45

const rad = (d: number) => (d * Math.PI) / 180

/**
 * Unit vector toward the light (or camera) for an azimuth around +Y and an elevation above the ground,
 * in degrees: azimuth 0 points to +Z, 90 to +X.
 */
export function directionFromAngles(azimuth: number, elevation: number): Vec3 {
  const a = rad(azimuth)
  const e = rad(elevation)
  return [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)]
}

/** Light direction of the look: `followCamera` keeps the angle relative to a camera at `cameraAzimuth`. */
export function lightDirection(light: { azimuth: number; elevation: number; followCamera?: boolean }, cameraAzimuth = ISO_AZIMUTH): Vec3 {
  const az = light.followCamera ? light.azimuth + (cameraAzimuth - ISO_AZIMUTH) : light.azimuth
  return directionFromAngles(az, light.elevation)
}

/** Azimuth in degrees of a direction (x, z) from the orbit target to the camera. */
export function azimuthOf(x: number, z: number): number {
  return (Math.atan2(x, z) * 180) / Math.PI
}

/** Unit direction from the target to a true isometric camera. */
export function isoDirection(): Vec3 {
  return directionFromAngles(ISO_AZIMUTH, ISO_ELEVATION)
}

/**
 * Row-major 4×4 matrix projecting world points along the light `l` onto the plane y = `groundY`
 * (apply after the mesh's world matrix). `l` points toward the light and must have l.y > 0.
 */
export function shadowProjection(l: Vec3, groundY: number): number[] {
  const ly = Math.max(l[1], 1e-3)
  const kx = l[0] / ly
  const kz = l[2] / ly
  return [1, -kx, 0, groundY * kx, 0, 0, 0, groundY, 0, -kz, 1, groundY * kz, 0, 0, 0, 1]
}

/** sRGB #rrggbb → linear RGB 0..1 (the space three's Color uses with color management on). */
export function hexToLinear(color: string): Vec3 {
  const ch = (i: number) => {
    const c = parseInt(color.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return [ch(1), ch(3), ch(5)]
}

const mix3 = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const mul3 = (a: Vec3, b: Vec3): Vec3 => [a[0] * b[0], a[1] * b[1], a[2] * b[2]]
const scale3 = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s]

export interface IllustrationTones {
  /** Background hue at full brightness (linear), which materials mix toward white by their `tint`. */
  hue: Vec3
  /** Dark tone (linear). */
  dark: Vec3
  /** Ambient tint at the default strength (linear). */
  ambient: Vec3
  /** Flat cast shadow on the background (linear): the background's own shade tone pulled toward the dark. */
  shadow: Vec3
}

/** Tones of a background color and its dark tone (both #rrggbb), all linear. */
export function illustrationTones(
  background: string,
  dark: string,
  opts: { shade?: number; tint?: number; ks?: number } = {},
): IllustrationTones {
  const shade = opts.shade ?? ILLUSTRATION_SHADE
  const tint = opts.tint ?? ILLUSTRATION_TINT
  const ks = opts.ks ?? ILLUSTRATION_KS
  const bg = hexToLinear(background)
  const d = hexToLinear(dark)
  const mx = Math.max(bg[0], bg[1], bg[2], 1e-4)
  const hue: Vec3 = [bg[0] / mx, bg[1] / mx, bg[2] / mx]
  const ambient = mix3([1, 1, 1], hue, tint)
  const shadow = mix3(mul3(scale3(bg, shade), ambient), d, ks)
  return { hue, dark: d, ambient, shadow }
}

/**
 * Bounds of a box together with its flat cast shadow: the box corners above the ground are projected along `l`
 * (toward the light, l.y > 0) onto the plane y = `groundY`, and the result is the union with the box.
 */
export function boundsWithShadow(min: Vec3, max: Vec3, l: Vec3, groundY: number): { min: Vec3; max: Vec3 } {
  const lo: Vec3 = [min[0], min[1], min[2]]
  const hi: Vec3 = [max[0], max[1], max[2]]
  const ly = Math.max(l[1], 1e-3)
  for (let i = 0; i < 8; i++) {
    const x = i & 1 ? max[0] : min[0]
    const y = i & 2 ? max[1] : min[1]
    const z = i & 4 ? max[2] : min[2]
    const h = y - groundY
    if (h <= 0) continue
    const px = x - (l[0] / ly) * h
    const pz = z - (l[2] / ly) * h
    lo[0] = Math.min(lo[0], px)
    hi[0] = Math.max(hi[0], px)
    lo[1] = Math.min(lo[1], groundY)
    lo[2] = Math.min(lo[2], pz)
    hi[2] = Math.max(hi[2], pz)
  }
  return { min: lo, max: hi }
}
