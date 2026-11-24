import type { Vec3 } from '../schema/common.js'
import type { Ease, Keyframe, SceneTimeline, Track } from '../schema/scene.js'

// Node-safe timeline evaluation: no `three`, no DOM.

const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x)

/** Maps x in [0,1] through the named curve. `step` stays 0 until x reaches 1. */
export function ease(kind: Ease, x: number): number {
  const v = clamp01(x)
  switch (kind) {
    case 'linear':
      return v
    case 'ease-in':
      return v * v
    case 'ease-out':
      return 1 - (1 - v) * (1 - v)
    case 'ease-in-out':
      return v * v * (3 - 2 * v)
    case 'step':
      return v >= 1 ? 1 : 0
  }
}

/**
 * Maps playback time into [0, duration].
 * Non-looping clamps. Looping uses a true modulo, so t exactly equal to a positive
 * multiple of `duration` wraps to 0 (the first frame), never to `duration`: a looped
 * export of round(duration * fps) frames then never repeats the first frame at the end.
 */
export function wrapTime(t: number, duration: number, loop: boolean): number {
  if (!(duration > 0)) return 0
  if (!loop) return t < 0 ? 0 : t > duration ? duration : t
  return ((t % duration) + duration) % duration
}

const copy = (v: number | Vec3): number | Vec3 => (typeof v === 'number' ? v : ([v[0], v[1], v[2]] as Vec3))

/** Sorted by t (stable), duplicate t collapsed with the later key winning. Does not mutate. */
function normalizedKeys(keys: Keyframe[]): Keyframe[] {
  const sorted = keys.map((key, i) => ({ key, i })).sort((a, b) => a.key.t - b.key.t || a.i - b.i)
  const out: Keyframe[] = []
  for (const { key } of sorted) {
    if (out.length > 0 && out[out.length - 1].t === key.t) out[out.length - 1] = key
    else out.push(key)
  }
  return out
}

function mix(a: number | Vec3, b: number | Vec3, e: number): number | Vec3 {
  if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * e
  if (typeof a !== 'number' && typeof b !== 'number') {
    return [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, a[2] + (b[2] - a[2]) * e]
  }
  return copy(a) // mismatched kinds: hold the left value
}

export function sampleTrack(track: Track, t: number): number | Vec3 | undefined {
  const keys = normalizedKeys(track.keys)
  if (keys.length === 0) return undefined
  if (t <= keys[0].t) return copy(keys[0].value)
  const last = keys[keys.length - 1]
  if (t >= last.t) return copy(last.value)
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i]
    const b = keys[i + 1]
    if (t >= a.t && t < b.t) return mix(a.value, b.value, ease(a.ease, (t - a.t) / (b.t - a.t)))
  }
  return copy(last.value)
}

export function evaluateTimeline(timeline: SceneTimeline, t: number): Map<string, number | Vec3> {
  const time = wrapTime(t, timeline.duration, timeline.loop)
  const out = new Map<string, number | Vec3>()
  for (const track of timeline.tracks) {
    const value = sampleTrack(track, time)
    if (value !== undefined) out.set(track.target, value)
  }
  return out
}

export function frameCount(duration: number, fps: number): number {
  return Math.max(1, Math.round(duration * fps))
}

export function frameTime(index: number, fps: number): number {
  return index / fps
}

export function upsertKey(track: Track, key: Keyframe, epsilon = 1e-4): Track {
  const keys = track.keys.filter((k) => Math.abs(k.t - key.t) > epsilon)
  keys.push(key)
  keys.sort((a, b) => a.t - b.t)
  return { ...track, keys }
}

export function removeKey(track: Track, t: number, epsilon = 1e-4): Track {
  return { ...track, keys: track.keys.filter((k) => Math.abs(k.t - t) > epsilon) }
}
