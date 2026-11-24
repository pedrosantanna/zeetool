// Humanoid bone detection (Node-safe: no three import). Maps arbitrary skeleton bone names to VRM 1.0 names.
//
// Detection is deterministic and independent of any hash/iteration order:
//   1. Each name is parsed into { side, core }: namespace (`mixamorig:`), `def-` and VRoid `j_bip_{c,l,r}_`
//      prefixes are stripped; a side marker (`L/R/left/right`) is read from a prefix or suffix token
//      (`LeftArm`, `upper_arm.L`, `UpperArmL`, `leg_left`); the rest is lowercased with separators removed.
//   2. The core is looked up in an alias table. Each hit has a rank: 0 = exact (VRM/Quaternius/KayKit/Mixamo
//      canonical name), 1 = alias or ordinal pattern (`Pelvis`, `Arm`, `Spine1`, `thigh`).
//   3. Tie rules when several source bones match one target, in order:
//        a. lower rank wins (`Hips` over `Pelvis`, `UpperArm.L` over `Arm.L`, `Chest` over `Spine1`, `Neck` over `Neck1`);
//        b. shorter core wins (closest to the root by name: `Spine` over `Spine001`);
//        c. earlier position in the input list wins.
//      Spine ordinals map root-first: `spine`/`spine0` -> spine, `spine1` -> chest, `spine2` -> upperChest;
//      higher ordinals are ignored. (If a rig has `Spine1` but no `Spine`, spine stays unmapped.)
//   4. Sided bones (shoulder, arm, leg, hand, foot, toes) need a side; central bones must have none.
import { HUMANOID_BONES, type HumanoidBone } from './types.js'

export const HUMANOID_PARENT: Record<HumanoidBone, HumanoidBone | null> = {
  hips: null,
  spine: 'hips',
  chest: 'spine',
  upperChest: 'chest',
  neck: 'upperChest',
  head: 'neck',
  leftShoulder: 'upperChest',
  leftUpperArm: 'leftShoulder',
  leftLowerArm: 'leftUpperArm',
  leftHand: 'leftLowerArm',
  rightShoulder: 'upperChest',
  rightUpperArm: 'rightShoulder',
  rightLowerArm: 'rightUpperArm',
  rightHand: 'rightLowerArm',
  leftUpperLeg: 'hips',
  leftLowerLeg: 'leftUpperLeg',
  leftFoot: 'leftLowerLeg',
  leftToes: 'leftFoot',
  rightUpperLeg: 'hips',
  rightLowerLeg: 'rightUpperLeg',
  rightFoot: 'rightLowerLeg',
  rightToes: 'rightFoot',
}

const REQUIRED: ReadonlySet<HumanoidBone> = new Set<HumanoidBone>([
  'hips', 'spine', 'head',
  'leftUpperArm', 'leftLowerArm', 'leftHand', 'rightUpperArm', 'rightLowerArm', 'rightHand',
  'leftUpperLeg', 'leftLowerLeg', 'leftFoot', 'rightUpperLeg', 'rightLowerLeg', 'rightFoot',
])

type Side = 'left' | 'right'
type Hit = { bone: HumanoidBone; rank: number }

const CENTRAL: Record<string, [HumanoidBone, number]> = {
  hips: ['hips', 0], pelvis: ['hips', 1], hip: ['hips', 1],
  spine: ['spine', 0], chest: ['chest', 0], upperchest: ['upperChest', 0],
  neck: ['neck', 0], head: ['head', 0],
}

// base name (without Left/Right) -> [limb part, rank]
const SIDED: Record<string, [string, number]> = {
  shoulder: ['Shoulder', 0], clavicle: ['Shoulder', 1], collar: ['Shoulder', 1], collarbone: ['Shoulder', 1],
  upperarm: ['UpperArm', 0], arm: ['UpperArm', 1], uparm: ['UpperArm', 1],
  lowerarm: ['LowerArm', 0], forearm: ['LowerArm', 0], lowarm: ['LowerArm', 1],
  hand: ['Hand', 0], wrist: ['Hand', 1],
  upperleg: ['UpperLeg', 0], upleg: ['UpperLeg', 0], thigh: ['UpperLeg', 1],
  lowerleg: ['LowerLeg', 0], shin: ['LowerLeg', 1], calf: ['LowerLeg', 1], leg: ['LowerLeg', 1],
  foot: ['Foot', 0], ankle: ['Foot', 1],
  toes: ['Toes', 0], toe: ['Toes', 1], toebase: ['Toes', 1], ball: ['Toes', 1],
}

const SIDE_TOKENS: Record<string, Side> = { l: 'left', left: 'left', r: 'right', right: 'right' }

function parse(raw: string): { side: Side | null; core: string } {
  let s = raw.slice(raw.lastIndexOf(':') + 1) // drop namespace (`mixamorig:`)
  s = s.replace(/^mixamorig\d*[_.-]?/i, '')
  let side: Side | null = null
  const vroid = /^j_bip_([clr])_/i.exec(s)
  if (vroid) {
    s = s.slice(vroid[0].length)
    const c = vroid[1]!.toLowerCase()
    side = c === 'l' ? 'left' : c === 'r' ? 'right' : null
  }
  s = s.replace(/^def[-_]/i, '')
  if (!side) {
    const tokens = s.split(/[_.\-\s]+/).filter(Boolean)
    if (tokens.length > 1) {
      const first = SIDE_TOKENS[tokens[0]!.toLowerCase()]
      const last = SIDE_TOKENS[tokens[tokens.length - 1]!.toLowerCase()]
      if (first) { side = first; tokens.shift() }
      else if (last) { side = last; tokens.pop() }
    }
    s = tokens.join('')
    if (!side) {
      const pre = /^(left|right)(?=.)/i.exec(s)
      const suf = /[a-z0-9](Left|Right|L|R)$/.exec(s)
      if (pre) { side = pre[1]!.toLowerCase() as Side; s = s.slice(pre[0].length) }
      else if (suf) {
        side = suf[1]![0]!.toLowerCase() === 'l' ? 'left' : 'right'
        s = s.slice(0, s.length - suf[1]!.length)
      }
    }
  }
  return { side, core: s.toLowerCase().replace(/[^a-z0-9]/g, '') }
}

function classify(side: Side | null, core: string): Hit | null {
  if (!core) return null
  if (!side) {
    const c = CENTRAL[core]
    if (c) return { bone: c[0], rank: c[1] }
    const o = /^(spine|neck)0*(\d+)?$/.exec(core)
    if (o) {
      const n = o[2] === undefined ? 0 : Number(o[2])
      if (o[1] === 'spine') {
        if (n === 0) return { bone: 'spine', rank: 1 }
        if (n === 1) return { bone: 'chest', rank: 1 }
        if (n === 2) return { bone: 'upperChest', rank: 1 }
      } else if (n <= 1) return { bone: 'neck', rank: 1 }
    }
    return null
  }
  const e = SIDED[core]
  if (!e) return null
  return { bone: `${side}${e[0]}` as HumanoidBone, rank: e[1] }
}

export function detectHumanoid(boneNames: string[]): {
  map: Partial<Record<HumanoidBone, string>>
  matched: number
  problems: string[]
} {
  const best = new Map<HumanoidBone, { name: string; rank: number; len: number }>()
  for (const name of boneNames) {
    const { side, core } = parse(name)
    const hit = classify(side, core)
    if (!hit) continue
    const cur = best.get(hit.bone)
    // Strict `<` keeps the earlier input on equal rank and length (rule c).
    if (!cur || hit.rank < cur.rank || (hit.rank === cur.rank && core.length < cur.len)) {
      best.set(hit.bone, { name, rank: hit.rank, len: core.length })
    }
  }
  const map: Partial<Record<HumanoidBone, string>> = {}
  for (const b of HUMANOID_BONES) {
    const v = best.get(b)
    if (v) map[b] = v.name
  }
  const matched = Object.keys(map).length
  const problems: string[] = []
  if (matched === 0) problems.push(`No humanoid bone map: ${boneNames.length} bones, none matched`)
  else {
    const missing = requiredBonesMissing(map)
    if (missing.length) problems.push(`Missing required humanoid bones: ${missing.join(', ')}`)
  }
  return { map, matched, problems }
}

export function requiredBonesMissing(map: Partial<Record<HumanoidBone, string>>): HumanoidBone[] {
  return HUMANOID_BONES.filter((b) => REQUIRED.has(b) && !map[b])
}
