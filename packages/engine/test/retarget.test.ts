import { AnimationClip, Quaternion, QuaternionKeyframeTrack, VectorKeyframeTrack } from 'three'
import { describe, expect, it } from 'vitest'
import { retargetClip } from '../src/rig/retarget.js'
import { buildLoopClip } from '../src/rig/loops.js'
import type { HumanoidBone } from '../src/rig/types.js'

const MIXAMO: Partial<Record<HumanoidBone, string>> = {
  hips: 'mixamorigHips',
  spine: 'mixamorigSpine',
  leftUpperArm: 'mixamorigLeftArm',
  leftUpperLeg: 'mixamorigLeftUpLeg',
}

describe('retargetClip', () => {
  it('renames tracks to the target bone names and keeps the property', () => {
    const out = retargetClip(buildLoopClip('walk'), MIXAMO)
    const names = out.tracks.map((t) => t.name).sort()
    expect(names).toEqual([
      'mixamorigHips.position',
      'mixamorigHips.quaternion',
      'mixamorigLeftArm.quaternion',
      'mixamorigLeftUpLeg.quaternion',
      'mixamorigSpine.quaternion',
    ])
  })

  it('drops tracks whose bone has no target and keeps name/duration', () => {
    const src = buildLoopClip('idle')
    const out = retargetClip(src, { hips: 'Root' })
    expect(out.tracks.map((t) => t.name).sort()).toEqual(['Root.position', 'Root.quaternion'])
    expect(out.name).toBe('idle')
    expect(out.duration).toBe(src.duration)
    expect(retargetClip(src, {}).tracks).toHaveLength(0)
  })

  it('does not mutate the source clip and copies values', () => {
    const src = buildLoopClip('wave')
    const before = src.tracks.map((t) => t.name)
    const out = retargetClip(src, MIXAMO)
    expect(src.tracks.map((t) => t.name)).toEqual(before)
    const a = src.tracks.find((t) => t.name === 'spine.quaternion')!
    const b = out.tracks.find((t) => t.name === 'mixamorigSpine.quaternion')!
    expect(Array.from(b.values)).toEqual(Array.from(a.values))
    expect(b.values).not.toBe(a.values)
  })

  it('applies the rest-pose delta (rest * q) to quaternion tracks only', () => {
    const q = new Quaternion().setFromAxisAngle({ x: 1, y: 0, z: 0 } as never, 0.5)
    const rest = new Quaternion().setFromAxisAngle({ x: 0, y: 1, z: 0 } as never, 1)
    const clip = new AnimationClip('c', 1, [
      new QuaternionKeyframeTrack('spine.quaternion', [0, 1], [q.x, q.y, q.z, q.w, q.x, q.y, q.z, q.w]),
      new VectorKeyframeTrack('hips.position', [0, 1], [0, 1, 0, 0, 1, 0]),
    ])
    const out = retargetClip(clip, { spine: 'S', hips: 'H' }, { restPoseDelta: new Map([['S', rest]]) })
    const v = out.tracks.find((t) => t.name === 'S.quaternion')!.values
    const want = rest.clone().multiply(q)
    expect(v[0]).toBeCloseTo(want.x, 6)
    expect(v[1]).toBeCloseTo(want.y, 6)
    expect(v[2]).toBeCloseTo(want.z, 6)
    expect(v[3]).toBeCloseTo(want.w, 6)
    expect(Array.from(out.tracks.find((t) => t.name === 'H.position')!.values)).toEqual([0, 1, 0, 0, 1, 0])
  })

  it('leaves tracks with an unrecognised bone alone only when mapped (non-humanoid names are dropped)', () => {
    const clip = new AnimationClip('x', 1, [new VectorKeyframeTrack('foo.position', [0, 1], [0, 0, 0, 0, 0, 0])])
    expect(retargetClip(clip, MIXAMO).tracks).toHaveLength(0)
  })
})
