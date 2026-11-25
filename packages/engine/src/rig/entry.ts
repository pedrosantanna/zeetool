// Entry and idle motion of an object's parts (Node-safe: three core only).
//
// Entry: every part (a node tagged `userData.entryDelay`, seconds) drops from `ENTRY_DROP` above its rest
// position on a damped spring (stiffness `ENTRY_SPRING`, damping ratio `ENTRY_DAMPING_RATIO`), starting at its
// delay, and squashes about the centre of its own base on landing (a stretch while falling). A part resting on
// an earlier part is carried by it and takes the same squash. Parts holding a ground mesh drop but never squash.
// Idle: every node's `userData.idle(node, t)` posed by time, or a gentle default bob of the whole object.
//
// Both are pure functions of time: `pose(t)` first puts every node back to the rest pose it had when the motion
// was created, then applies the entry or the idle at `t`. Same `t`, same transforms, whatever came before
// (exports render frame `i` at `i / fps` through `Stage.setTime`). Constants follow the reference viewer
// (Snuffle viewer3d.js), where the spring is integrated per frame; here it is solved in closed form.
import { Bone, Box3, Matrix4, type Object3D, Quaternion, Vector3 } from 'three'
import type { IdleFn } from '../model/kit.js'
import type { PartExplode } from './explode.js'

/** Height (object units) a part drops from. */
export const ENTRY_DROP = 2.2
/** Spring stiffness k (1/s²), unit mass. */
export const ENTRY_SPRING = 150
/** Damping ratio ζ of the spring (underdamped: one visible bounce). */
export const ENTRY_DAMPING_RATIO = 0.38
/** Damping coefficient c = 2ζ√k, as in the reference. */
export const ENTRY_DAMP = 2 * ENTRY_DAMPING_RATIO * Math.sqrt(ENTRY_SPRING)
/** Seconds after its delay by which a part is exactly at rest. */
export const ENTRY_SETTLE = 1.5
/** The last stretch of the settle over which the residual wobble fades to zero (keeps the end continuous). */
const SETTLE_FADE = 0.3

/** Default idle when the object has no idle function: a bob of `amplitude` × the object's height every `period` s. */
export const IDLE_BOB = { amplitude: 0.02, period: 2.5 } as const

/** Which motions an object plays (the object file's `motion` field). */
export interface MotionFlags {
  entry: boolean
  idle: boolean
}

const W0 = Math.sqrt(ENTRY_SPRING)
const ALPHA = ENTRY_DAMPING_RATIO * W0
const WD = W0 * Math.sqrt(1 - ENTRY_DAMPING_RATIO * ENTRY_DAMPING_RATIO)

const smooth = (x: number) => {
  const t = Math.min(1, Math.max(0, x))
  return t * t * (3 - 2 * t)
}

/**
 * Height above rest `y` and velocity `v` of a part `t` seconds after its delay. Before the delay it waits at
 * `ENTRY_DROP`; from `ENTRY_SETTLE` on it is exactly at rest. Closed form of y'' = -k y - c y', y(0) = DROP, v(0) = 0.
 */
export function entrySpring(t: number): { y: number; v: number } {
  if (!(t > 0)) return { y: ENTRY_DROP, v: 0 }
  if (t >= ENTRY_SETTLE) return { y: 0, v: 0 }
  const e = Math.exp(-ALPHA * t)
  const c = Math.cos(WD * t)
  const s = Math.sin(WD * t)
  const fade = 1 - smooth((t - (ENTRY_SETTLE - SETTLE_FADE)) / SETTLE_FADE)
  const y = ENTRY_DROP * e * (c + (ALPHA / WD) * s)
  const v = -ENTRY_DROP * ((W0 * W0) / WD) * e * s
  return { y: y * fade, v: v * fade }
}

/** The undamped-by-fade spring (for tests: how far the raw spring still is from rest at `t`). */
export function entrySpringRaw(t: number): number {
  if (!(t > 0)) return ENTRY_DROP
  return ENTRY_DROP * Math.exp(-ALPHA * t) * (Math.cos(WD * t) + (ALPHA / WD) * Math.sin(WD * t))
}

/**
 * Vertical scale of a falling or landing part (reference viewer): squash below the rest line (down to 0.8), a
 * stretch while falling (up to 1.1) that fades out over the last 15 cm, so the scale is continuous at contact.
 */
export function entrySquash(y: number, v: number, rigid = false): number {
  let sy = 1
  if (!rigid) {
    if (y < 0) sy = 1 + Math.max(-0.2, y * 2.4)
    else if (v < 0) sy = 1 + Math.min(0.1, -v * 0.01) * Math.min(1, y / 0.15)
  }
  return sy > 0.5 && sy < 1.5 ? sy : 1
}

/** Seconds from the start of the entry until every part with the given delays is at rest. */
export function entryDuration(delays: readonly number[]): number {
  return delays.length === 0 ? 0 : Math.max(0, ...delays) + ENTRY_SETTLE
}

/** Height offset of the default idle bob at idle time `t`, for an object of height `height` (starts and loops at 0). */
export function idleBob(t: number, height: number): number {
  const phase = (2 * Math.PI * t) / IDLE_BOB.period
  return IDLE_BOB.amplitude * height * 0.5 * (1 - Math.cos(phase))
}

interface Rest {
  node: Object3D
  position: Vector3
  quaternion: Quaternion
  scale: Vector3
  visible: boolean
}

interface Part {
  node: Object3D
  index: number
  delay: number
  rigid: boolean
  /** Centre of the part's base in its parent's space. */
  base: Vector3
  /** Bounds in the motion root's space, for finding supports. */
  box: Box3
  support: Part | null
  /** This frame's motion x -> a * x + t in the parent's space. */
  a: Vector3
  t: Vector3
}

const SUPPORT_EPS = 0.02
const volume = (b: Box3) => (b.max.x - b.min.x) * (b.max.y - b.min.y) * (b.max.z - b.min.z)

/** Topmost nodes under `root` tagged with a numeric `userData.entryDelay` (a part's own sub-parts move with it). */
export function findEntryParts(root: Object3D): { node: Object3D; delay: number }[] {
  const out: { node: Object3D; delay: number }[] = []
  const visit = (node: Object3D) => {
    const d: unknown = node.userData.entryDelay
    if (node !== root && typeof d === 'number' && Number.isFinite(d)) {
      out.push({ node, delay: Math.max(0, d) })
      return
    }
    for (const c of node.children) visit(c)
  }
  visit(root)
  return out
}

/**
 * Entry and idle of one loaded object. `root` is the object's content node (the Stage passes the child of the
 * motion root `zeeRoot`, so whole-object motion clips compose with it). Without tagged parts the whole content is
 * one part with delay 0. Bones are left alone (rig players own them).
 */
export class PartMotion {
  readonly flags: Readonly<MotionFlags>
  /** Seconds the entry takes (0 when entry is off); idle time starts there. */
  readonly entryDuration: number
  private readonly root: Object3D
  private readonly rest: Rest[] = []
  private readonly parts: Part[] = []
  private readonly idles: { node: Object3D; fn: IdleFn }[] = []
  private readonly height: number
  private readonly failed = new Set<IdleFn>()
  /** Exploded view applied after every pose (set by the Stage); `restPose` forgets it, `pose` applies it again. */
  explode: PartExplode | null = null

  constructor(root: Object3D, flags: MotionFlags) {
    this.root = root
    this.flags = { entry: flags.entry, idle: flags.idle }
    root.traverse((node) => {
      if (node instanceof Bone) return
      this.rest.push({
        node,
        position: node.position.clone(),
        quaternion: node.quaternion.clone(),
        scale: node.scale.clone(),
        visible: node.visible,
      })
      const fn: unknown = node.userData.idle
      if (typeof fn === 'function') this.idles.push({ node, fn: fn as IdleFn })
    })

    root.updateMatrixWorld(true)
    const rootInv = new Matrix4().copy(root.matrixWorld).invert()
    const whole = new Box3().setFromObject(root).applyMatrix4(rootInv)
    this.height = whole.isEmpty() ? 0 : whole.max.y - whole.min.y

    const tagged = findEntryParts(root)
    const list = tagged.length > 0 ? tagged : [{ node: root, delay: 0 }]
    list.forEach(({ node, delay }, index) => {
      let rigid = false
      node.traverse((n) => {
        if (n.userData.ground === true) rigid = true
      })
      const world = new Box3().setFromObject(node)
      const parentInv = new Matrix4()
      if (node.parent) parentInv.copy(node.parent.matrixWorld).invert()
      const local = world.clone().applyMatrix4(parentInv)
      const base = local.isEmpty()
        ? node.position.clone()
        : new Vector3((local.min.x + local.max.x) / 2, local.min.y, (local.min.z + local.max.z) / 2)
      this.parts.push({
        node,
        index,
        delay,
        rigid,
        base,
        box: world.applyMatrix4(rootInv),
        support: null,
        a: new Vector3(1, 1, 1),
        t: new Vector3(),
      })
    })
    // A part whose base lies within an earlier, larger part's height over an overlapping footprint rides on it.
    for (const q of this.parts) {
      let best: Part | null = null
      for (const s of this.parts) {
        if (s === q || s.rigid || s.node.parent !== q.node.parent) continue
        if (s.delay > q.delay || (s.delay === q.delay && s.index > q.index)) continue
        const A = s.box
        const B = q.box
        if (A.isEmpty() || B.isEmpty()) continue
        if (B.min.y < A.min.y + SUPPORT_EPS || B.min.y > A.max.y + SUPPORT_EPS) continue
        if (B.min.x > A.max.x + SUPPORT_EPS || B.max.x < A.min.x - SUPPORT_EPS) continue
        if (B.min.z > A.max.z + SUPPORT_EPS || B.max.z < A.min.z - SUPPORT_EPS) continue
        if (!best || volume(A) > volume(best.box)) best = s
      }
      q.support = best
    }
    this.parts.sort((x, y) => x.delay - y.delay || x.index - y.index) // supports first
    this.entryDuration = this.flags.entry ? entryDuration(this.parts.map((p) => p.delay)) : 0
  }

  /** Delays of the entry parts, in support order. */
  get delays(): number[] {
    return this.parts.map((p) => p.delay)
  }

  /** Puts every node back to the rest pose captured at construction. */
  restPose(): void {
    for (const r of this.rest) {
      r.node.position.copy(r.position)
      r.node.quaternion.copy(r.quaternion)
      r.node.scale.copy(r.scale)
      r.node.visible = r.visible
    }
    this.explode?.reset()
  }

  /** Poses the object at motion time `t` (seconds): entry until `entryDuration`, then idle (or rest). */
  pose(t: number): void {
    const time = Number.isFinite(t) ? Math.max(0, t) : 0
    this.restPose()
    if (this.flags.entry && time < this.entryDuration) this.poseEntry(time)
    else if (this.flags.idle) this.poseIdle(time - this.entryDuration)
    this.explode?.apply()
    this.root.updateMatrixWorld(true)
  }

  private poseEntry(t: number): void {
    for (const p of this.parts) {
      const local = t - p.delay
      const node = p.node
      if (local < 0) {
        node.visible = false
        p.a.set(1, 1, 1)
        p.t.set(0, ENTRY_DROP, 0)
        continue
      }
      const { y, v } = entrySpring(local)
      const sy = entrySquash(y, v, p.rigid)
      const sxz = 1 / Math.sqrt(sy)
      p.a.set(sxz, sy, sxz)
      p.t.set(p.base.x * (1 - sxz), p.base.y * (1 - sy) + Math.max(y, 0), p.base.z * (1 - sxz))
      const s = p.support
      if (s) {
        p.t.multiply(s.a).add(s.t)
        p.a.multiply(s.a)
      }
      node.scale.multiply(p.a)
      node.position.multiply(p.a).add(p.t)
    }
  }

  private poseIdle(t: number): void {
    if (this.idles.length === 0) {
      this.root.position.y += idleBob(t, this.height)
      return
    }
    for (const { node, fn } of this.idles) {
      if (this.failed.has(fn)) continue
      try {
        fn(node, t)
      } catch {
        this.failed.add(fn) // a throwing idle stops, the object stays at rest
      }
    }
  }
}
