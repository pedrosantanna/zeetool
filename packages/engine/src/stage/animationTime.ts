// Object animation runtime used by the Stage: the time mapping, a deterministic clip player and deformer
// application. Imports three core only, so it also runs in Node tests.
import {
  type AnimationAction,
  type AnimationClip,
  AnimationMixer,
  type BufferGeometry,
  LoopOnce,
  LoopRepeat,
  Mesh,
  type Object3D,
  type SkinnedMesh,
} from 'three'
import { applyDeformers } from '../rig/deformers.js'
import type { DeformerSpec } from '../rig/types.js'
import type { AnimationSpec, ObjectFile } from '../schema/object.js'
import type { SceneInstance } from '../schema/scene.js'
import { isZeeHelper, SHELL_NAME } from './zeeHelper.js'

export const DEFORMERS_SKINNED_WARNING = 'Deformers are not applied to skinned meshes in this version'

/** Toon outline shells share the geometry of the mesh they belong to (see materialBinding.ts). */

/**
 * Clip-local time for timeline time `sceneT`: `(sceneT − offset) × speed`, 0 before the start, then
 * wrapped by `duration` when `loop`, else clamped to it. Degenerate input (NaN, duration ≤ 0) gives 0.
 */
export function animationTime(sceneT: number, offset: number, speed: number, duration: number, loop: boolean): number {
  const local = (sceneT - offset) * speed
  if (!(local > 0) || !(duration > 0) || !Number.isFinite(local)) return 0
  if (loop) return local % duration
  return Math.min(local, duration)
}

export interface InstanceAnimation {
  id: string
  offset: number
  speed: number
}

/** Animation an instance plays: its own `animation`, `null` = none, absent = the object's activeAnimation. */
export function instanceAnimation(
  animation: SceneInstance['animation'],
  object: Pick<ObjectFile, 'activeAnimation'>,
): InstanceAnimation | null {
  if (animation === null) return null
  if (animation === undefined) return object.activeAnimation === null ? null : { id: object.activeAnimation, offset: 0, speed: 1 }
  return { id: animation.id, offset: animation.offset, speed: animation.speed }
}

export interface AnimationInfo {
  id: string
  /** Playback length in seconds of the animation clock: clip duration ÷ the animation's speed. */
  duration: number
}

/**
 * One `AnimationMixer` on one loaded root, posing one clip at a time. `pose(t)` is a pure function of
 * `t` (RF5): the action is reset and the mixer is set with `setTime` every call, never advanced by a delta.
 * Every pose change also recomputes the skeletons' bone matrices: WebGPURenderer refreshes a skeleton only
 * once per internal animation frame, so export frames rendered in one task would otherwise all show the
 * first pose.
 */
export class RigPlayer {
  readonly mixer: AnimationMixer
  private readonly root: Object3D
  private readonly skinned: SkinnedMesh[] = []
  private readonly specs = new Map<string, AnimationSpec>()
  private action: AnimationAction | null = null
  private activeId: string | null = null

  constructor(
    root: Object3D,
    private readonly clips: Map<string, AnimationClip>,
    specs: AnimationSpec[],
  ) {
    this.root = root
    this.mixer = new AnimationMixer(root)
    root.traverse((o) => {
      if ((o as SkinnedMesh).isSkinnedMesh) this.skinned.push(o as SkinnedMesh)
    })
    for (const s of specs) if (clips.has(s.id)) this.specs.set(s.id, s)
  }

  /** Playable animations (those with a clip), in file order. */
  get animations(): AnimationInfo[] {
    return [...this.specs.values()].map((s) => ({ id: s.id, duration: this.length(s.id) }))
  }

  get active(): string | null {
    return this.activeId
  }

  has(id: string): boolean {
    return this.specs.has(id)
  }

  clip(id: string): AnimationClip | undefined {
    return this.specs.has(id) ? this.clips.get(id) : undefined
  }

  /** Clock seconds the animation takes once at its own speed (0 when unknown). */
  length(id: string): number {
    const clip = this.clip(id)
    const spec = this.specs.get(id)
    return clip && spec && spec.speed > 0 ? clip.duration / spec.speed : 0
  }

  /**
   * Makes `id` the posed clip (call `pose` next). `null` returns the bones to their rest pose. An id without
   * a clip also goes to the rest pose and returns false.
   */
  select(id: string | null): boolean {
    const ok = id === null || this.specs.has(id)
    const next = ok ? id : null
    if (next === this.activeId) return ok
    if (this.action) {
      this.action.stop() // the mixer restores the bones' original state once no action uses them
      this.action = null
      this.syncSkeletons()
    }
    this.activeId = next
    if (next !== null) {
      const spec = this.specs.get(next)!
      const action = this.mixer.clipAction(this.clips.get(next)!)
      action.setLoop(spec.loop ? LoopRepeat : LoopOnce, spec.loop ? Infinity : 1)
      action.clampWhenFinished = true
      action.timeScale = 1 // speed is applied by animationTime
      action.play()
      this.action = action
    }
    return ok
  }

  /** Poses the active clip at clock time `t`: clip time `animationTime(t, offset, spec.speed × speed, …)`. */
  pose(t: number, offset = 0, speed = 1): void {
    const action = this.action
    const id = this.activeId
    if (!action || id === null) return
    const spec = this.specs.get(id)!
    const clip = action.getClip()
    const local = animationTime(t, offset, spec.speed * speed, clip.duration, spec.loop)
    action.reset() // clears paused/finished, loop count and time, so history never leaks into the pose
    this.mixer.setTime(local)
    this.syncSkeletons()
  }

  private syncSkeletons(): void {
    if (this.skinned.length === 0) return
    this.root.updateWorldMatrix(true, true)
    for (const s of this.skinned) s.skeleton.update()
  }

  dispose(): void {
    this.mixer.stopAllAction()
    this.mixer.uncacheRoot(this.mixer.getRoot())
    this.action = null
    this.activeId = null
  }
}

/**
 * Applies the file deformers `specs` (angles in degrees) to every non-skinned mesh under `root`, always starting from the mesh's original
 * geometry (kept in `originals`, mesh → original). `[]` puts the originals back. Toon shells follow
 * their mesh. Skinned meshes are left alone; the warning is returned once when any was skipped.
 */
export function deformMeshes(root: Object3D, specs: DeformerSpec[], originals: Map<Mesh, BufferGeometry>): string[] {
  let skippedSkinned = false
  const meshes: Mesh[] = []
  root.traverse((node) => {
    if (node instanceof Mesh && !isZeeHelper(node)) meshes.push(node)
  })
  for (const mesh of meshes) {
    if ((mesh as SkinnedMesh).isSkinnedMesh) {
      if (specs.length > 0) skippedSkinned = true
      continue
    }
    const original = originals.get(mesh)
    let next: BufferGeometry
    if (specs.length === 0) {
      if (!original) continue
      mesh.geometry.dispose()
      originals.delete(mesh)
      next = original
    } else {
      next = applyDeformers(original ?? mesh.geometry, specs)
      if (original) mesh.geometry.dispose()
      else originals.set(mesh, mesh.geometry)
    }
    mesh.geometry = next
    for (const child of mesh.children) if (child instanceof Mesh && child.name === SHELL_NAME) child.geometry = next
  }
  return skippedSkinned ? [DEFORMERS_SKINNED_WARNING] : []
}

/** Disposes the original geometries `deformMeshes` kept (the deformed ones go with the mesh). */
export function disposeOriginals(originals: Map<Mesh, BufferGeometry>): void {
  for (const g of originals.values()) g.dispose()
  originals.clear()
}

/**
 * The clips to export for the rig players a Stage owns. Object mode passes one player without a prefix
 * (clip name = AnimationSpec id); scene mode passes one per instance with `prefix` = the instance id, so
 * names are `<instanceId>/<clipId>` and stay unique. Clips are copies: the live ones are not renamed.
 */
export function collectExportClips(players: { prefix?: string; player: RigPlayer | null }[]): AnimationClip[] {
  const out: AnimationClip[] = []
  for (const { prefix, player } of players) {
    if (!player) continue
    for (const { id } of player.animations) {
      const clip = player.clip(id)
      if (!clip) continue
      const copy = clip.clone()
      copy.name = prefix === undefined ? id : `${prefix}/${id}`
      out.push(copy)
    }
  }
  return out
}
