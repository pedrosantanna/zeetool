// Procedural loop clips for the humanoid rig (Node-safe: three core only).
//
// Conventions (bind pose = T-pose, character faces +Z, Y up, right-handed, local rotations
// are absolute and assume identity bind quaternions):
//  - Legs: rotation about +X moves a downward limb toward -Z (backwards), so a FORWARD swing
//    is a NEGATIVE X rotation on upper legs. Knee flexion (heel back) is a POSITIVE X rotation
//    on lower legs.
//  - Arms (T-pose, left along +X, right along -X): lowering is -Z for the left arm and +Z for the
//    right arm; swinging forward is -Y for the left arm and +Y for the right arm. The same Y sign
//    flexes the elbow (forearm forward). The quaternion is Ry(swing) * Rz(lower), so the
//    swing is applied about the parent's Y after the arm is lowered.
//  - Forward lean of the torso is a POSITIVE X rotation (up vector tips toward +Z).
//  - hips.position = (x, restHipsY + delta, z); only deltas are authored, so the Stage can
//    rebase by passing the real rest hips height.
//  - Every key N equals key 0 exactly: key i is evaluated at phase (i mod N) / N.
import { AnimationClip, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack } from 'three'
import type { CharacterStyle, HumanoidBone, LoopId } from './types.js'

export const LOOP_DURATIONS: Record<LoopId, number> = { idle: 3, walk: 1.1, run: 0.7, jump: 1.2, wave: 2, dance: 2 }

export interface LoopOptions {
  style?: CharacterStyle
  /** 0..1 amplitude of the locomotion swing (walk/run); default 1. */
  stride?: number
  /** Rest hips height in meters that hips.position deltas are added to; default 0.95. */
  restHipsY?: number
}

const FPS = 30
const TAU = Math.PI * 2
const RAD = Math.PI / 180
const ARM_DOWN = 70 // relaxed arm: 70 deg below the T-pose horizontal

const ANIMATED: readonly HumanoidBone[] = [
  'hips', 'spine', 'chest', 'neck', 'head',
  'leftUpperArm', 'leftLowerArm', 'rightUpperArm', 'rightLowerArm',
  'leftUpperLeg', 'leftLowerLeg', 'leftFoot', 'rightUpperLeg', 'rightLowerLeg', 'rightFoot',
]

interface Pose {
  bones: Partial<Record<HumanoidBone, Quaternion>>
  hips: [number, number, number] // meters, delta from rest
}

const AX = { x: new Vector3(1, 0, 0), y: new Vector3(0, 1, 0), z: new Vector3(0, 0, 1) }
const axisQ = (a: 'x' | 'y' | 'z', deg: number) => new Quaternion().setFromAxisAngle(AX[a], deg * RAD)
/** Compose rotations left to right: rot(['x',a],['y',b]) = Rx(a) * Ry(b). */
const rot = (...parts: ['x' | 'y' | 'z', number][]) => parts.reduce((q, [a, d]) => q.multiply(axisQ(a, d)), new Quaternion())

const smooth = (x: number) => {
  const t = Math.min(1, Math.max(0, x))
  return t * t * (3 - 2 * t)
}

type Side = 'left' | 'right'
const sgn = (s: Side) => (s === 'left' ? 1 : -1)
/** Upper arm: `down` deg below horizontal (negative = raised), `fwd` deg of forward swing. */
const arm = (s: Side, down: number, fwd: number) => rot(['y', -sgn(s) * fwd], ['z', -sgn(s) * down])
/** Lower arm: elbow flexion `bend` (forearm forward) then a lateral `wave` about Z. */
const forearm = (s: Side, bend: number, wave = 0) => rot(['z', -sgn(s) * wave], ['y', -sgn(s) * bend])

interface Ctx { m: number; stride: number }

/** Leg chain for one side. hip: forward swing (deg, positive = forward); knee 0+ flexion. */
function leg(fwd: number, knee: number, footK = 0.4) {
  return {
    up: rot(['x', -fwd]),
    low: rot(['x', knee]),
    foot: rot(['x', footK * (fwd - knee)]), // keeps the sole roughly level; positive fwd lifts the toe
  }
}

function setLeg(p: Pose, s: Side, fwd: number, knee: number, footK?: number) {
  const l = leg(fwd, knee, footK)
  p.bones[`${s}UpperLeg` as HumanoidBone] = l.up
  p.bones[`${s}LowerLeg` as HumanoidBone] = l.low
  p.bones[`${s}Foot` as HumanoidBone] = l.foot
}

function locomotion(u: number, c: Ctx, run: boolean): Pose {
  const phi = TAU * u
  const k = c.m * c.stride
  const hipA = (run ? 45 : 28) * k
  const kneeA = (run ? 90 : 45) * k
  const armA = (run ? 40 : 20) * k
  const elbow = run ? 80 : 15 + 10 * c.stride
  const p: Pose = { bones: {}, hips: [0, 0, 0] }
  for (const s of ['left', 'right'] as Side[]) {
    const ph = s === 'left' ? phi : phi + Math.PI
    // hip forward = sin; knee flexes most while the leg swings through (leg moving forward)
    setLeg(p, s, hipA * Math.sin(ph), kneeA * (0.5 + 0.5 * Math.cos(ph)))
    // opposite arm swing: left arm forward when the right leg is forward
    const aph = s === 'left' ? phi + Math.PI : phi
    p.bones[`${s}UpperArm` as HumanoidBone] = arm(s, ARM_DOWN, armA * Math.sin(aph))
    p.bones[`${s}LowerArm` as HumanoidBone] = forearm(s, elbow * (run ? 1 : 0.5 + 0.5 * Math.cos(aph)))
  }
  const twist = (run ? 6 : 4) * c.m
  p.bones.spine = rot(['x', run ? 10 * c.m : 0], ['y', twist * Math.sin(phi)])
  p.bones.chest = rot(['y', twist * 0.5 * Math.sin(phi)])
  p.bones.head = rot(['y', -twist * 0.8 * Math.sin(phi)])
  p.hips = [0, (run ? 0.04 : 0.025) * c.m * c.stride * Math.cos(2 * phi), 0]
  p.bones.hips = rot(['y', -twist * 0.5 * Math.sin(phi)])
  return p
}

function idle(u: number, c: Ctx): Pose {
  const phi = TAU * u
  const m = c.m
  const p: Pose = { bones: {}, hips: [0.01 * m * Math.sin(phi), -0.004 * m * (1 - Math.cos(2 * phi)) * 0.5, 0] }
  p.bones.hips = rot(['z', 1.2 * m * Math.sin(phi)])
  p.bones.spine = rot(['z', -0.8 * m * Math.sin(phi)], ['x', 0.5 * m * Math.sin(phi + 0.6)])
  p.bones.chest = rot(['x', 1.5 * m * Math.sin(phi)]) // breathing
  p.bones.head = rot(['y', 2 * m * Math.sin(phi + 1.2)], ['x', 0.6 * m * Math.sin(phi)])
  for (const s of ['left', 'right'] as Side[]) {
    p.bones[`${s}UpperArm` as HumanoidBone] = arm(s, ARM_DOWN + 1 * m * Math.sin(phi + (s === 'left' ? 0 : 0.5)), 2 * m * Math.sin(phi))
    p.bones[`${s}LowerArm` as HumanoidBone] = forearm(s, 8 + 2 * m * Math.sin(phi))
    setLeg(p, s, 0, 0)
  }
  return p
}

function jump(u: number, c: Ctx): Pose {
  const m = c.m
  // crouch envelope: 0 standing, 1 deepest crouch
  let crouch = 0
  if (u < 0.2) crouch = smooth(u / 0.2)
  else if (u < 0.35) crouch = 1 - smooth((u - 0.2) / 0.15)
  else if (u < 0.75) crouch = 0
  else if (u < 0.85) crouch = smooth((u - 0.75) / 0.1)
  else crouch = 1 - smooth((u - 0.85) / 0.15)
  const s = (u - 0.35) / 0.4
  const air = u >= 0.35 && u <= 0.75 ? 4 * s * (1 - s) : 0 // parabola, peak 1 at s = 0.5
  const inAir = u >= 0.35 && u <= 0.75 ? Math.sin(Math.PI * s) : 0
  let armUp = 0
  if (u >= 0.2 && u < 0.35) armUp = smooth((u - 0.2) / 0.15)
  else if (u >= 0.35 && u < 0.75) armUp = 1
  else if (u >= 0.75 && u < 0.9) armUp = 1 - smooth((u - 0.75) / 0.15)
  const p: Pose = { bones: {}, hips: [0, -0.2 * m * crouch + 0.35 * air, 0] }
  p.bones.hips = rot(['x', 12 * m * crouch])
  p.bones.spine = rot(['x', 10 * m * crouch - 4 * inAir * m])
  p.bones.head = rot(['x', -8 * m * crouch])
  for (const side of ['left', 'right'] as Side[]) {
    setLeg(p, side, 60 * m * crouch + 25 * m * inAir * (side === 'left' ? 1 : 0.6), 80 * m * crouch + 35 * m * inAir, 0.5)
    p.bones[`${side}UpperArm` as HumanoidBone] = arm(side, ARM_DOWN - 140 * armUp, -35 * m * crouch * (1 - armUp))
    p.bones[`${side}LowerArm` as HumanoidBone] = forearm(side, 10 + 15 * armUp)
  }
  return p
}

function wave(u: number, c: Ctx): Pose {
  const phi = TAU * u
  const m = c.m
  const p = idle(u, { ...c, m: m * 0.6 })
  p.bones.rightUpperArm = arm('right', -60 + 4 * m * Math.sin(phi), 10)
  p.bones.rightLowerArm = forearm('right', 0, -30 + 25 * m * Math.sin(3 * phi)) // 3 waves per loop
  p.bones.spine = rot(['z', -2 * m * Math.sin(phi)])
  p.bones.head = rot(['z', 4 * m * Math.sin(3 * phi + 0.5)], ['y', -6 * m])
  return p
}

function dance(u: number, c: Ctx): Pose {
  const phi = TAU * u
  const m = c.m
  const bounce = 0.5 - 0.5 * Math.cos(2 * phi) // 0..1, twice per loop
  const p: Pose = { bones: {}, hips: [0.05 * m * Math.sin(phi), -0.05 * m * bounce, 0] }
  p.bones.hips = rot(['z', 7 * m * Math.sin(phi)], ['y', 12 * m * Math.sin(phi)])
  p.bones.spine = rot(['z', -4 * m * Math.sin(phi)], ['y', -6 * m * Math.sin(phi)])
  p.bones.chest = rot(['z', -3 * m * Math.sin(phi + 0.4)])
  p.bones.head = rot(['z', 6 * m * Math.sin(phi + 0.8)], ['x', 4 * m * bounce])
  for (const s of ['left', 'right'] as Side[]) {
    const pump = 0.5 + (s === 'left' ? 0.5 : -0.5) * Math.sin(2 * phi) // alternating
    p.bones[`${s}UpperArm` as HumanoidBone] = arm(s, 60 - 95 * pump * m, 20 * m * pump)
    p.bones[`${s}LowerArm` as HumanoidBone] = forearm(s, 95)
    const side = s === 'left' ? 1 : -1
    setLeg(p, s, 14 * m * bounce + 6 * m * side * Math.sin(phi), 30 * m * bounce)
  }
  return p
}

const BUILDERS: Record<LoopId, (u: number, c: Ctx) => Pose> = {
  idle,
  walk: (u, c) => locomotion(u, c, false),
  run: (u, c) => locomotion(u, c, true),
  jump,
  wave,
  dance,
}

export function buildLoopClip(id: LoopId, opts: LoopOptions = {}): AnimationClip {
  const m = opts.style === 'stylized' ? 1.3 : 1
  const stride = Math.min(1, Math.max(0, opts.stride ?? 1))
  const restY = opts.restHipsY ?? 0.95
  const ctx: Ctx = { m, stride }
  const n = Math.round(LOOP_DURATIONS[id] * FPS)
  const times = new Float32Array(n + 1)
  const quats: Record<string, number[]> = {}
  for (const b of ANIMATED) quats[b] = []
  const pos: number[] = []
  for (let i = 0; i <= n; i++) {
    times[i] = i / FPS
    const pose = BUILDERS[id]((i % n) / n, ctx) // key n evaluates phase 0: exact seam
    for (const b of ANIMATED) {
      const q = (pose.bones[b] ?? new Quaternion()).clone().normalize()
      if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w)
      quats[b]!.push(q.x, q.y, q.z, q.w)
    }
    pos.push(pose.hips[0], restY + pose.hips[1], pose.hips[2])
  }
  const tracks = [
    new VectorKeyframeTrack('hips.position', Array.from(times), pos),
    ...ANIMATED.map((b) => new QuaternionKeyframeTrack(`${b}.quaternion`, Array.from(times), quats[b]!)),
  ]
  return new AnimationClip(id, n / FPS, tracks)
}

/** Linear (component-wise) interpolation of every track at time t (clamped); test/debug helper. */
export function samplePose(clip: AnimationClip, t: number): Map<string, number[]> {
  const out = new Map<string, number[]>()
  for (const tr of clip.tracks) {
    const w = tr.getValueSize()
    const times = tr.times
    const tc = Math.min(times[times.length - 1]!, Math.max(times[0]!, t))
    let i = 0
    while (i < times.length - 2 && times[i + 1]! < tc) i++
    const t0 = times[i]!
    const t1 = times[i + 1] ?? t0
    const a = t1 > t0 ? (tc - t0) / (t1 - t0) : 0
    const v: number[] = []
    for (let c = 0; c < w; c++) {
      const v0 = tr.values[i * w + c]!
      const v1 = tr.values[Math.min(i + 1, times.length - 1) * w + c]!
      v.push(v0 + (v1 - v0) * a)
    }
    out.set(tr.name, v)
  }
  return out
}
