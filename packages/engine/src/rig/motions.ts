// Whole-object motion presets (Node-safe: three core only). Each clip animates a node named `zeeRoot`
// (the Stage wraps every loaded object in one, between the file transform and the mesh), so values are
// offsets from the rest transform: position 0, identity rotation, scale 1. Keys are sampled at 30 Hz and
// the last key equals the first (seamless loop).
import { MOTION_IDS, type MotionId } from './types.js'
import { AnimationClip, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack } from 'three'

export { MOTION_IDS }
export type { MotionId }

/** Seconds of one loop at speed 1. */
export const MOTION_DURATIONS: Record<MotionId, number> = { spin: 4, float: 3, bounce: 1, sway: 2.5, pulse: 1.5 }

export const ZEE_ROOT_NAME = 'zeeRoot'

export interface MotionOptions {
  /** Playback speed multiplier (clip duration is divided by it); default 1. */
  speed?: number
}

const FPS = 30
const TAU = Math.PI * 2
const RAD = Math.PI / 180
const Y = new Vector3(0, 1, 0)
const Z = new Vector3(0, 0, 1)

const smooth = (x: number) => {
  const t = Math.min(1, Math.max(0, x))
  return t * t * (3 - 2 * t)
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** Bounce: hop of 0.25 m with squash (0.85) before and after, stretch (1.1) at take-off; XZ keep the volume. */
function bounce(u: number): { y: number; sy: number } {
  if (u < 0.2) return { y: 0, sy: lerp(1, 0.85, smooth(u / 0.2)) } // crouch
  if (u < 0.3) return { y: 0, sy: lerp(0.85, 1.1, smooth((u - 0.2) / 0.1)) } // push off, stretch
  if (u < 0.7) {
    const v = (u - 0.3) / 0.4
    return { y: 0.25 * 4 * v * (1 - v), sy: lerp(1.1, 1, smooth(v)) } // flight
  }
  if (u < 0.8) return { y: 0, sy: lerp(1, 0.85, smooth((u - 0.7) / 0.1)) } // land, squash
  return { y: 0, sy: lerp(0.85, 1, smooth((u - 0.8) / 0.2)) } // recover
}

export function buildMotionClip(id: MotionId, opts: MotionOptions = {}): AnimationClip {
  const speed = opts.speed !== undefined && opts.speed > 0 ? opts.speed : 1
  // About 30 keys per second, rounded up to a multiple of 4 so the quarter-phase peaks of the sine motions
  // land exactly on a key (bounce has 30 keys: its breakpoints are multiples of 1/30).
  const raw = Math.round(MOTION_DURATIONS[id] * FPS)
  const n = id === 'bounce' ? raw : Math.ceil(raw / 4) * 4
  const times: number[] = []
  const pos: number[] = []
  const quat: number[] = []
  const scale: number[] = []
  for (let i = 0; i <= n; i++) {
    times.push((i / n) * MOTION_DURATIONS[id] / speed)
    const u = (i % n) / n // key n evaluates phase 0: exact seam
    const q = new Quaternion()
    let y = 0
    let s: [number, number, number] = [1, 1, 1]
    if (id === 'spin') q.setFromAxisAngle(Y, TAU * u)
    else if (id === 'float') y = 0.08 * Math.sin(TAU * u)
    else if (id === 'bounce') {
      const b = bounce(u)
      const xz = 1 / Math.sqrt(b.sy)
      y = b.y
      s = [xz, b.sy, xz]
    } else if (id === 'sway') q.setFromAxisAngle(Z, 8 * RAD * Math.sin(TAU * u))
    else {
      const k = 1 + 0.06 * (0.5 - 0.5 * Math.cos(TAU * u))
      s = [k, k, k]
    }
    pos.push(0, y, 0)
    quat.push(q.x, q.y, q.z, q.w)
    scale.push(s[0], s[1], s[2])
  }
  const tracks =
    id === 'spin' || id === 'sway'
      ? [new QuaternionKeyframeTrack(`${ZEE_ROOT_NAME}.quaternion`, times, quat)]
      : id === 'float'
        ? [new VectorKeyframeTrack(`${ZEE_ROOT_NAME}.position`, times, pos)]
        : id === 'bounce'
          ? [
              new VectorKeyframeTrack(`${ZEE_ROOT_NAME}.position`, times, pos),
              new VectorKeyframeTrack(`${ZEE_ROOT_NAME}.scale`, times, scale),
            ]
          : [new VectorKeyframeTrack(`${ZEE_ROOT_NAME}.scale`, times, scale)]
  return new AnimationClip(id, MOTION_DURATIONS[id] / speed, tracks)
}
