import { describe, expect, it } from 'vitest'
import { HUMANOID_BONES, LOOP_IDS } from '../src/rig/types.js'
import { LOOP_DURATIONS, buildLoopClip, samplePose } from '../src/rig/loops.js'

const EXPECTED: Record<string, number> = { idle: 3, walk: 1.1, run: 0.7, jump: 1.2, wave: 2, dance: 2 }
const deg = (rad: number) => (rad * 180) / Math.PI
/** Signed angle (deg) of a quaternion that rotates about a single axis. */
const axisAngle = (q: number[], axis: 0 | 1 | 2) => deg(2 * Math.atan2(q[axis]!, q[3]!))

describe('loop clips', () => {
  it('declares the durations from the brief', () => {
    expect(LOOP_DURATIONS).toEqual(EXPECTED)
  })

  for (const id of LOOP_IDS) {
    describe(id, () => {
      const clip = buildLoopClip(id)
      it('has the expected duration', () => {
        expect(clip.duration).toBeCloseTo(EXPECTED[id]!, 6)
        expect(clip.name).toBe(id)
      })
      it('keys at 30 Hz', () => {
        const n = Math.round(EXPECTED[id]! * 30)
        for (const tr of clip.tracks) {
          expect(tr.times.length).toBe(n + 1)
          expect(tr.times[1]).toBeCloseTo(1 / 30, 6)
        }
      })
      it('is seamless: last key equals first key on every track (RF3)', () => {
        for (const tr of clip.tracks) {
          const w = tr.getValueSize()
          const last = (tr.times.length - 1) * w
          for (let c = 0; c < w; c++) {
            expect(Math.abs(tr.values[last + c]! - tr.values[c]!)).toBeLessThanOrEqual(1e-5)
          }
        }
        const a = samplePose(clip, 0)
        const b = samplePose(clip, clip.duration)
        for (const [name, v] of a) {
          v.forEach((x, i) => expect(Math.abs(x - b.get(name)![i]!)).toBeLessThanOrEqual(1e-5))
        }
      })
      it('only animates valid VRM bones', () => {
        expect(clip.tracks.length).toBeGreaterThan(0)
        for (const tr of clip.tracks) {
          const [bone, prop] = tr.name.split('.')
          expect(HUMANOID_BONES as readonly string[]).toContain(bone)
          expect(['quaternion', 'position']).toContain(prop)
          if (prop === 'position') expect(bone).toBe('hips')
        }
        expect(clip.tracks.some((t) => t.name === 'hips.position')).toBe(true)
      })
      it('has no NaN values and unit quaternions', () => {
        for (const tr of clip.tracks) {
          for (const v of tr.values) expect(Number.isFinite(v)).toBe(true)
          if (tr.name.endsWith('.quaternion')) {
            for (let i = 0; i < tr.values.length; i += 4) {
              const l = Math.hypot(tr.values[i]!, tr.values[i + 1]!, tr.values[i + 2]!, tr.values[i + 3]!)
              expect(l).toBeCloseTo(1, 5)
            }
          }
        }
      })
      it('is in place (no forward root translation) and deterministic', () => {
        const pos = clip.tracks.find((t) => t.name === 'hips.position')!
        for (let i = 0; i < pos.values.length; i += 3) {
          expect(pos.values[i]!).toBeLessThan(0.1)
          expect(pos.values[i + 2]!).toBe(0)
        }
        const again = buildLoopClip(id)
        expect(Array.from(again.tracks[0]!.values)).toEqual(Array.from(clip.tracks[0]!.values))
      })
    })
  }

  it('walk hip swing peaks at 28 deg (+-1) and swings forward as a negative X rotation', () => {
    const clip = buildLoopClip('walk')
    const tr = clip.tracks.find((t) => t.name === 'leftUpperLeg.quaternion')!
    const angles: number[] = []
    for (let i = 0; i < tr.times.length; i++) {
      angles.push(axisAngle(Array.from(tr.values.slice(i * 4, i * 4 + 4)), 0))
    }
    expect(Math.max(...angles.map(Math.abs))).toBeGreaterThan(27)
    expect(Math.max(...angles.map(Math.abs))).toBeLessThan(29)
    expect(Math.min(...angles)).toBeLessThan(-27) // forward
    // legs are in antiphase
    const r = samplePose(clip, 0.275).get('rightUpperLeg.quaternion')!
    const l = samplePose(clip, 0.275).get('leftUpperLeg.quaternion')!
    expect(axisAngle(l, 0) * axisAngle(r, 0)).toBeLessThan(0)
  })

  it('stylized exaggerates amplitude by 1.3x and stride scales it', () => {
    const peak = (opts: Parameters<typeof buildLoopClip>[1]) => {
      const tr = buildLoopClip('walk', opts).tracks.find((t) => t.name === 'leftUpperLeg.quaternion')!
      let m = 0
      for (let i = 0; i < tr.times.length; i++) m = Math.max(m, Math.abs(axisAngle(Array.from(tr.values.slice(i * 4, i * 4 + 4)), 0)))
      return m
    }
    expect(peak({ style: 'stylized' }) / peak({ style: 'realistic' })).toBeCloseTo(1.3, 2)
    expect(peak({ stride: 0.5 }) / peak({})).toBeCloseTo(0.5, 2)
  })

  it('hips height is rebased on restHipsY', () => {
    const y = (o?: { restHipsY?: number }) => samplePose(buildLoopClip('idle', o), 0).get('hips.position')![1]!
    expect(y()).toBeCloseTo(0.95, 3)
    expect(y({ restHipsY: 1.2 })).toBeCloseTo(1.2, 3)
  })

  it('jump rises about 0.35 m above rest', () => {
    const tr = buildLoopClip('jump').tracks.find((t) => t.name === 'hips.position')!
    let max = -Infinity
    for (let i = 1; i < tr.values.length; i += 3) max = Math.max(max, tr.values[i]!)
    expect(max - 0.95).toBeGreaterThan(0.33)
    expect(max - 0.95).toBeLessThan(0.37)
  })

  it('samplePose interpolates linearly between keys', () => {
    const clip = buildLoopClip('walk')
    const a = samplePose(clip, 1 / 30).get('hips.position')!
    const b = samplePose(clip, 2 / 30).get('hips.position')!
    const m = samplePose(clip, 1.5 / 30).get('hips.position')!
    expect(m[1]).toBeCloseTo((a[1]! + b[1]!) / 2, 8)
  })
})
