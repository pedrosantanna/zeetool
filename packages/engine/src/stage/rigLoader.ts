// Builds the runtime rig for an object: humanoid bone map plus the playable clips, keyed by AnimationSpec.id.
// Imports three core only, so it also runs in Node tests.
import { type AnimationClip, type Bone, type Object3D, Quaternion, type SkinnedMesh } from 'three'
import { buildLoopClip } from '../rig/loops.js'
import { buildMotionClip } from '../rig/motions.js'
import { detectHumanoid } from '../rig/humanoid.js'
import { retargetClip } from '../rig/retarget.js'
import { HUMANOID_BONES, type HumanoidBone } from '../rig/types.js'
import type { ObjectFile } from '../schema/object.js'

/** The runtime rig of an object. `rigTree` (rig/tree.ts) lists its bones with their humanoid slot and status. */
export interface RigInstance {
  root: Object3D
  skinned: SkinnedMesh[]
  /** humanoid bone -> bone name in `root` ({} when none could be mapped) */
  map: Partial<Record<HumanoidBone, string>>
  /** AnimationSpec.id -> clip, ready for AnimationMixer.clipAction on `root` (speed/loop are applied by the Stage) */
  clips: Map<string, AnimationClip>
  /** human-readable issues (RF4); a "No humanoid bone map" entry means procedural loops are disabled */
  problems: string[]
}

export async function loadRig(object: ObjectFile, loaded: Object3D, glbClips: AnimationClip[]): Promise<RigInstance> {
  const skinned: SkinnedMesh[] = []
  const bones = new Map<string, Bone>()
  loaded.traverse((o) => {
    const s = o as SkinnedMesh
    if (s.isSkinnedMesh) skinned.push(s)
    const b = o as Bone
    if (b.isBone && !bones.has(b.name)) bones.set(b.name, b)
  })
  for (const s of skinned) for (const b of s.skeleton.bones) if (!bones.has(b.name)) bones.set(b.name, b)

  const problems: string[] = []
  let map: Partial<Record<HumanoidBone, string>> = {}
  const rig = object.rig
  if (rig?.kind === 'procedural') {
    for (const b of HUMANOID_BONES) if (bones.has(b)) map[b] = b
    if (Object.keys(map).length === 0) problems.push('Procedural rig has no humanoid bones')
  } else if (rig?.kind === 'glb') {
    if (rig.humanoid === 'auto') {
      const d = detectHumanoid([...bones.keys()])
      map = d.map
      problems.push(...d.problems)
    } else {
      for (const b of HUMANOID_BONES) {
        const name = rig.humanoid[b]
        if (!name) continue
        if (bones.has(name)) map[b] = name
        else problems.push(`Humanoid map: bone "${name}" for ${b} not found`)
      }
      if (Object.keys(map).length === 0) problems.push(`No humanoid bone map: ${bones.size} bones, none matched`)
    }
  }
  const loopsEnabled = Object.keys(map).length > 0

  // Rest local rotations of the target bones, so authored (identity-rest) rotations land in each bone's frame.
  const restPoseDelta = new Map<string, Quaternion>()
  if (rig?.kind === 'glb') {
    for (const name of Object.values(map)) {
      const q = bones.get(name!)!.quaternion
      if (Math.abs(q.x) + Math.abs(q.y) + Math.abs(q.z) > 1e-6) restPoseDelta.set(name!, q.clone())
    }
  }
  const hips = map.hips ? bones.get(map.hips) : undefined
  const style = object.mesh.kind === 'character' ? object.mesh.style : undefined

  const clips = new Map<string, AnimationClip>()
  for (const anim of object.animations) {
    if (anim.source.kind === 'motion') {
      const clip = buildMotionClip(anim.source.motion)
      clip.name = anim.id
      clips.set(anim.id, clip)
    } else if (anim.source.kind === 'loop') {
      if (!loopsEnabled) continue
      const base = buildLoopClip(anim.source.loop, { style, ...(hips ? { restHipsY: hips.position.y } : {}) })
      const clip = retargetClip(base, map, { restPoseDelta })
      clip.name = anim.id
      clips.set(anim.id, clip)
    } else {
      const name = anim.source.clip
      const clip = glbClips.find((c) => c.name === name)
      if (clip) clips.set(anim.id, clip)
      else problems.push(`Animation "${anim.id}": GLB clip "${name}" not found`)
    }
  }
  return { root: loaded, skinned, map, clips, problems }
}
