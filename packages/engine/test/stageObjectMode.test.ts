import { describe, expect, it } from 'vitest'
import { Group } from 'three'
import { shouldFrameObject, Stage } from '../src/stage/Stage.js'

/** A Stage without a renderer: only the object-mode animation state the methods under test touch. */
function fakeStage(state: Record<string, unknown>): Stage {
  const stage = Object.create(Stage.prototype) as Stage
  Object.assign(stage, { modeValue: 'object', animClock: 0, animPlaying: false, lastAnimTick: null, ...state })
  return stage
}

const player = () => {
  const poses: number[] = []
  return { poses, pose: (t: number) => void poses.push(t) }
}

describe('Stage object-mode animation pause', () => {
  it('pauseAnimation stops the clock and keeps the pose', () => {
    const p = player()
    const stage = fakeStage({ animPlaying: true, animClock: 0.7, lastAnimTick: 12, objectRuntime: { player: p } })
    expect(stage.animationPlaying).toBe(true)
    stage.pauseAnimation()
    expect(stage.animationPlaying).toBe(false)
    expect((stage as unknown as { animClock: number }).animClock).toBe(0.7)
    expect(p.poses).toEqual([])
  })

  it('setAnimationTime poses and pauses playback', () => {
    const p = player()
    const stage = fakeStage({ animPlaying: true, objectRuntime: { player: p } })
    stage.setAnimationTime(0.4)
    expect(p.poses).toEqual([0.4])
    expect(stage.animationPlaying).toBe(false)
  })

  it('pauseAnimation is ignored in scene mode', () => {
    const stage = fakeStage({ modeValue: 'scene', animPlaying: true })
    stage.pauseAnimation()
    expect((stage as unknown as { animPlaying: boolean }).animPlaying).toBe(true)
  })
})

describe('Stage.glbClipNames', () => {
  it('lists the zeeClips names of the current object', () => {
    const obj = new Group()
    obj.userData.zeeClips = [{ name: 'Run' }, { name: 'Idle' }]
    expect(fakeStage({ object: obj }).glbClipNames()).toEqual(['Run', 'Idle'])
  })

  it('is empty without clips, without an object, and in scene mode', () => {
    expect(fakeStage({ object: new Group() }).glbClipNames()).toEqual([])
    expect(fakeStage({ object: null }).glbClipNames()).toEqual([])
    const obj = new Group()
    obj.userData.zeeClips = [{ name: 'Run' }]
    expect(fakeStage({ object: obj, modeValue: 'scene' }).glbClipNames()).toEqual([])
  })
})

describe('shouldFrameObject', () => {
  it('frames unless keepCamera is set', () => {
    expect(shouldFrameObject()).toBe(true)
    expect(shouldFrameObject({})).toBe(true)
    expect(shouldFrameObject({ keepCamera: false })).toBe(true)
    expect(shouldFrameObject({ keepCamera: true })).toBe(false)
  })
})
