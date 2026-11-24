import { describe, expect, it } from 'vitest'
import {
  ease,
  evaluateTimeline,
  frameCount,
  frameTime,
  removeKey,
  sampleTrack,
  upsertKey,
  wrapTime,
} from '../src/anim/timeline.js'
import type { Keyframe, Track } from '../src/schema/scene.js'

const k = (t: number, value: Keyframe['value'], e: Keyframe['ease'] = 'linear'): Keyframe => ({ t, value, ease: e })
const track = (target: string, keys: Keyframe[]): Track => ({ target, keys })

describe('ease', () => {
  it('maps endpoints for every curve except step', () => {
    for (const e of ['linear', 'ease-in', 'ease-out', 'ease-in-out'] as const) {
      expect(ease(e, 0)).toBe(0)
      expect(ease(e, 1)).toBe(1)
    }
  })
  it('uses the documented curves', () => {
    expect(ease('linear', 0.5)).toBe(0.5)
    expect(ease('ease-in', 0.5)).toBeCloseTo(0.25)
    expect(ease('ease-out', 0.5)).toBeCloseTo(0.75)
    expect(ease('ease-in-out', 0.5)).toBeCloseTo(0.5)
    expect(ease('ease-in-out', 0.25)).toBeCloseTo(0.15625)
  })
  it('step is 0 below 1 and 1 at or above 1', () => {
    expect(ease('step', 0)).toBe(0)
    expect(ease('step', 0.999)).toBe(0)
    expect(ease('step', 1)).toBe(1)
    expect(ease('step', 2)).toBe(1)
  })
  it('clamps x to [0, 1]', () => {
    expect(ease('linear', -1)).toBe(0)
    expect(ease('linear', 2)).toBe(1)
  })
})

describe('wrapTime', () => {
  it('clamps when not looping', () => {
    expect(wrapTime(-1, 4, false)).toBe(0)
    expect(wrapTime(2, 4, false)).toBe(2)
    expect(wrapTime(4, 4, false)).toBe(4)
    expect(wrapTime(9, 4, false)).toBe(4)
  })
  it('wraps when looping, including negatives', () => {
    expect(wrapTime(5, 4, true)).toBe(1)
    expect(wrapTime(-1, 4, true)).toBe(3)
  })
  it('maps exactly duration (and positive multiples) to 0 when looping', () => {
    expect(wrapTime(4, 4, true)).toBe(0)
    expect(wrapTime(8, 4, true)).toBe(0)
    expect(wrapTime(0, 4, true)).toBe(0)
  })
  it('handles a zero duration', () => {
    expect(wrapTime(3, 0, true)).toBe(0)
    expect(wrapTime(3, 0, false)).toBe(0)
  })
})

describe('sampleTrack', () => {
  it('returns undefined for an empty track', () => {
    expect(sampleTrack(track('camera.fov', []), 1)).toBeUndefined()
  })
  it('holds the first value before the first key and the last after the last', () => {
    const tr = track('camera.fov', [k(1, 10), k(3, 30)])
    expect(sampleTrack(tr, 0)).toBe(10)
    expect(sampleTrack(tr, 1)).toBe(10)
    expect(sampleTrack(tr, 3)).toBe(30)
    expect(sampleTrack(tr, 99)).toBe(30)
  })
  it('interpolates linearly', () => {
    const tr = track('camera.fov', [k(0, 0), k(2, 10)])
    expect(sampleTrack(tr, 1)).toBe(5)
  })
  it('uses the left key ease for the segment', () => {
    const tr = track('camera.fov', [k(0, 0, 'ease-in'), k(2, 10, 'ease-out')])
    expect(sampleTrack(tr, 1)).toBeCloseTo(2.5)
    const tr2 = track('camera.fov', [k(0, 0, 'ease-out'), k(2, 10, 'ease-in')])
    expect(sampleTrack(tr2, 1)).toBeCloseTo(7.5)
  })
  it('step holds the left value until the next key', () => {
    const tr = track('camera.fov', [k(0, 1, 'step'), k(2, 9)])
    expect(sampleTrack(tr, 0.5)).toBe(1)
    expect(sampleTrack(tr, 1.999)).toBe(1)
    expect(sampleTrack(tr, 2)).toBe(9)
  })
  it('interpolates vectors per component, rotation in raw degrees', () => {
    const pos = track('instance:a.position', [k(0, [0, 0, 0]), k(2, [2, 4, 6])])
    expect(sampleTrack(pos, 1)).toEqual([1, 2, 3])
    const rot = track('instance:a.rotation', [k(0, [350, 0, 0]), k(1, [10, 0, 0])])
    expect(sampleTrack(rot, 0.5)).toEqual([180, 0, 0])
  })
  it('returns fresh arrays for vector values', () => {
    const tr = track('camera.position', [k(1, [1, 2, 3]), k(2, [4, 5, 6])])
    const before = sampleTrack(tr, 0) as number[]
    const after = sampleTrack(tr, 5) as number[]
    const exact = sampleTrack(tr, 1) as number[]
    expect(before).not.toBe(tr.keys[0].value)
    expect(after).not.toBe(tr.keys[1].value)
    expect(exact).not.toBe(tr.keys[0].value)
    before[0] = 99
    expect(tr.keys[0].value).toEqual([1, 2, 3])
  })
  it('sorts unsorted keys without mutating the track', () => {
    const tr = track('camera.fov', [k(2, 20), k(0, 0), k(1, 10)])
    expect(sampleTrack(tr, 0.5)).toBe(5)
    expect(sampleTrack(tr, 1.5)).toBe(15)
    expect(tr.keys.map((x) => x.t)).toEqual([2, 0, 1])
  })
  it('duplicate t: the later key wins', () => {
    const tr = track('camera.fov', [k(0, 0), k(1, 100), k(1, 50), k(2, 50)])
    expect(sampleTrack(tr, 1)).toBe(50)
    expect(sampleTrack(tr, 0.5)).toBe(25)
    const only = track('camera.fov', [k(1, 1), k(1, 2)])
    expect(sampleTrack(only, 0)).toBe(2)
    expect(sampleTrack(only, 5)).toBe(2)
  })
  it('holds the left value when key kinds mismatch', () => {
    const tr = track('camera.fov', [k(0, 1), k(2, [1, 2, 3])])
    expect(sampleTrack(tr, 1)).toBe(1)
  })
})

describe('evaluateTimeline', () => {
  const timeline = {
    duration: 4,
    fps: 30 as const,
    loop: false,
    tracks: [
      track('camera.fov', [k(0, 20), k(4, 60)]),
      track('instance:a.position', [k(0, [0, 0, 0]), k(4, [4, 0, 0])]),
      track('lighting.intensity', []),
    ],
  }
  it('samples every track and skips empty ones', () => {
    const out = evaluateTimeline(timeline, 2)
    expect(out.get('camera.fov')).toBe(40)
    expect(out.get('instance:a.position')).toEqual([2, 0, 0])
    expect(out.has('lighting.intensity')).toBe(false)
    expect(out.size).toBe(2)
  })
  it('clamps when not looping', () => {
    expect(evaluateTimeline(timeline, 10).get('camera.fov')).toBe(60)
    expect(evaluateTimeline(timeline, -3).get('camera.fov')).toBe(20)
  })
  it('wraps when looping, with exactly duration mapping to the start', () => {
    const looped = { ...timeline, loop: true }
    expect(evaluateTimeline(looped, 5).get('camera.fov')).toBe(30)
    expect(evaluateTimeline(looped, 4).get('camera.fov')).toBe(20)
  })
})

describe('frames', () => {
  it('frameCount rounds duration * fps, at least 1', () => {
    expect(frameCount(4, 30)).toBe(120)
    expect(frameCount(0.1, 24)).toBe(2)
    expect(frameCount(0, 30)).toBe(1)
    expect(frameCount(0.001, 30)).toBe(1)
  })
  it('frameTime is index / fps', () => {
    expect(frameTime(0, 30)).toBe(0)
    expect(frameTime(15, 30)).toBe(0.5)
  })
})

describe('upsertKey / removeKey', () => {
  const base = track('camera.fov', [k(0, 0), k(2, 20)])
  it('inserts keeping keys sorted, purely', () => {
    const next = upsertKey(base, k(1, 10))
    expect(next.keys.map((x) => x.t)).toEqual([0, 1, 2])
    expect(base.keys).toHaveLength(2)
    expect(next).not.toBe(base)
    expect(next.target).toBe('camera.fov')
  })
  it('replaces a key within epsilon', () => {
    const next = upsertKey(base, k(2 + 5e-5, 99, 'step'))
    expect(next.keys).toHaveLength(2)
    expect(next.keys[1]).toEqual(k(2 + 5e-5, 99, 'step'))
    expect(upsertKey(base, k(2.01, 5)).keys).toHaveLength(3)
    expect(upsertKey(base, k(2.01, 5), 0.1).keys).toHaveLength(2)
  })
  it('sorts an unsorted input track', () => {
    const next = upsertKey(track('camera.fov', [k(3, 3), k(1, 1)]), k(2, 2))
    expect(next.keys.map((x) => x.t)).toEqual([1, 2, 3])
  })
  it('removes a key within epsilon, purely', () => {
    const next = removeKey(base, 2 + 1e-5)
    expect(next.keys.map((x) => x.t)).toEqual([0])
    expect(base.keys).toHaveLength(2)
    expect(removeKey(base, 1).keys).toHaveLength(2)
    expect(removeKey(base, 1, 2).keys).toHaveLength(0)
  })
})
