import { BoxGeometry, Group, Mesh, MeshBasicMaterial, type AnimationClip } from 'three'
import { describe, expect, it } from 'vitest'
import { buildMotionClip, MOTION_DURATIONS, MOTION_IDS } from '../src/rig/motions.js'
import { samplePose } from '../src/rig/loops.js'
import { RigPlayer, collectExportClips } from '../src/stage/animationTime.js'
import { wrapInZeeRoot } from '../src/stage/zeeRoot.js'
import { loadRig } from '../src/stage/rigLoader.js'
import { defaultObjectFile, parseObjectFile, type ObjectFile } from '../src/schema/object.js'

const DEG = 180 / Math.PI
const track = (c: AnimationClip, prop: string) => c.tracks.find((t) => t.name === `zeeRoot.${prop}`)!
const column = (t: { values: ArrayLike<number> }, size: number, c: number) =>
  Array.from({ length: t.values.length / size }, (_, i) => t.values[i * size + c]!)

describe('motion clips', () => {
  it('declares the five presets and their durations', () => {
    expect([...MOTION_IDS]).toEqual(['spin', 'float', 'bounce', 'sway', 'pulse'])
    expect(MOTION_DURATIONS).toEqual({ spin: 4, float: 3, bounce: 1, sway: 2.5, pulse: 1.5 })
  })

  it.each([...MOTION_IDS])('%s is seamless and targets only zeeRoot', (id) => {
    const clip = buildMotionClip(id)
    expect(clip.duration).toBeCloseTo(MOTION_DURATIONS[id], 6)
    expect(clip.tracks.length).toBeGreaterThan(0)
    for (const t of clip.tracks) {
      expect(t.name.startsWith('zeeRoot.')).toBe(true)
      const w = t.getValueSize()
      expect(Array.from(t.values.slice(0, w))).toEqual(Array.from(t.values.slice(t.values.length - w)))
    }
  })

  it('speed shortens the clip', () => {
    expect(buildMotionClip('spin', { speed: 2 }).duration).toBeCloseTo(2, 6)
  })

  it('spin reaches 180 degrees about Y at half time', () => {
    const q = samplePose(buildMotionClip('spin'), 2).get('zeeRoot.quaternion')!
    expect(2 * Math.acos(Math.min(1, Math.abs(q[3]!))) * DEG).toBeCloseTo(180, 3)
    expect(Math.abs(q[1]!)).toBeCloseTo(1, 5)
  })

  it('float peaks at 0.08 m on Y', () => {
    const y = column(track(buildMotionClip('float'), 'position'), 3, 1)
    expect(Math.max(...y)).toBeCloseTo(0.08, 6)
    expect(Math.min(...y)).toBeCloseTo(-0.08, 6)
  })

  it('bounce hops 0.25 m, squashes to 0.85, stretches to 1.1 and keeps its volume', () => {
    const clip = buildMotionClip('bounce')
    expect(Math.max(...column(track(clip, 'position'), 3, 1))).toBeCloseTo(0.25, 3)
    const s = track(clip, 'scale')
    const sy = column(s, 3, 1)
    expect(Math.min(...sy)).toBeCloseTo(0.85, 6)
    expect(Math.max(...sy)).toBeCloseTo(1.1, 6)
    for (let i = 0; i < sy.length; i++) {
      const vol = s.values[i * 3]! * s.values[i * 3 + 1]! * s.values[i * 3 + 2]!
      expect(Math.abs(vol - 1)).toBeLessThan(0.02)
    }
  })

  it('sway tilts at most 8 degrees about Z', () => {
    const t = track(buildMotionClip('sway'), 'quaternion')
    const angles = column(t, 4, 2).map((z) => 2 * Math.asin(Math.abs(z)) * DEG)
    expect(Math.max(...angles)).toBeCloseTo(8, 3)
  })

  it('pulse scales uniformly between 1 and 1.06', () => {
    const t = track(buildMotionClip('pulse'), 'scale')
    const x = column(t, 3, 0)
    expect(Math.min(...x)).toBeCloseTo(1, 6)
    expect(Math.max(...x)).toBeCloseTo(1.06, 6)
    expect(column(t, 3, 1)).toEqual(x)
    expect(column(t, 3, 2)).toEqual(x)
  })
})

function motionObject(motion: (typeof MOTION_IDS)[number] = 'float'): ObjectFile {
  return {
    ...defaultObjectFile('gem', 'Gem', { kind: 'primitive', primitive: 'sphere' }),
    animations: [{ id: 'm', source: { kind: 'motion', motion }, speed: 1, loop: true }],
    activeAnimation: 'm',
  }
}

describe('zeeRoot wrapper', () => {
  it('wraps content in outer > zeeRoot > content and moves the GLB clips to outer', () => {
    const mesh = new Mesh(new BoxGeometry(), new MeshBasicMaterial())
    mesh.userData.zeeClips = [1]
    const outer = wrapInZeeRoot(mesh)
    expect(outer.children[0]!.name).toBe('zeeRoot')
    expect(outer.children[0]!.children[0]).toBe(mesh)
    expect(outer.userData.zeeClips).toEqual([1])
    expect(mesh.userData.zeeClips).toBeUndefined()
  })

  it('reuses an existing zeeRoot node', () => {
    const g = new Group()
    const r = new Group()
    r.name = 'zeeRoot'
    g.add(r)
    const outer = wrapInZeeRoot(g)
    const found: unknown[] = []
    outer.traverse((o) => o.name === 'zeeRoot' && found.push(o))
    expect(found).toEqual([r])
  })

  it('motion offsets compose with the file transform and the mixer binds to zeeRoot', async () => {
    const file = motionObject('float')
    const obj = wrapInZeeRoot(new Mesh(new BoxGeometry(), new MeshBasicMaterial()))
    obj.position.set(1, 2, 3) // file transform on the outer group
    const rig = await loadRig(file, obj, [])
    expect([...rig.clips.keys()]).toEqual(['m'])
    const player = new RigPlayer(rig.root, rig.clips, file.animations)
    player.select('m')
    player.pose(0.75) // quarter of 3 s: peak
    const zr = obj.getObjectByName('zeeRoot')!
    expect(zr.position.y).toBeCloseTo(0.08, 5)
    expect(obj.position.toArray()).toEqual([1, 2, 3])
    obj.updateMatrixWorld(true)
    expect(zr.getWorldPosition(zr.position.clone()).y).toBeCloseTo(2.08, 5)
    player.select(null)
    expect(zr.position.y).toBe(0)
  })

  it('collectExportClips includes a motion clip (Node, no rig)', async () => {
    const file = motionObject('spin')
    const obj = wrapInZeeRoot(new Mesh(new BoxGeometry(), new MeshBasicMaterial()))
    const rig = await loadRig(file, obj, [])
    const player = new RigPlayer(rig.root, rig.clips, file.animations)
    const clips = collectExportClips([{ player }])
    expect(clips.map((c) => c.name)).toEqual(['m'])
    expect(clips[0]!.tracks[0]!.name).toBe('zeeRoot.quaternion')
    expect(collectExportClips([{ prefix: 'a', player }])[0]!.name).toBe('a/m')
  })
})

describe('schema: motion source', () => {
  const base = (source: unknown) => ({
    ...defaultObjectFile('gem', 'Gem', { kind: 'primitive', primitive: 'sphere' }),
    animations: [{ id: 'm', source, speed: 1, loop: true }],
  })
  it('accepts every motion id', () => {
    for (const motion of MOTION_IDS) expect(() => parseObjectFile(base({ kind: 'motion', motion }), 'x.object.json')).not.toThrow()
  })
  it('rejects an unknown motion and extra keys', () => {
    expect(() => parseObjectFile(base({ kind: 'motion', motion: 'wobble' }), 'x.object.json')).toThrow()
    expect(() => parseObjectFile(base({ kind: 'motion', motion: 'spin', extra: 1 }), 'x.object.json')).toThrow()
    expect(() => parseObjectFile(base({ kind: 'motion' }), 'x.object.json')).toThrow()
  })
})
