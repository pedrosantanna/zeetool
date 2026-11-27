// Node-safe description of a rig's bone tree for the Stage's rig overlay and the app's panels (three core only).
import type { Bone, Object3D } from 'three'
import { HUMANOID_PARENT } from './humanoid.js'
import { HUMANOID_BONES, type HumanoidBone } from './types.js'

/** VRM 1.0 parent of each humanoid bone; hips -> null. */
export { HUMANOID_PARENT }

export type RigBoneStatus = 'mapped' | 'unmapped' | 'problem'

export interface RigTreeNode {
  /** Bone.name */
  name: string
  /** Nearest ancestor Bone's name. */
  parent: string | null
  /** 0 for root bones. */
  depth: number
  humanoid: HumanoidBone | null
  status: RigBoneStatus
  /** Empty unless status === 'problem'. */
  problems: string[]
}

export interface RigTreeInput {
  root: Object3D
  map: Partial<Record<HumanoidBone, string>>
}

function joinSlots(slots: HumanoidBone[]): string {
  return slots.length <= 2 ? slots.join(' and ') : `${slots.slice(0, -1).join(', ')} and ${slots[slots.length - 1]}`
}

/**
 * Every Bone under `root`, depth first in child order. A bone is 'problem' when it is mapped to two slots
 * ("mapped to leftHand and rightHand") or when its slot's nearest mapped HUMANOID_PARENT slot is not
 * one of its ancestors ("leftHand is not under leftLowerArm").
 */
export function rigTree(input: RigTreeInput): RigTreeNode[] {
  const { root, map } = input
  const slotsByBone = new Map<string, HumanoidBone[]>()
  for (const slot of HUMANOID_BONES) {
    const name = map[slot]
    if (!name) continue
    const list = slotsByBone.get(name)
    if (list) list.push(slot)
    else slotsByBone.set(name, [slot])
  }

  const out: RigTreeNode[] = []
  root.traverse((o) => {
    const bone = o as Bone
    if (!bone.isBone) return
    const ancestors = new Set<string>()
    let parent: string | null = null
    let depth = 0
    for (let p = bone.parent; p; p = p.parent) {
      if (!(p as Bone).isBone) continue
      if (parent === null) parent = p.name
      ancestors.add(p.name)
      depth++
    }
    const slots = slotsByBone.get(bone.name) ?? []
    const problems: string[] = []
    if (slots.length > 1) problems.push(`mapped to ${joinSlots(slots)}`)
    for (const slot of slots) {
      let up = HUMANOID_PARENT[slot]
      while (up && !map[up]) up = HUMANOID_PARENT[up]
      if (up && !ancestors.has(map[up]!)) problems.push(`${slot} is not under ${up}`)
    }
    out.push({
      name: bone.name,
      parent,
      depth,
      humanoid: slots[0] ?? null,
      status: problems.length > 0 ? 'problem' : slots.length > 0 ? 'mapped' : 'unmapped',
      problems,
    })
  })
  return out
}
