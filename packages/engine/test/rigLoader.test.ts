import { AnimationClip, Bone, Group, Skeleton, SkinnedMesh, BufferGeometry, MeshBasicMaterial, Quaternion, VectorKeyframeTrack } from 'three'
import { describe, expect, it } from 'vitest'
import { loadRig } from '../src/stage/rigLoader.js'
import { loadMesh } from '../src/stage/loadMesh.js'
import { buildMannequin } from '../src/rig/mannequin.js'
import { LOOP_IDS } from '../src/rig/types.js'
import { defaultObjectFile, type ObjectFile } from '../src/schema/object.js'

const PARAMS = { height: 0.5, build: 0.5, genderPresentation: 0, headScale: 0.5, legLength: 0.5, shoulderWidth: 0.5 }
const CHAR = { kind: 'character', style: 'realistic', params: PARAMS, skin: '#e8b996', outfit: '#3b5bdb' } as const

function charObject(): ObjectFile {
  return {
    ...defaultObjectFile('hero', 'Hero', CHAR),
    rig: { kind: 'procedural' },
    animations: LOOP_IDS.map((l) => ({ id: l, source: { kind: 'loop' as const, loop: l }, speed: 1, loop: true })),
  }
}

function fakeGlb(names: string[]): Group {
  const root = new Group()
  const bones = names.map((n, i) => {
    const b = new Bone()
    b.name = n
    b.position.set(0, i === 0 ? 1 : 0.2, 0)
    return b
  })
  bones.forEach((b, i) => (i === 0 ? root.add(b) : bones[i - 1]!.add(b)))
  const mesh = new SkinnedMesh(new BufferGeometry(), new MeshBasicMaterial())
  mesh.add(bones[0]!)
  mesh.bind(new Skeleton(bones))
  root.add(mesh)
  return root
}

const MIXAMO = ['mixamorigHips', 'mixamorigSpine', 'mixamorigHead', 'mixamorigLeftArm', 'mixamorigLeftForeArm', 'mixamorigLeftHand',
  'mixamorigRightArm', 'mixamorigRightForeArm', 'mixamorigRightHand', 'mixamorigLeftUpLeg', 'mixamorigLeftLeg', 'mixamorigLeftFoot',
  'mixamorigRightUpLeg', 'mixamorigRightLeg', 'mixamorigRightFoot']

describe('loadRig', () => {
  it('procedural rig gets every loop clip keyed by animation id, identity map', async () => {
    const obj = charObject()
    const m = buildMannequin('realistic', PARAMS, CHAR)
    const rig = await loadRig(obj, m.mesh, [])
    expect(rig.problems).toEqual([])
    expect(rig.skinned).toEqual([m.mesh])
    expect(rig.map.hips).toBe('hips')
    expect([...rig.clips.keys()].sort()).toEqual([...LOOP_IDS].sort())
    const walk = rig.clips.get('walk')!
    expect(walk.tracks.find((t) => t.name === 'hips.position')!.values[1]).toBeCloseTo(m.bones.hips.position.y, 1)
  })

  it('glb rig with Mixamo names retargets loops and keeps glb clips by name', async () => {
    const obj: ObjectFile = {
      ...defaultObjectFile('g', 'G', { kind: 'glb', src: 'g.glb' }),
      rig: { kind: 'glb', humanoid: 'auto' },
      animations: [
        { id: 'walk', source: { kind: 'loop', loop: 'walk' }, speed: 1, loop: true },
        { id: 'dance2', source: { kind: 'glb', clip: 'Dance' }, speed: 1, loop: true },
        { id: 'nope', source: { kind: 'glb', clip: 'Missing' }, speed: 1, loop: true },
      ],
    }
    const dance = new AnimationClip('Dance', 1, [new VectorKeyframeTrack('mixamorigHips.position', [0, 1], [0, 0, 0, 0, 1, 0])])
    const rig = await loadRig(obj, fakeGlb(MIXAMO), [dance])
    expect(rig.map.hips).toBe('mixamorigHips')
    expect(rig.clips.get('walk')!.tracks.every((t) => t.name.startsWith('mixamorig'))).toBe(true)
    expect(rig.clips.get('dance2')).toBe(dance)
    expect(rig.clips.has('nope')).toBe(false)
    expect(rig.problems.some((p) => p.includes('Missing'))).toBe(true)
  })

  it('unknown glb bones: RF4 problem, no loop clips, glb clips still available', async () => {
    const obj: ObjectFile = {
      ...defaultObjectFile('g', 'G', { kind: 'glb', src: 'g.glb' }),
      rig: { kind: 'glb', humanoid: 'auto' },
      animations: [
        { id: 'walk', source: { kind: 'loop', loop: 'walk' }, speed: 1, loop: true },
        { id: 'a', source: { kind: 'glb', clip: 'A' }, speed: 1, loop: true },
      ],
    }
    const a = new AnimationClip('A', 1, [])
    const rig = await loadRig(obj, fakeGlb(['b1', 'b2', 'b3']), [a])
    expect(rig.problems).toContain('No humanoid bone map: 3 bones, none matched')
    expect(rig.clips.has('walk')).toBe(false)
    expect(rig.clips.get('a')).toBe(a)
    expect(rig.map).toEqual({})
  })

  it('explicit glb humanoid map is honoured and rest rotation becomes a delta', async () => {
    const root = fakeGlb(['Root', 'Mid'])
    const mid = root.getObjectByName('Mid')!
    mid.quaternion.setFromAxisAngle({ x: 0, y: 0, z: 1 } as never, 0.7)
    const obj: ObjectFile = {
      ...defaultObjectFile('g', 'G', { kind: 'glb', src: 'g.glb' }),
      rig: { kind: 'glb', humanoid: { hips: 'Root', spine: 'Mid', head: 'Ghost' } },
      animations: [{ id: 'idle', source: { kind: 'loop', loop: 'idle' }, speed: 1, loop: true }],
    }
    const rig = await loadRig(obj, root, [])
    expect(rig.map).toEqual({ hips: 'Root', spine: 'Mid' })
    expect(rig.problems.some((p) => p.includes('Ghost'))).toBe(true)
    const tr = rig.clips.get('idle')!.tracks.find((t) => t.name === 'Mid.quaternion')!
    const q0 = new Quaternion().fromArray(Array.from(tr.values), 0)
    const want = mid.quaternion.clone().multiply(new Quaternion().fromArray(Array.from(buildIdleSpine()), 0))
    expect(q0.angleTo(want)).toBeLessThan(1e-3)
  })
})

import { buildLoopClip } from '../src/rig/loops.js'
function buildIdleSpine(): ArrayLike<number> {
  return buildLoopClip('idle').tracks.find((t) => t.name === 'spine.quaternion')!.values
}

describe('loadMesh character', () => {
  it('builds a skinned mannequin with node materials', async () => {
    const obj = await loadMesh(CHAR, 'file:///')
    expect((obj as SkinnedMesh).isSkinnedMesh).toBe(true)
    const mats = (obj as SkinnedMesh).material as unknown as { name: string; roughness: number; flatShading: boolean; isMeshStandardNodeMaterial?: boolean; color: { getHexString(): string } }[]
    expect(mats).toHaveLength(2)
    expect(mats[0]!.name).toBe('zee-skin')
    expect(mats[1]!.name).toBe('zee-outfit')
    expect(mats[0]!.isMeshStandardNodeMaterial).toBe(true)
    expect(mats[0]!.roughness).toBe(0.6)
    expect(mats[0]!.color.getHexString()).toBe('e8b996')
    expect(mats[1]!.color.getHexString()).toBe('3b5bdb')
    expect(mats[0]!.flatShading).toBe(false)
    const vg = (await loadMesh({ ...CHAR, style: 'videogame' }, 'file:///')) as SkinnedMesh
    expect((vg.material as unknown as { flatShading: boolean }[])[0]!.flatShading).toBe(true)
  })
})
