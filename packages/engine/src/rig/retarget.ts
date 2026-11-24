// Clip retargeting (Node-safe: three core only). Loop clips are authored against VRM bone names
// (`<vrmBone>.quaternion`, `hips.position`); this renames the tracks to the bone names of a concrete rig.
import { AnimationClip, Quaternion } from 'three'
import type { HumanoidBone } from './types.js'

export interface RetargetOptions {
  /**
   * Rest local quaternion per TARGET bone name. Rotation tracks of those bones become `rest * q`, i.e. the
   * authored rotation is expressed in the target bone's rest frame (loops assume identity rest rotations).
   * This is a local-space approximation, not a world-space retarget.
   */
  restPoseDelta?: Map<string, Quaternion>
}

/**
 * Returns a new clip (the input is untouched): `<vrm>.<prop>` tracks are renamed to `<target>.<prop>`;
 * tracks whose bone has no target in `map` (or that are not `<humanoid bone>.<prop>`) are dropped.
 */
export function retargetClip(
  clip: AnimationClip,
  map: Partial<Record<HumanoidBone, string>>,
  opts: RetargetOptions = {},
): AnimationClip {
  const tracks = []
  const q = new Quaternion()
  const r = new Quaternion()
  for (const track of clip.tracks) {
    const dot = track.name.indexOf('.')
    if (dot <= 0) continue
    const bone = track.name.slice(0, dot)
    const prop = track.name.slice(dot + 1)
    if (!Object.prototype.hasOwnProperty.call(map, bone)) continue
    const target = map[bone as HumanoidBone]
    if (!target) continue
    const out = track.clone()
    out.name = `${target}.${prop}`
    const rest = opts.restPoseDelta?.get(target)
    if (rest && prop === 'quaternion') {
      const v = out.values
      for (let i = 0; i + 3 < v.length; i += 4) {
        q.set(v[i]!, v[i + 1]!, v[i + 2]!, v[i + 3]!)
        r.copy(rest).multiply(q)
        v[i] = r.x
        v[i + 1] = r.y
        v[i + 2] = r.z
        v[i + 3] = r.w
      }
    }
    tracks.push(out)
  }
  return new AnimationClip(clip.name, clip.duration, tracks)
}
