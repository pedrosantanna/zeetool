// Procedural rigged mannequin (Node-safe: three core + BufferGeometryUtils only, no renderer, no DOM).
//
// Conventions (Phase 3 global constraints): Y up, meters, the character faces +Z, feet on y = 0, left side
// on +X. Bind pose = T-pose (arms along ±X). Bones carry VRM 1.0 humanoid names and encode the bind pose
// with POSITIONS ONLY: every rest quaternion is identity and every scale is 1, so loop clips
// (rig/loops.ts) can write absolute local rotations.
//
// Geometry: capsules (limbs, neck, feet), scaled spheres (head, hands, deltoids) and one tapered
// CylinderGeometry whose rings are reshaped to an elliptical torso profile, merged with mergeGeometries.
// Two geometry groups: 0 = skin (head, neck, forearms, hands), 1 = outfit (torso, deltoids, upper arms,
// legs, feet). The mesh gets two MeshBasicMaterial PLACEHOLDERS named `zee-skin` / `zee-outfit` carrying
// the colors; the Stage replaces them with node materials when it loads the character (Task 3.6).
//
// Skinning: every part belongs to a bone chain (spine, left/right arm, left/right leg, left/right foot).
// A chain is a 1D coordinate along its axis with joint edges c_0 < c_1 < … and one bone per interval.
// With E_k = smoothstep over [c_k − BLEND, c_k + BLEND], interval weights are 1 − E_0, E_{k−1} − E_k, …,
// E_{n−1}: they telescope to exactly 1 and are never negative (RF2). At most 4 influences are kept and
// renormalized.
import {
  Bone,
  BufferAttribute,
  BufferGeometry,
  CapsuleGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Matrix4,
  MeshBasicMaterial,
  Quaternion,
  Skeleton,
  SkinnedMesh,
  SphereGeometry,
  Vector3,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { HUMANOID_BONES, type CharacterParams, type CharacterStyle, type HumanoidBone } from './types.js'

export interface MannequinResult {
  mesh: SkinnedMesh
  skeleton: Skeleton
  bones: Record<HumanoidBone, Bone>
  /** Measured height in meters (top of the head; the feet are at y = 0). */
  height: number
}

/**
 * Bone hierarchy (same relation as HUMANOID_PARENT in humanoid.ts, kept private here so this module does not
 * depend on the detection code; a test asserts both tables are equal).
 */
export const MANNEQUIN_PARENT: Record<HumanoidBone, HumanoidBone | null> = {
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

interface StyleSpec {
  headsTall: number
  segments: number
  flat: boolean
  /** neck length as a fraction of head height */
  neck: number
  /** head half-width / half-depth as fractions of head height */
  headW: number
  headD: number
  /** limb radius multiplier */
  limb: number
  /** arm length multiplier */
  arm: number
  /** hand and foot size multiplier */
  extremity: number
}

const STYLES: Record<CharacterStyle, StyleSpec> = {
  stylized: { headsTall: 4.5, segments: 16, flat: false, neck: 0.18, headW: 0.45, headD: 0.47, limb: 1.15, arm: 0.92, extremity: 1.2 },
  realistic: { headsTall: 7.5, segments: 24, flat: false, neck: 0.3, headW: 0.39, headD: 0.46, limb: 1, arm: 1, extremity: 1 },
  videogame: { headsTall: 6, segments: 6, flat: true, neck: 0.25, headW: 0.42, headD: 0.46, limb: 1.05, arm: 1, extremity: 1.1 },
}

/** Half-width (meters) of the smooth weight transition around every joint. */
const BLEND = 0.06
/** Reference height for the width formulas (they are meters at 1.70 m and scale with the height). */
const REFERENCE_HEIGHT = 1.7

const clamp = (v: number, lo: number, hi: number, fallback: number) =>
  Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback

export interface MannequinProportions {
  height: number
  headHeight: number
  /** hip-joint height (top of the leg) = leg share × height, limited so the torso keeps ≥ 20 % of the height */
  hipJointY: number
  kneeY: number
  ankleY: number
  hipsY: number
  spineY: number
  chestY: number
  upperChestY: number
  neckY: number
  headY: number
  shoulderY: number
  /** distance between the shoulder joints (upper-arm bones) */
  shoulderWidth: number
  /** pelvis width at the hip joints */
  hipsWidth: number
  /** 0.7–1.4 limb radius factor from build */
  limbScale: number
  legX: number
  clavicleX: number
  elbowX: number
  wristX: number
  handLength: number
  footLength: number
  toesZ: number
  toesY: number
  radii: { upperArm: number; lowerArm: number; thigh: number; shin: number; neck: number; foot: number }
}

/** The proportion formulas, separate from the mesh so the Stage and the loops can use the joint heights. */
export function mannequinProportions(style: CharacterStyle, params: CharacterParams): MannequinProportions {
  const st = STYLES[style] ?? STYLES.realistic
  const height01 = clamp(params.height, 0, 1, 0.5)
  const build = clamp(params.build, 0, 1, 0.5)
  const g = clamp(params.genderPresentation, -1, 1, 0)
  const headScale = clamp(params.headScale, 0, 1, 0.5)
  const legLength = clamp(params.legLength, 0, 1, 0.5)
  const shoulderParam = clamp(params.shoulderWidth, 0, 1, 0.5)

  const H = 1.45 + 0.5 * height01
  const hs = H / REFERENCE_HEIGHT
  const limbScale = 0.7 + 0.7 * build
  const headHeight = (H / st.headsTall) * (1 + 0.5 * (headScale - 0.5))
  const neckLen = st.neck * headHeight
  const chinY = H - headHeight
  const headY = chinY + 0.12 * headHeight
  const neckY = chinY - neckLen
  const hipJointY = Math.min((0.45 + 0.1 * legLength) * H, neckY - 0.2 * H)
  const T = neckY - hipJointY
  const shoulderWidth = (0.3 + 0.12 * shoulderParam - 0.04 * g) * hs
  const hipsWidth = (0.26 + 0.08 * build + 0.04 * g) * hs
  const sh = shoulderWidth / 2

  const footLength = 0.152 * H * st.extremity
  const ankleY = 0.043 * H * st.extremity
  const kneeY = ankleY + 0.5 * (hipJointY - ankleY)
  const body = H - headHeight
  const upperArmLen = 0.19 * body * st.arm
  const lowerArmLen = 0.16 * body * st.arm
  const handLength = 0.11 * body * st.arm * st.extremity

  const r = hs * limbScale * st.limb
  const radii = {
    upperArm: 0.044 * r * (1 - 0.06 * g),
    lowerArm: 0.036 * r * (1 - 0.04 * g),
    thigh: 0.066 * r * (1 + 0.06 * g),
    shin: 0.05 * r,
    neck: 0.048 * hs * (0.8 + 0.4 * build) * st.limb,
    foot: ankleY * 0.56,
  }
  const toesZ = 0.56 * footLength
  return {
    height: H,
    headHeight,
    hipJointY,
    kneeY,
    ankleY,
    hipsY: hipJointY + 0.1 * T,
    spineY: hipJointY + 0.3 * T,
    chestY: hipJointY + 0.52 * T,
    upperChestY: hipJointY + 0.74 * T,
    neckY,
    headY,
    shoulderY: hipJointY + 0.9 * T,
    shoulderWidth,
    hipsWidth,
    limbScale,
    legX: hipsWidth * 0.3,
    clavicleX: sh * 0.22,
    elbowX: sh + upperArmLen,
    wristX: sh + upperArmLen + lowerArmLen,
    handLength,
    footLength,
    toesZ,
    toesY: radii.foot * 0.8,
    radii,
  }
}

// ---------- skinning chains ----------

interface Chain {
  coord: (p: Vector3) => number
  edges: number[]
  bones: HumanoidBone[]
}

function smooth(t: number, edge: number): number {
  const s = Math.min(1, Math.max(0, (t - edge + BLEND) / (2 * BLEND)))
  return s * s * (3 - 2 * s)
}

const BONE_INDEX = new Map<HumanoidBone, number>(HUMANOID_BONES.map((b, i) => [b, i]))

/** Writes skinIndex/skinWeight (4 influences, normalized) for every vertex of a part. */
function skinPart(geo: BufferGeometry, chain: Chain): void {
  const pos = geo.getAttribute('position')
  const n = pos.count
  const indices = new Uint16Array(n * 4)
  const weights = new Float32Array(n * 4)
  const v = new Vector3()
  const ws: number[] = new Array(chain.bones.length)
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(pos, i)
    const t = chain.coord(v)
    let prev = 1
    for (let k = 0; k < chain.edges.length; k++) {
      const e = smooth(t, chain.edges[k]!)
      ws[k] = prev - e
      prev = e
    }
    ws[chain.edges.length] = prev
    const ranked = chain.bones
      .map((bone, k) => ({ bone, w: Math.max(0, ws[k]!) }))
      .sort((a, b) => b.w - a.w || BONE_INDEX.get(a.bone)! - BONE_INDEX.get(b.bone)!)
      .slice(0, 4)
    let sum = 0
    for (const r of ranked) sum += r.w
    if (!(sum > 0)) {
      ranked[0]!.w = 1
      sum = 1
    }
    for (let c = 0; c < 4; c++) {
      const r = ranked[c]
      indices[i * 4 + c] = r ? BONE_INDEX.get(r.bone)! : 0
      weights[i * 4 + c] = r ? r.w / sum : 0
    }
  }
  geo.setAttribute('skinIndex', new BufferAttribute(indices, 4))
  geo.setAttribute('skinWeight', new BufferAttribute(weights, 4))
}

// ---------- geometry helpers ----------

const Y_TO_X = new Matrix4().makeRotationZ(-Math.PI / 2)
const Y_TO_Z = new Matrix4().makeRotationX(Math.PI / 2)

/** Capsule whose spherical-cap centres are a and b (axis along ±X, ±Y or ±Z). */
function capsule(radius: number, a: Vector3, b: Vector3, seg: number, axis: 'x' | 'y' | 'z'): BufferGeometry {
  const len = a.distanceTo(b)
  const capSegments = Math.max(2, Math.round(seg / 4))
  const heightSegments = Math.max(2, Math.round(seg / 3))
  const geo = new CapsuleGeometry(radius, len, capSegments, seg, heightSegments)
  if (axis === 'x') geo.applyMatrix4(Y_TO_X)
  else if (axis === 'z') geo.applyMatrix4(Y_TO_Z)
  const mid = a.clone().add(b).multiplyScalar(0.5)
  geo.translate(mid.x, mid.y, mid.z)
  return geo
}

function ellipsoid(center: Vector3, rx: number, ry: number, rz: number, seg: number): BufferGeometry {
  const geo = new SphereGeometry(1, seg, Math.max(4, Math.round(seg * 0.75)))
  geo.applyMatrix4(new Matrix4().makeScale(rx, ry, rz))
  geo.translate(center.x, center.y, center.z)
  return geo
}

/** Averages normals of vertices that share a position (the UV seam of a reshaped cylinder). */
function weldSeamNormals(geo: BufferGeometry): void {
  const pos = geo.getAttribute('position')
  const nrm = geo.getAttribute('normal')
  const groups = new Map<string, number[]>()
  for (let i = 0; i < pos.count; i++) {
    const key = `${Math.round(pos.getX(i) * 1e6)},${Math.round(pos.getY(i) * 1e6)},${Math.round(pos.getZ(i) * 1e6)}`
    const list = groups.get(key)
    if (list) list.push(i)
    else groups.set(key, [i])
  }
  const acc = new Vector3()
  for (const list of groups.values()) {
    if (list.length < 2) continue
    acc.set(0, 0, 0)
    for (const i of list) acc.x += nrm.getX(i), acc.y += nrm.getY(i), acc.z += nrm.getZ(i)
    acc.normalize()
    for (const i of list) nrm.setXYZ(i, acc.x, acc.y, acc.z)
  }
}

interface ProfileKey {
  y: number
  rx: number
  rz: number
}

/** Tapered CylinderGeometry reshaped to an elliptical cross-section that follows `keys`, rounded at both ends. */
function torso(keys: ProfileKey[], bottomY: number, topY: number, seg: number): BufferGeometry {
  const heightSegments = Math.max(6, seg)
  const geo = new CylinderGeometry(1, 1, 1, seg, heightSegments, true)
  const pos = geo.getAttribute('position')
  const first = keys[0]!
  const last = keys[keys.length - 1]!
  const profile = (y: number): { rx: number; rz: number } => {
    let rx: number
    let rz: number
    if (y <= first.y) {
      rx = first.rx
      rz = first.rz
      const d = (y - bottomY) / (first.y - bottomY)
      const f = Math.sqrt(Math.max(0, 1 - (1 - d) * (1 - d)))
      return { rx: rx * Math.max(0.03, f), rz: rz * Math.max(0.03, f) }
    }
    if (y >= last.y) {
      const d = (topY - y) / (topY - last.y)
      const f = Math.sqrt(Math.max(0, 1 - (1 - d) * (1 - d)))
      return { rx: last.rx * Math.max(0.03, f), rz: last.rz * Math.max(0.03, f) }
    }
    let k = 0
    while (keys[k + 1]!.y < y) k++
    const a = keys[k]!
    const b = keys[k + 1]!
    const u = (y - a.y) / (b.y - a.y)
    const s = (1 - Math.cos(Math.PI * u)) / 2
    rx = a.rx + (b.rx - a.rx) * s
    rz = a.rz + (b.rz - a.rz) * s
    return { rx, rz }
  }
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getY(i) + 0.5 // 0 bottom … 1 top
    const eased = (1 - Math.cos(Math.PI * u)) / 2 // rings denser at the rounded ends
    const y = bottomY + (topY - bottomY) * eased
    const { rx, rz } = profile(y)
    pos.setXYZ(i, pos.getX(i) * rx, y, pos.getZ(i) * rz)
  }
  geo.computeVertexNormals()
  weldSeamNormals(geo)
  return geo
}

function prepare(geo: BufferGeometry, flat: boolean): BufferGeometry {
  if (!flat) return geo
  const out = geo.toNonIndexed()
  geo.dispose()
  out.deleteAttribute('normal')
  out.computeVertexNormals()
  return out
}

// ---------- builder ----------

export function buildMannequin(
  style: CharacterStyle,
  params: CharacterParams,
  colors: { skin: string; outfit: string },
): MannequinResult {
  const st = STYLES[style] ?? STYLES.realistic
  const p = mannequinProportions(style, params)
  const g = clamp(params.genderPresentation, -1, 1, 0)
  const build = clamp(params.build, 0, 1, 0.5)
  const seg = st.segments
  const hs = p.height / REFERENCE_HEIGHT
  const sh = p.shoulderWidth / 2
  const hh = p.hipsWidth / 2
  const T = p.neckY - p.hipJointY

  // chains
  const spine: Chain = {
    coord: (v) => v.y,
    edges: [p.spineY, p.chestY, p.upperChestY, p.neckY, p.headY],
    bones: ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head'],
  }
  const torsoChain: Chain = { coord: spine.coord, edges: spine.edges.slice(0, 3), bones: spine.bones.slice(0, 4) }
  const neckChain: Chain = { coord: spine.coord, edges: [p.neckY, p.headY], bones: ['upperChest', 'neck', 'head'] }
  const headChain: Chain = { coord: spine.coord, edges: [p.headY], bones: ['neck', 'head'] }
  const arm = (side: 1 | -1): Chain => {
    const s = side === 1 ? 'left' : 'right'
    return {
      coord: (v) => side * v.x,
      edges: [p.clavicleX, sh, p.elbowX, p.wristX],
      bones: ['upperChest', `${s}Shoulder`, `${s}UpperArm`, `${s}LowerArm`, `${s}Hand`] as HumanoidBone[],
    }
  }
  const leg = (side: 1 | -1): Chain => {
    const s = side === 1 ? 'left' : 'right'
    return {
      coord: (v) => -v.y,
      edges: [-p.hipJointY, -p.kneeY, -p.ankleY],
      bones: ['hips', `${s}UpperLeg`, `${s}LowerLeg`, `${s}Foot`] as HumanoidBone[],
    }
  }
  const foot = (side: 1 | -1): Chain => {
    const s = side === 1 ? 'left' : 'right'
    return { coord: (v) => v.z, edges: [p.toesZ], bones: [`${s}Foot`, `${s}Toes`] as HumanoidBone[] }
  }

  const skinParts: BufferGeometry[] = []
  const outfitParts: BufferGeometry[] = []
  const add = (list: BufferGeometry[], geo: BufferGeometry, chain: Chain) => {
    skinPart(geo, chain)
    list.push(prepare(geo, st.flat))
  }

  // head (skin): ellipsoid whose top pole is exactly at the total height
  const headCenter = new Vector3(0, p.height - p.headHeight / 2, 0.02 * p.headHeight)
  add(skinParts, ellipsoid(headCenter, p.headHeight * st.headW, p.headHeight / 2, p.headHeight * st.headD, seg), headChain)
  // neck (skin): from inside the torso to inside the head
  add(skinParts, capsule(p.radii.neck, new Vector3(0, p.neckY - 0.05 * T, 0), new Vector3(0, p.headY, 0), seg, 'y'), neckChain)

  // torso (outfit)
  const bt = 0.75 + 0.6 * build
  const chestHalf = sh * (0.74 + 0.18 * build)
  const waistHalf = (hh + (chestHalf - hh) * 0.45) * (0.92 - 0.05 * g)
  const keys: ProfileKey[] = [
    { y: p.hipJointY, rx: hh, rz: (0.1 + 0.008 * g) * hs * bt },
    { y: p.hipJointY + 0.18 * T, rx: hh * 0.97, rz: (0.098 + 0.006 * g) * hs * bt },
    { y: p.hipJointY + 0.42 * T, rx: waistHalf, rz: 0.088 * hs * bt },
    { y: p.hipJointY + 0.68 * T, rx: chestHalf, rz: (0.105 + 0.012 * Math.max(0, g) + 0.004 * g) * hs * bt },
    { y: p.shoulderY, rx: sh * 0.86, rz: 0.085 * hs * bt },
  ]
  add(outfitParts, torso(keys, p.hipJointY - 0.14 * T, p.neckY + 0.03 * T, seg), torsoChain)

  for (const side of [1, -1] as const) {
    const a = arm(side)
    const x = (v: number) => side * v
    // deltoid (outfit)
    const dr = p.radii.upperArm * 1.28
    add(outfitParts, ellipsoid(new Vector3(x(sh - 0.25 * dr), p.shoulderY + 0.1 * dr, 0), dr * 1.1, dr, dr, seg), a)
    // upper arm (outfit sleeve), forearm and hand (skin)
    add(outfitParts, capsule(p.radii.upperArm, new Vector3(x(sh), p.shoulderY, 0), new Vector3(x(p.elbowX), p.shoulderY, 0), seg, 'x'), a)
    add(skinParts, capsule(p.radii.lowerArm, new Vector3(x(p.elbowX), p.shoulderY, 0), new Vector3(x(p.wristX), p.shoulderY, 0), seg, 'x'), a)
    const handCenter = new Vector3(x(p.wristX + p.handLength * 0.45), p.shoulderY, 0)
    const handHalfW = 0.043 * hs * st.extremity * (0.85 + 0.3 * build)
    add(skinParts, ellipsoid(handCenter, p.handLength * 0.55, p.radii.lowerArm * 0.85, handHalfW, seg), a)

    // legs (outfit)
    const l = leg(side)
    const lx = side * p.legX
    add(outfitParts, capsule(p.radii.thigh, new Vector3(lx, p.kneeY, 0), new Vector3(lx, p.hipJointY, 0), seg, 'y'), l)
    // keep the shin cap above the sole so the foot stays the lowest point
    const shinBottom = Math.max(p.ankleY, p.radii.shin + 0.25 * p.radii.foot)
    add(outfitParts, capsule(p.radii.shin, new Vector3(lx, shinBottom, 0), new Vector3(lx, p.kneeY, 0), seg, 'y'), l)
    // foot (outfit): capsule along +Z, sole at y = 0, heel behind the ankle
    const fr = p.radii.foot
    const heel = -0.22 * p.footLength + fr
    const toe = 0.78 * p.footLength - fr
    const footGeo = capsule(fr, new Vector3(0, 0, heel), new Vector3(0, 0, toe), seg, 'z')
    footGeo.applyMatrix4(new Matrix4().makeScale(1.12 * (0.9 + 0.2 * build), 1, 1))
    footGeo.translate(lx, fr, 0)
    // low radial counts may leave no vertex exactly at the sole: drop the foot onto y = 0 itself so the head keeps
    // its exact height
    footGeo.computeBoundingBox()
    footGeo.translate(0, -footGeo.boundingBox!.min.y, 0)
    add(outfitParts, footGeo, foot(side))
  }

  const skinGeo = mergeGeometries(skinParts, false)
  const outfitGeo = mergeGeometries(outfitParts, false)
  for (const part of [...skinParts, ...outfitParts]) part.dispose()
  if (!skinGeo || !outfitGeo) throw new Error('Mannequin geometry could not be merged')
  const geometry = mergeGeometries([skinGeo, outfitGeo], true)
  skinGeo.dispose()
  outfitGeo.dispose()
  if (!geometry) throw new Error('Mannequin geometry could not be merged')
  if (!geometry.getAttribute('uv')) {
    geometry.setAttribute('uv', new Float32BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 2), 2))
  }

  // ground the soles exactly (polygonal caps can sit a hair above y = 0)
  geometry.computeBoundingBox()
  const lift = -geometry.boundingBox!.min.y
  if (lift !== 0) geometry.translate(0, lift, 0)
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()

  // bones: world rest positions, identity rotations
  const world: Record<HumanoidBone, Vector3> = {
    hips: new Vector3(0, p.hipsY, 0),
    spine: new Vector3(0, p.spineY, 0),
    chest: new Vector3(0, p.chestY, 0),
    upperChest: new Vector3(0, p.upperChestY, 0),
    neck: new Vector3(0, p.neckY, 0),
    head: new Vector3(0, p.headY, 0),
    leftShoulder: new Vector3(p.clavicleX, p.shoulderY, 0),
    leftUpperArm: new Vector3(sh, p.shoulderY, 0),
    leftLowerArm: new Vector3(p.elbowX, p.shoulderY, 0),
    leftHand: new Vector3(p.wristX, p.shoulderY, 0),
    rightShoulder: new Vector3(-p.clavicleX, p.shoulderY, 0),
    rightUpperArm: new Vector3(-sh, p.shoulderY, 0),
    rightLowerArm: new Vector3(-p.elbowX, p.shoulderY, 0),
    rightHand: new Vector3(-p.wristX, p.shoulderY, 0),
    leftUpperLeg: new Vector3(p.legX, p.hipJointY, 0),
    leftLowerLeg: new Vector3(p.legX, p.kneeY, 0),
    leftFoot: new Vector3(p.legX, p.ankleY, 0),
    leftToes: new Vector3(p.legX, p.toesY, p.toesZ),
    rightUpperLeg: new Vector3(-p.legX, p.hipJointY, 0),
    rightLowerLeg: new Vector3(-p.legX, p.kneeY, 0),
    rightFoot: new Vector3(-p.legX, p.ankleY, 0),
    rightToes: new Vector3(-p.legX, p.toesY, p.toesZ),
  }
  for (const name of HUMANOID_BONES) world[name].y += lift

  const bones = {} as Record<HumanoidBone, Bone>
  for (const name of HUMANOID_BONES) {
    const bone = new Bone()
    bone.name = name
    bones[name] = bone
  }
  const materials = [
    new MeshBasicMaterial({ name: 'zee-skin', color: new Color(colors.skin) }),
    new MeshBasicMaterial({ name: 'zee-outfit', color: new Color(colors.outfit) }),
  ]
  for (const m of materials) m.userData.flatShading = st.flat
  const mesh = new SkinnedMesh(geometry, materials)
  mesh.name = 'zee-mannequin'
  mesh.userData.zeeMannequin = { style, flatShading: st.flat }
  for (const name of HUMANOID_BONES) {
    const parent = MANNEQUIN_PARENT[name]
    const bone = bones[name]
    bone.position.copy(world[name])
    if (parent) bone.position.sub(world[parent])
    bone.quaternion.copy(new Quaternion())
    ;(parent ? bones[parent] : mesh).add(bone)
  }
  mesh.updateMatrixWorld(true)
  const skeleton = new Skeleton(HUMANOID_BONES.map((n) => bones[n]))
  mesh.bind(skeleton)

  return { mesh, skeleton, bones, height: geometry.boundingBox!.max.y }
}
