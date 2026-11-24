import { describe, expect, it } from 'vitest'
import { HUMANOID_BONES, type HumanoidBone } from '../src/rig/types.js'
import { HUMANOID_PARENT, detectHumanoid, requiredBonesMissing } from '../src/rig/humanoid.js'

const sides = ['Left', 'Right'] as const

describe('HUMANOID_PARENT', () => {
  it('covers every bone with a single root (hips)', () => {
    expect(Object.keys(HUMANOID_PARENT).sort()).toEqual([...HUMANOID_BONES].sort())
    const roots = HUMANOID_BONES.filter((b) => HUMANOID_PARENT[b] === null)
    expect(roots).toEqual(['hips'])
  })
  it('follows the documented hierarchy', () => {
    expect(HUMANOID_PARENT.spine).toBe('hips')
    expect(HUMANOID_PARENT.chest).toBe('spine')
    expect(HUMANOID_PARENT.upperChest).toBe('chest')
    expect(HUMANOID_PARENT.neck).toBe('upperChest')
    expect(HUMANOID_PARENT.head).toBe('neck')
    expect(HUMANOID_PARENT.leftShoulder).toBe('upperChest')
    expect(HUMANOID_PARENT.rightHand).toBe('rightLowerArm')
    expect(HUMANOID_PARENT.leftUpperLeg).toBe('hips')
    expect(HUMANOID_PARENT.rightToes).toBe('rightFoot')
  })
})

function fullMap(names: Record<HumanoidBone, string>) {
  return names
}

describe('detectHumanoid conventions', () => {
  it('Mixamo', () => {
    const m = (n: string) => `mixamorig:${n}`
    const names = [
      m('Hips'), m('Spine'), m('Spine1'), m('Spine2'), m('Neck'), m('Head'), m('HeadTop_End'),
      ...sides.flatMap((s) => [
        m(`${s}Shoulder`), m(`${s}Arm`), m(`${s}ForeArm`), m(`${s}Hand`), m(`${s}HandThumb1`),
        m(`${s}UpLeg`), m(`${s}Leg`), m(`${s}Foot`), m(`${s}ToeBase`), m(`${s}Toe_End`),
      ]),
    ]
    const r = detectHumanoid(names)
    const expected = fullMap({
      hips: m('Hips'), spine: m('Spine'), chest: m('Spine1'), upperChest: m('Spine2'), neck: m('Neck'), head: m('Head'),
      leftShoulder: m('LeftShoulder'), leftUpperArm: m('LeftArm'), leftLowerArm: m('LeftForeArm'), leftHand: m('LeftHand'),
      rightShoulder: m('RightShoulder'), rightUpperArm: m('RightArm'), rightLowerArm: m('RightForeArm'), rightHand: m('RightHand'),
      leftUpperLeg: m('LeftUpLeg'), leftLowerLeg: m('LeftLeg'), leftFoot: m('LeftFoot'), leftToes: m('LeftToeBase'),
      rightUpperLeg: m('RightUpLeg'), rightLowerLeg: m('RightLeg'), rightFoot: m('RightFoot'), rightToes: m('RightToeBase'),
    })
    expect(r.map).toEqual(expected)
    expect(r.matched).toBe(22)
    expect(r.problems).toEqual([])
    expect(requiredBonesMissing(r.map)).toEqual([])
  })

  it('Mixamo without colon (mixamorigHips)', () => {
    const r = detectHumanoid(['mixamorigHips', 'mixamorigLeftUpLeg', 'mixamorigRightLeg'])
    expect(r.map).toEqual({ hips: 'mixamorigHips', leftUpperLeg: 'mixamorigLeftUpLeg', rightLowerLeg: 'mixamorigRightLeg' })
  })

  it('Blender Rigify-like', () => {
    const names = [
      'DEF-pelvis', 'DEF-spine', 'DEF-spine.001', 'DEF-spine.002', 'DEF-neck', 'DEF-head',
      'DEF-shoulder.L', 'DEF-upper_arm.L', 'DEF-forearm.L', 'DEF-hand.L',
      'DEF-shoulder.R', 'DEF-upper_arm.R', 'DEF-forearm.R', 'DEF-hand.R',
      'DEF-thigh.L', 'DEF-shin.L', 'DEF-foot.L', 'DEF-toe.L',
      'DEF-thigh.R', 'DEF-shin.R', 'DEF-foot.R', 'DEF-toe.R',
    ]
    const r = detectHumanoid(names)
    expect(r.matched).toBe(22)
    expect(r.map.hips).toBe('DEF-pelvis')
    expect(r.map.spine).toBe('DEF-spine')
    expect(r.map.chest).toBe('DEF-spine.001')
    expect(r.map.upperChest).toBe('DEF-spine.002')
    expect(r.map.leftUpperArm).toBe('DEF-upper_arm.L')
    expect(r.map.rightLowerArm).toBe('DEF-forearm.R')
    expect(r.map.leftUpperLeg).toBe('DEF-thigh.L')
    expect(r.map.rightLowerLeg).toBe('DEF-shin.R')
    expect(r.map.leftToes).toBe('DEF-toe.L')
    expect(requiredBonesMissing(r.map)).toEqual([])
  })

  it('Quaternius / KayKit-like', () => {
    const names = [
      'Hips', 'Spine', 'Chest', 'UpperChest', 'Neck', 'Head',
      'Shoulder.L', 'UpperArm.L', 'LowerArm.L', 'Hand.L',
      'Shoulder.R', 'UpperArm.R', 'LowerArm.R', 'Hand.R',
      'UpperLeg.L', 'LowerLeg.L', 'Foot.L', 'Toes.L',
      'UpperLeg.R', 'LowerLeg.R', 'Foot.R', 'Toes.R',
    ]
    const r = detectHumanoid(names)
    expect(r.matched).toBe(22)
    expect(r.map.leftUpperArm).toBe('UpperArm.L')
    expect(r.map.rightLowerLeg).toBe('LowerLeg.R')
    expect(r.map.chest).toBe('Chest')
    expect(r.map.upperChest).toBe('UpperChest')
    expect(r.problems).toEqual([])
  })

  it('lowercase suffix side markers (upperarm.l, hand_r)', () => {
    const r = detectHumanoid(['hips', 'upperarm.l', 'hand_r', 'leg_left', 'right_foot'])
    expect(r.map).toEqual({ hips: 'hips', leftUpperArm: 'upperarm.l', rightHand: 'hand_r', leftLowerLeg: 'leg_left', rightFoot: 'right_foot' })
  })

  it('camel-case suffix side markers (UpperArmL, FootRight)', () => {
    const r = detectHumanoid(['UpperArmL', 'FootRight'])
    expect(r.map).toEqual({ leftUpperArm: 'UpperArmL', rightFoot: 'FootRight' })
  })

  it('VRoid J_Bip prefixes', () => {
    const names = [
      'J_Bip_C_Hips', 'J_Bip_C_Spine', 'J_Bip_C_Chest', 'J_Bip_C_UpperChest', 'J_Bip_C_Neck', 'J_Bip_C_Head',
      'J_Bip_L_Shoulder', 'J_Bip_L_UpperArm', 'J_Bip_L_LowerArm', 'J_Bip_L_Hand',
      'J_Bip_R_Shoulder', 'J_Bip_R_UpperArm', 'J_Bip_R_LowerArm', 'J_Bip_R_Hand',
      'J_Bip_L_UpperLeg', 'J_Bip_L_LowerLeg', 'J_Bip_L_Foot', 'J_Bip_L_ToeBase',
      'J_Bip_R_UpperLeg', 'J_Bip_R_LowerLeg', 'J_Bip_R_Foot', 'J_Bip_R_ToeBase',
    ]
    const r = detectHumanoid(names)
    expect(r.matched).toBe(22)
    expect(r.map.leftUpperArm).toBe('J_Bip_L_UpperArm')
    expect(r.map.rightToes).toBe('J_Bip_R_ToeBase')
    expect(r.map.upperChest).toBe('J_Bip_C_UpperChest')
  })

  it('VRM names themselves map to themselves', () => {
    const names = [...HUMANOID_BONES]
    const r = detectHumanoid(names)
    expect(r.matched).toBe(22)
    for (const b of HUMANOID_BONES) expect(r.map[b]).toBe(b)
    expect(r.problems).toEqual([])
  })
})

describe('detectHumanoid tie rules', () => {
  it('Spine / Spine1 / Spine2 -> spine / chest / upperChest', () => {
    const r = detectHumanoid(['Spine2', 'Spine1', 'Spine'])
    expect(r.map).toEqual({ spine: 'Spine', chest: 'Spine1', upperChest: 'Spine2' })
  })
  it('exact Chest beats Spine1 for chest; Spine2 still maps to upperChest', () => {
    const r = detectHumanoid(['Spine', 'Spine1', 'Spine2', 'Chest'])
    expect(r.map.chest).toBe('Chest')
    expect(r.map.spine).toBe('Spine')
    expect(r.map.upperChest).toBe('Spine2')
  })
  it('exact name beats alias (Hips over Pelvis, UpperArm over Arm) regardless of order', () => {
    expect(detectHumanoid(['Pelvis', 'Hips']).map.hips).toBe('Hips')
    expect(detectHumanoid(['Arm.L', 'UpperArm.L']).map.leftUpperArm).toBe('UpperArm.L')
  })
  it('Neck beats Neck1 for neck', () => {
    expect(detectHumanoid(['Neck1', 'Neck']).map.neck).toBe('Neck')
  })
  it('equal candidates resolve to the first in input order (deterministic)', () => {
    const r = detectHumanoid(['a:Hips', 'b:Hips'])
    expect(r.map.hips).toBe('a:Hips')
  })
  it('is deterministic for repeated calls', () => {
    const names = ['Spine1', 'Spine', 'Hips', 'LeftArm', 'Arm.L']
    expect(detectHumanoid(names)).toEqual(detectHumanoid(names))
  })
  it('sided bones need a side; sideless limb names are ignored', () => {
    expect(detectHumanoid(['Hand', 'Foot', 'Arm']).matched).toBe(0)
  })
  it('does not map fingers, toe ends or head tops', () => {
    expect(detectHumanoid(['LeftHandIndex1', 'LeftToe_End', 'HeadTop_End', 'Head_end']).matched).toBe(0)
  })
})

describe('requiredBonesMissing', () => {
  it('lists missing required bones (hands) and ignores optional ones', () => {
    const names = [
      'Hips', 'Spine', 'Head',
      'UpperArm.L', 'LowerArm.L', 'UpperArm.R', 'LowerArm.R',
      'UpperLeg.L', 'LowerLeg.L', 'Foot.L', 'UpperLeg.R', 'LowerLeg.R', 'Foot.R',
    ]
    const r = detectHumanoid(names)
    expect(requiredBonesMissing(r.map)).toEqual(['leftHand', 'rightHand'])
    expect(r.problems.length).toBe(1)
    expect(r.problems[0]).toContain('leftHand')
  })
  it('empty map misses every required bone', () => {
    expect(requiredBonesMissing({})).toEqual([
      'hips', 'spine', 'head', 'leftUpperArm', 'leftLowerArm', 'leftHand', 'rightUpperArm', 'rightLowerArm', 'rightHand',
      'leftUpperLeg', 'leftLowerLeg', 'leftFoot', 'rightUpperLeg', 'rightLowerLeg', 'rightFoot',
    ])
  })
})

describe('non-humanoid rigs (RF4)', () => {
  it('reports the none-matched problem with the bone count', () => {
    const r = detectHumanoid(['Bone', 'Bone.001', 'Tentacle_A', 'Tentacle_B', 'Root'])
    expect(r.matched).toBe(0)
    expect(r.map).toEqual({})
    expect(r.problems).toEqual(['No humanoid bone map: 5 bones, none matched'])
  })
  it('handles an empty list', () => {
    expect(detectHumanoid([]).problems).toEqual(['No humanoid bone map: 0 bones, none matched'])
  })
})
