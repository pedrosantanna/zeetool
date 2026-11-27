import { Bone } from 'three'
import { describe, expect, it } from 'vitest'
import { HUMANOID_PARENT } from '../src/rig/humanoid.js'
import { buildMannequin } from '../src/rig/mannequin.js'
import { rigTree } from '../src/rig/tree.js'
import { HUMANOID_BONES, type HumanoidBone } from '../src/rig/types.js'

const PARAMS = { height: 0.5, build: 0.5, genderPresentation: 0, headScale: 0.5, legLength: 0.5, shoulderWidth: 0.5 }

function mannequin() {
  const { mesh, bones } = buildMannequin('realistic', PARAMS, { skin: '#e8b996', outfit: '#3b5bdb' })
  const map: Partial<Record<HumanoidBone, string>> = {}
  for (const b of HUMANOID_BONES) map[b] = bones[b].name
  return { root: mesh, bones, map }
}

describe('rigTree', () => {
  it('lists every mannequin bone depth first with parents', () => {
    const { root, map } = mannequin()
    const nodes = rigTree({ root, map })
    expect(nodes).toHaveLength(HUMANOID_BONES.length)
    expect(nodes[0]).toMatchObject({ name: 'hips', parent: null, depth: 0 })
    const seen = new Set<string>()
    for (const n of nodes) {
      if (n.parent !== null) expect(seen.has(n.parent), `${n.name} after ${n.parent}`).toBe(true)
      seen.add(n.name)
    }
    expect(nodes.find((n) => n.name === 'spine')).toMatchObject({ parent: 'hips', depth: 1 })
    expect(nodes.every((n) => n.status === 'mapped' && n.problems.length === 0)).toBe(true)
  })

  it('marks humanoid bones mapped and extra bones unmapped', () => {
    const { root, bones, map } = mannequin()
    const tail = new Bone()
    tail.name = 'tail'
    bones.hips.add(tail)
    const nodes = rigTree({ root, map })
    expect(nodes.find((n) => n.name === 'tail')).toMatchObject({ status: 'unmapped', humanoid: null, parent: 'hips' })
    expect(nodes.find((n) => n.name === 'head')).toMatchObject({ status: 'mapped', humanoid: 'head' })
  })

  it('flags a bone mapped to two slots', () => {
    const { root, bones, map } = mannequin()
    map.rightHand = bones.leftHand.name
    const node = rigTree({ root, map }).find((n) => n.name === bones.leftHand.name)!
    expect(node.status).toBe('problem')
    expect(node.problems).toContain('mapped to leftHand and rightHand')
  })

  it('flags a slot outside its parent chain', () => {
    const { root, bones, map } = mannequin()
    map.leftHand = bones.rightHand.name
    delete map.rightHand
    const node = rigTree({ root, map }).find((n) => n.name === bones.rightHand.name)!
    expect(node.status).toBe('problem')
    expect(node.problems).toContain('leftHand is not under leftLowerArm')
  })

  it('HUMANOID_PARENT covers every humanoid bone', () => {
    expect(Object.keys(HUMANOID_PARENT).sort()).toEqual([...HUMANOID_BONES].sort())
    expect(HUMANOID_BONES.filter((b) => HUMANOID_PARENT[b] === null)).toEqual(['hips'])
  })
})
