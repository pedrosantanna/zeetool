import { BoxGeometry, Group, Mesh, MeshBasicMaterial, type Object3D, type SkinnedMesh } from 'three'
import { describe, expect, it } from 'vitest'
import {
  animationTime,
  DEFORMERS_SKINNED_WARNING,
  deformMeshes,
  deformersInRadians,
  instanceAnimation,
  RigPlayer,
} from '../src/stage/animationTime.js'
import { loadMesh } from '../src/stage/loadMesh.js'
import { loadRig } from '../src/stage/rigLoader.js'
import { defaultObjectFile, type AnimationSpec, type ObjectFile } from '../src/schema/object.js'
import { HUMANOID_BONES } from '../src/rig/types.js'
import { applyDeformers } from '../src/rig/deformers.js'

const PARAMS = { height: 0.5, build: 0.5, genderPresentation: 0, headScale: 0.5, legLength: 0.5, shoulderWidth: 0.5 }
const CHAR = { kind: 'character', style: 'stylized', params: PARAMS, skin: '#e8b996', outfit: '#3b5bdb' } as const

describe('animationTime', () => {
  it('maps scene time to clip time: (t − offset) × speed', () => {
    expect(animationTime(0, 0, 1, 2, true)).toBe(0)
    expect(animationTime(0.5, 0, 1, 2, true)).toBe(0.5)
    expect(animationTime(1.5, 0.5, 1, 2, false)).toBe(1)
  })

  it('is 0 before the offset (and for negative local time)', () => {
    expect(animationTime(0.2, 0.5, 1, 2, true)).toBe(0)
    expect(animationTime(0.2, 0.5, 1, 2, false)).toBe(0)
    expect(animationTime(-3, 0, 1, 2, true)).toBe(0)
  })

  it('negative offsets start the clip part-way through', () => {
    expect(animationTime(0, -0.5, 1, 2, true)).toBe(0.5)
    expect(animationTime(3, -0.5, 1, 2, true)).toBeCloseTo(1.5, 12)
    expect(animationTime(3, -0.5, 1, 2, false)).toBe(2)
  })

  it('loop wraps by the clip duration; once clamps to it', () => {
    expect(animationTime(2.5, 0, 1, 2, true)).toBeCloseTo(0.5, 12)
    expect(animationTime(4, 0, 1, 2, true)).toBe(0)
    expect(animationTime(2.5, 0, 1, 2, false)).toBe(2)
    expect(animationTime(100, 0, 1, 2, false)).toBe(2)
  })

  it('speed 0.5 and 2', () => {
    expect(animationTime(0.75, 0, 2, 1, true)).toBe(0.5)
    expect(animationTime(0.75, 0, 2, 1, false)).toBe(1)
    expect(animationTime(3, 0, 0.5, 1, true)).toBeCloseTo(0.5, 12)
    expect(animationTime(3, 0, 0.5, 1, false)).toBe(1)
    expect(animationTime(1.5, 0.5, 2, 1.5, true)).toBeCloseTo(0.5, 12)
    expect(animationTime(0.5, -1, 0.5, 4, true)).toBe(0.75)
  })

  it('degenerate input gives 0', () => {
    expect(animationTime(1, 0, 1, 0, true)).toBe(0)
    expect(animationTime(Number.NaN, 0, 1, 2, true)).toBe(0)
    expect(animationTime(1, 0, Number.NaN, 2, true)).toBe(0)
  })
})

describe('instanceAnimation', () => {
  const obj: Pick<ObjectFile, 'activeAnimation'> = { activeAnimation: 'walk' }
  it('undefined falls back to the object activeAnimation at offset 0, speed 1', () => {
    expect(instanceAnimation(undefined, obj)).toEqual({ id: 'walk', offset: 0, speed: 1 })
    expect(instanceAnimation(undefined, { activeAnimation: null })).toBeNull()
  })
  it('null stops; an explicit value overrides', () => {
    expect(instanceAnimation(null, obj)).toBeNull()
    expect(instanceAnimation({ id: 'run', offset: -0.2, speed: 2 }, obj)).toEqual({ id: 'run', offset: -0.2, speed: 2 })
  })
})

function anims(extra: Partial<Record<string, Partial<AnimationSpec>>> = {}): AnimationSpec[] {
  return (['walk', 'jump', 'idle'] as const).map((l) => ({
    id: l,
    source: { kind: 'loop' as const, loop: l },
    speed: 1,
    loop: true,
    ...extra[l],
  }))
}

async function character(animations = anims()): Promise<{ root: Object3D; player: RigPlayer; file: ObjectFile }> {
  const file: ObjectFile = { ...defaultObjectFile('hero', 'Hero', CHAR), rig: { kind: 'procedural' }, animations, activeAnimation: 'walk' }
  const root = await loadMesh(file.mesh, 'file:///')
  const rig = await loadRig(file, root, [])
  return { root, player: new RigPlayer(rig.root, rig.clips, file.animations), file }
}

/** Every humanoid bone quaternion and position, flattened. */
function pose(root: Object3D): number[] {
  const out: number[] = []
  const skel = (root as SkinnedMesh).skeleton
  for (const name of HUMANOID_BONES) {
    const b = skel.bones.find((x) => x.name === name)
    if (!b) continue
    out.push(...b.quaternion.toArray(), ...b.position.toArray())
  }
  return out
}

function maxDiff(a: number[], b: number[]): number {
  expect(a.length).toBe(b.length)
  return a.reduce((m, v, i) => Math.max(m, Math.abs(v - b[i]!)), 0)
}

describe('RigPlayer', () => {
  it('lists animations with their clip length in clock seconds (duration ÷ speed)', async () => {
    const { player } = await character(anims({ walk: { speed: 2 } }))
    const list = player.animations
    expect(list.map((a) => a.id)).toEqual(['walk', 'jump', 'idle'])
    const walkClip = player.clip('walk')!
    expect(list[0]!.duration).toBeCloseTo(walkClip.duration / 2, 12)
    expect(list[1]!.duration).toBeCloseTo(player.clip('jump')!.duration, 12)
  })

  it('walk pose at t = 0 differs from t = 0.25 s', async () => {
    const { root, player } = await character()
    expect(player.select('walk')).toBe(true)
    player.pose(0)
    const p0 = pose(root)
    player.pose(0.25)
    expect(maxDiff(p0, pose(root))).toBeGreaterThan(0.01)
  })

  it('bone matrices (what the skinning shader reads) follow the pose without a render', async () => {
    // WebGPURenderer updates a skeleton once per internal rAF frame; export frames render in one task.
    const { root, player } = await character()
    const skel = (root as SkinnedMesh).skeleton
    player.select('walk')
    player.pose(0)
    const m0 = Array.from(skel.boneMatrices!)
    player.pose(0.25)
    const m25 = Array.from(skel.boneMatrices!)
    expect(maxDiff(m0, m25)).toBeGreaterThan(0.01)
    player.select(null)
    const rest = Array.from(skel.boneMatrices!)
    player.select('walk')
    player.pose(0)
    expect(maxDiff(Array.from(skel.boneMatrices!), m0)).toBeLessThan(1e-9)
    expect(maxDiff(rest, m25)).toBeGreaterThan(0.01)
  })

  it('RF5: the pose is a pure function of time (same t, identical quaternions, any history)', async () => {
    const a = await character()
    const b = await character()
    a.player.select('walk')
    b.player.select('walk')
    a.player.pose(0.4)
    const first = pose(a.root)
    a.player.pose(1.3)
    a.player.pose(0.05)
    a.player.pose(0.4)
    expect(pose(a.root)).toEqual(first)
    b.player.pose(0.4)
    expect(pose(b.root)).toEqual(first)
  })

  it('loop wraps by the clip duration', async () => {
    const { root, player } = await character()
    player.select('walk')
    const d = player.clip('walk')!.duration
    player.pose(0.1)
    const a = pose(root)
    player.pose(d + 0.1)
    expect(maxDiff(a, pose(root))).toBeLessThan(1e-5)
  })

  it('a non-looping clip clamps at its end and still poses earlier times afterwards', async () => {
    const { root, player } = await character(anims({ jump: { loop: false } }))
    player.select('jump')
    const d = player.clip('jump')!.duration
    player.pose(0.2)
    const early = pose(root)
    player.pose(d)
    const end = pose(root)
    player.pose(d * 5)
    expect(maxDiff(end, pose(root))).toBeLessThan(1e-9)
    player.pose(0.2)
    expect(pose(root)).toEqual(early)
  })

  it('offset and speed multiply on top of the spec speed', async () => {
    const { root, player } = await character(anims({ walk: { speed: 2 } }))
    player.select('walk')
    player.pose(0.3) // local 0.6
    const a = pose(root)
    player.pose(0.5, 0.2, 1) // (0.5 − 0.2) × 2 = 0.6
    expect(maxDiff(a, pose(root))).toBeLessThan(1e-9)
    player.pose(0.15, 0, 2) // 0.15 × 4 = 0.6
    expect(maxDiff(a, pose(root))).toBeLessThan(1e-9)
  })

  it('select(null) returns to the rest pose; an unknown id is refused', async () => {
    const { root, player } = await character()
    const rest = pose(root)
    player.select('walk')
    player.pose(0.3)
    expect(maxDiff(rest, pose(root))).toBeGreaterThan(0.01)
    expect(player.select(null)).toBe(true)
    expect(maxDiff(rest, pose(root))).toBeLessThan(1e-9)
    expect(player.select('nope')).toBe(false)
    expect(player.active).toBeNull()
  })

  it('switching clips poses the new clip only', async () => {
    const { root, player } = await character()
    player.select('idle')
    player.pose(0.3)
    const idle = pose(root)
    player.select('walk')
    player.pose(0.3)
    player.select('idle')
    player.pose(0.3)
    expect(maxDiff(idle, pose(root))).toBeLessThan(1e-9)
  })
})

describe('deformMeshes', () => {
  const twist = [{ kind: 'twist' as const, axis: 'y' as const, angle: 70, extent: 1 }]

  it('deforms non-skinned meshes from the original geometry and restores it with []', () => {
    const root = new Group()
    const original = new BoxGeometry(1, 1, 1, 2, 2, 2)
    const mesh = new Mesh(original, new MeshBasicMaterial())
    const shell = new Mesh(original, new MeshBasicMaterial())
    shell.name = '__zee_shell'
    mesh.add(shell)
    root.add(mesh)
    const originals = new Map<Mesh, BoxGeometry>()
    expect(deformMeshes(root, twist, originals)).toEqual([])
    expect(mesh.geometry).not.toBe(original)
    expect(shell.geometry).toBe(mesh.geometry)
    expect(originals.get(mesh)).toBe(original)
    const once = Array.from(mesh.geometry.getAttribute('position').array)
    // Re-applying starts from the original again (not cumulative).
    deformMeshes(root, twist, originals)
    expect(Array.from(mesh.geometry.getAttribute('position').array)).toEqual(once)
    deformMeshes(root, [], originals)
    expect(mesh.geometry).toBe(original)
    expect(shell.geometry).toBe(original)
    expect(originals.size).toBe(0)
  })

  it('file angles are degrees (applyDeformers takes radians)', () => {
    const mesh = new Mesh(new BoxGeometry(1, 1, 1, 2, 2, 2), new MeshBasicMaterial())
    const want = applyDeformers(mesh.geometry, [{ kind: 'twist', axis: 'y', angle: Math.PI, extent: 1 }])
    deformMeshes(mesh, [{ kind: 'twist', axis: 'y', angle: 180, extent: 1 }], new Map())
    expect(Array.from(mesh.geometry.getAttribute('position').array)).toEqual(Array.from(want.getAttribute('position').array))
    expect(deformersInRadians([{ kind: 'bend', axis: 'x', angle: 90, center: 0, extent: 1 }])[0]).toMatchObject({ angle: Math.PI / 2 })
    expect(deformersInRadians([{ kind: 'taper', axis: 'x', amount: 0.5, extent: 1 }])[0]).toMatchObject({ amount: 0.5 })
  })

  it('skinned meshes keep their geometry and warn', async () => {
    const root = await loadMesh(CHAR, 'file:///')
    const geometry = (root as Mesh).geometry
    const originals = new Map()
    expect(deformMeshes(root, twist, originals)).toEqual([DEFORMERS_SKINNED_WARNING])
    expect(DEFORMERS_SKINNED_WARNING).toBe('Deformers are not applied to skinned meshes in this version')
    expect((root as Mesh).geometry).toBe(geometry)
    expect(deformMeshes(root, [], originals)).toEqual([])
  })
})
