import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { BufferAttribute, type MeshBasicMaterial, Quaternion, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { buildMannequin, MANNEQUIN_PARENT, mannequinProportions } from '../src/rig/mannequin.js'
import { CHARACTER_STYLES, HUMANOID_BONES, type CharacterParams, type CharacterStyle } from '../src/rig/types.js'

const COLORS = { skin: '#e8b996', outfit: '#3b5bdb' }
const DEFAULTS: CharacterParams = { height: 0.5, build: 0.5, genderPresentation: 0, headScale: 0.5, legLength: 0.5, shoulderWidth: 0.5 }
const humanoidFile = fileURLToPath(new URL('../src/rig/humanoid.ts', import.meta.url))

function params(over: Partial<CharacterParams> = {}): CharacterParams {
  return { ...DEFAULTS, ...over }
}

/** RF2 / Review Focus 2: weights sum to 1, valid indices, finite positions, feet on the ground, height per formula. */
function expectValid(style: CharacterStyle, p: CharacterParams): void {
  const { mesh, height } = buildMannequin(style, p, COLORS)
  const geo = mesh.geometry
  const pos = geo.getAttribute('position')
  const nrm = geo.getAttribute('normal')
  const si = geo.getAttribute('skinIndex')
  const sw = geo.getAttribute('skinWeight')
  const label = `${style} ${JSON.stringify(p)}`
  expect(si.itemSize, label).toBe(4)
  expect(sw.itemSize, label).toBe(4)
  expect(si.count, label).toBe(pos.count)
  expect(sw.count, label).toBe(pos.count)
  let minY = Infinity
  let maxY = -Infinity
  let worstSum = 0
  let bad = 0
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) bad++
    if (!Number.isFinite(nrm.getX(i) + nrm.getY(i) + nrm.getZ(i))) bad++
    minY = Math.min(minY, y)
    maxY = Math.max(maxY, y)
    let sum = 0
    for (let c = 0; c < 4; c++) {
      const w = sw.getComponent(i, c)
      const b = si.getComponent(i, c)
      if (!(w >= 0) || !(b >= 0 && b < HUMANOID_BONES.length && Number.isInteger(b))) bad++
      sum += w
    }
    worstSum = Math.max(worstSum, Math.abs(sum - 1))
  }
  expect(bad, label).toBe(0)
  expect(worstSum, label).toBeLessThanOrEqual(1e-4)
  expect(Math.abs(minY), label).toBeLessThanOrEqual(1e-3)
  const formula = 1.45 + 0.5 * p.height
  expect(Math.abs(maxY - formula), label).toBeLessThanOrEqual(0.01)
  expect(Math.abs(height - formula), label).toBeLessThanOrEqual(0.01)
}

describe('buildMannequin: skeleton', () => {
  const { mesh, skeleton, bones } = buildMannequin('realistic', DEFAULTS, COLORS)

  it('has every VRM humanoid bone, named by its VRM name, in HUMANOID_BONES order', () => {
    expect(Object.keys(bones).sort()).toEqual([...HUMANOID_BONES].sort())
    expect(skeleton.bones.map((b) => b.name)).toEqual([...HUMANOID_BONES])
    for (const name of HUMANOID_BONES) expect(bones[name].name).toBe(name)
  })

  it('parents every bone per the humanoid hierarchy, hips under the mesh', () => {
    for (const name of HUMANOID_BONES) {
      const parent = MANNEQUIN_PARENT[name]
      if (parent === null) expect(bones[name].parent).toBe(mesh)
      else expect(bones[name].parent?.name).toBe(parent)
    }
  })

  it.skipIf(!existsSync(humanoidFile))('private parent table matches HUMANOID_PARENT', async () => {
    const mod = (await import('../src/rig/humanoid.js')) as { HUMANOID_PARENT: Record<string, string | null> }
    expect(MANNEQUIN_PARENT).toEqual(mod.HUMANOID_PARENT)
  })

  it('encodes the bind pose with positions only (identity rest quaternions, unit scale)', () => {
    for (const name of HUMANOID_BONES) {
      const b = bones[name]
      expect(b.quaternion.equals(new Quaternion()), name).toBe(true)
      expect(b.scale.equals(new Vector3(1, 1, 1)), name).toBe(true)
    }
  })

  it('is a T-pose facing +Z: left side on +X, arms along ±X, toes forward', () => {
    const w = (n: (typeof HUMANOID_BONES)[number]) => bones[n].getWorldPosition(new Vector3())
    expect(w('leftUpperArm').x).toBeGreaterThan(0)
    expect(w('rightUpperArm').x).toBeLessThan(0)
    expect(w('leftHand').x).toBeGreaterThan(w('leftLowerArm').x)
    expect(w('leftLowerArm').x).toBeGreaterThan(w('leftUpperArm').x)
    expect(Math.abs(w('leftHand').y - w('leftUpperArm').y)).toBeLessThan(1e-9)
    expect(w('leftUpperLeg').x).toBeGreaterThan(0)
    expect(w('leftToes').z).toBeGreaterThan(w('leftFoot').z)
    expect(w('rightToes').z).toBeGreaterThan(0)
    expect(w('head').y).toBeGreaterThan(w('neck').y)
    expect(w('neck').y).toBeGreaterThan(w('upperChest').y)
    expect(w('leftUpperLeg').y).toBeGreaterThan(w('leftLowerLeg').y)
    expect(w('leftLowerLeg').y).toBeGreaterThan(w('leftFoot').y)
    // mirror symmetry
    for (const [l, r] of [['leftHand', 'rightHand'], ['leftToes', 'rightToes'], ['leftShoulder', 'rightShoulder']] as const) {
      const a = w(l)
      const b = w(r)
      expect(a.x).toBeCloseTo(-b.x, 9)
      expect(a.y).toBeCloseTo(b.y, 9)
      expect(a.z).toBeCloseTo(b.z, 9)
    }
  })

  it('reproduces the bind pose exactly through the skin (bone inverses consistent)', () => {
    mesh.updateMatrixWorld(true)
    skeleton.update()
    const pos = mesh.geometry.getAttribute('position')
    const v = new Vector3()
    for (let i = 0; i < pos.count; i += 7) {
      v.fromBufferAttribute(pos, i)
      const expected = v.clone()
      mesh.applyBoneTransform(i, v)
      expect(v.distanceTo(expected)).toBeLessThan(1e-5)
    }
  })
})

describe('buildMannequin: geometry and materials', () => {
  it('has two groups (0 skin, 1 outfit) covering every index, and placeholder materials', () => {
    const { mesh } = buildMannequin('stylized', DEFAULTS, COLORS)
    const geo = mesh.geometry
    expect(geo.groups.map((g) => g.materialIndex)).toEqual([0, 1])
    const total = geo.index ? geo.index.count : geo.getAttribute('position').count
    expect(geo.groups[0]!.start).toBe(0)
    expect(geo.groups[1]!.start).toBe(geo.groups[0]!.count)
    expect(geo.groups[0]!.count + geo.groups[1]!.count).toBe(total)
    const mats = mesh.material as MeshBasicMaterial[]
    expect(mats.map((m) => m.name)).toEqual(['zee-skin', 'zee-outfit'])
    expect(mats.map((m) => m.type)).toEqual(['MeshBasicMaterial', 'MeshBasicMaterial'])
    expect(mats[0]!.color.getHexString()).toBe('e8b996')
    expect(mats[1]!.color.getHexString()).toBe('3b5bdb')
  })

  it('puts the head in the skin group and the feet in the outfit group', () => {
    const { mesh, height } = buildMannequin('realistic', DEFAULTS, COLORS)
    const geo = mesh.geometry
    const pos = geo.getAttribute('position')
    const idx = geo.index!
    const [skin, outfit] = geo.groups
    let skinTop = -Infinity
    let outfitBottom = Infinity
    let outfitTop = -Infinity
    for (let i = skin!.start; i < skin!.start + skin!.count; i++) skinTop = Math.max(skinTop, pos.getY(idx.getX(i)))
    for (let i = outfit!.start; i < outfit!.start + outfit!.count; i++) {
      const y = pos.getY(idx.getX(i))
      outfitBottom = Math.min(outfitBottom, y)
      outfitTop = Math.max(outfitTop, y)
    }
    expect(skinTop).toBeCloseTo(height, 3)
    expect(outfitBottom).toBeCloseTo(0, 3)
    expect(outfitTop).toBeLessThan(height * 0.9)
  })

  it('orders vertex counts videogame < stylized < realistic; videogame is flat-shaded (non-indexed)', () => {
    const count = (s: CharacterStyle) => buildMannequin(s, DEFAULTS, COLORS).mesh.geometry.getAttribute('position').count
    const vg = count('videogame')
    const st = count('stylized')
    const re = count('realistic')
    expect(vg).toBeLessThan(st)
    expect(st).toBeLessThan(re)
    const g = buildMannequin('videogame', DEFAULTS, COLORS).mesh.geometry
    expect(g.index).toBeNull()
    // flat: the three normals of each triangle are identical
    const n = g.getAttribute('normal')
    for (let t = 0; t < n.count; t += 3 * 11) {
      for (let c = 1; c < 3; c++) {
        expect(n.getX(t + c)).toBeCloseTo(n.getX(t), 6)
        expect(n.getY(t + c)).toBeCloseTo(n.getY(t), 6)
        expect(n.getZ(t + c)).toBeCloseTo(n.getZ(t), 6)
      }
    }
  })

  it('is deterministic', () => {
    const a = buildMannequin('realistic', params({ build: 0.3, genderPresentation: 0.4 }), COLORS).mesh.geometry
    const b = buildMannequin('realistic', params({ build: 0.3, genderPresentation: 0.4 }), COLORS).mesh.geometry
    expect(Array.from(a.getAttribute('position').array)).toEqual(Array.from(b.getAttribute('position').array))
    expect(Array.from(a.getAttribute('skinWeight').array)).toEqual(Array.from(b.getAttribute('skinWeight').array))
  })
})

describe('buildMannequin: RF2 at the extremes (Review Focus 2)', () => {
  for (const style of CHARACTER_STYLES) {
    it(`${style}: height × build ∈ {0, .5, 1}, genderPresentation ∈ {-1, 0, 1}`, () => {
      for (const height of [0, 0.5, 1])
        for (const build of [0, 0.5, 1])
          for (const genderPresentation of [-1, 0, 1]) expectValid(style, params({ height, build, genderPresentation }))
    })

    it(`${style}: headScale, legLength, shoulderWidth corners`, () => {
      for (const headScale of [0, 1])
        for (const legLength of [0, 1])
          for (const shoulderWidth of [0, 1])
            for (const [height, build] of [[0, 1], [1, 0]] as const)
              expectValid(style, params({ headScale, legLength, shoulderWidth, height, build }))
    })
  }

  it('clamps out-of-range params instead of producing broken meshes', () => {
    expectValid('stylized', { height: 0, build: 0, genderPresentation: 0, headScale: 0, legLength: 0, shoulderWidth: 0 })
    const { height } = buildMannequin('realistic', params({ height: 7, build: -3, genderPresentation: 9 }), COLORS)
    expect(height).toBeCloseTo(1.95, 2)
  })
})

describe('mannequinProportions', () => {
  it('implements the brief formulas', () => {
    const p = mannequinProportions('realistic', DEFAULTS)
    expect(p.height).toBeCloseTo(1.7, 9)
    expect(p.headHeight).toBeCloseTo(1.7 / 7.5, 9)
    expect(p.hipJointY).toBeCloseTo(0.5 * 1.7, 9)
    expect(mannequinProportions('stylized', DEFAULTS).headHeight).toBeCloseTo(1.7 / 4.5, 9)
    expect(mannequinProportions('videogame', DEFAULTS).headHeight).toBeCloseTo(1.7 / 6, 9)
    expect(mannequinProportions('realistic', params({ headScale: 1 })).headHeight).toBeCloseTo((1.7 / 7.5) * 1.25, 9)
    expect(mannequinProportions('realistic', params({ headScale: 0 })).headHeight).toBeCloseTo((1.7 / 7.5) * 0.75, 9)
    expect(mannequinProportions('realistic', params({ legLength: 1 })).hipJointY).toBeCloseTo(0.55 * 1.7, 9)
    // widths in meters at the 1.70 m reference height
    expect(p.shoulderWidth).toBeCloseTo(0.36, 9)
    expect(p.hipsWidth).toBeCloseTo(0.3, 9)
    expect(mannequinProportions('realistic', params({ genderPresentation: -1 })).shoulderWidth).toBeCloseTo(0.4, 9)
    expect(mannequinProportions('realistic', params({ genderPresentation: 1 })).hipsWidth).toBeCloseTo(0.34, 9)
    expect(mannequinProportions('realistic', params({ build: 1 })).limbScale).toBeCloseTo(1.4, 9)
    expect(mannequinProportions('realistic', params({ build: 0 })).limbScale).toBeCloseTo(0.7, 9)
  })

  it('keeps a minimum torso for the biggest head with the longest legs', () => {
    const p = mannequinProportions('stylized', params({ headScale: 1, legLength: 1 }))
    expect(p.neckY - p.hipJointY).toBeGreaterThanOrEqual(0.2 * p.height - 1e-9)
  })

  it('treats genderPresentation as continuous (tiny change, tiny geometry change)', () => {
    const a = buildMannequin('realistic', params({ genderPresentation: 0 }), COLORS).mesh.geometry.getAttribute('position')
    const b = buildMannequin('realistic', params({ genderPresentation: 0.01 }), COLORS).mesh.geometry.getAttribute('position')
    let max = 0
    for (let i = 0; i < a.array.length; i++) max = Math.max(max, Math.abs(a.array[i]! - b.array[i]!))
    expect(max).toBeGreaterThan(0)
    expect(max).toBeLessThan(0.002)
    const w = (g: number) => mannequinProportions('realistic', params({ genderPresentation: g }))
    expect(w(-1).shoulderWidth).toBeGreaterThan(w(0).shoulderWidth)
    expect(w(0).shoulderWidth).toBeGreaterThan(w(1).shoulderWidth)
    expect(w(1).hipsWidth).toBeGreaterThan(w(0).hipsWidth)
    expect(w(0).hipsWidth).toBeGreaterThan(w(-1).hipsWidth)
  })
})

describe('buildMannequin: deformation', () => {
  function maxEdgeStretch(style: CharacterStyle): { stretch: number; handDrop: number } {
    const { mesh, skeleton, bones } = buildMannequin(style, DEFAULTS, COLORS)
    const geo = mesh.geometry
    const pos = geo.getAttribute('position') as BufferAttribute
    const handBefore = bones.leftHand.getWorldPosition(new Vector3())
    // lower the left upper arm 70° (loops.ts convention: -Z lowers the left arm)
    bones.leftUpperArm.quaternion.setFromAxisAngle(new Vector3(0, 0, 1), (-70 * Math.PI) / 180)
    mesh.updateMatrixWorld(true)
    skeleton.update()
    const handAfter = bones.leftHand.getWorldPosition(new Vector3())
    const posed = new Float32Array(pos.count * 3)
    const v = new Vector3()
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i)
      mesh.applyBoneTransform(i, v)
      posed.set([v.x, v.y, v.z], i * 3)
    }
    let stretch = 1
    const tri = (k: number) => (geo.index ? geo.index.getX(k) : k)
    const total = geo.index ? geo.index.count : pos.count
    const a = new Vector3()
    const b = new Vector3()
    for (let k = 0; k < total; k += 3) {
      for (let e = 0; e < 3; e++) {
        const i = tri(k + e)
        const j = tri(k + ((e + 1) % 3))
        const rest = a.fromBufferAttribute(pos, i).distanceTo(b.fromBufferAttribute(pos, j))
        if (rest < 1e-4) continue
        const now = Math.hypot(posed[i * 3]! - posed[j * 3]!, posed[i * 3 + 1]! - posed[j * 3 + 1]!, posed[i * 3 + 2]! - posed[j * 3 + 2]!)
        // stretching = tearing; compression on the inner side of the bend (armpit) is expected with linear blend skinning
        stretch = Math.max(stretch, now / rest)
      }
    }
    return { stretch, handDrop: handBefore.y - handAfter.y }
  }

  for (const style of CHARACTER_STYLES) {
    it(`${style}: lowering the left upper arm 70° drops the hand without tearing the shoulder`, () => {
      const { stretch, handDrop } = maxEdgeStretch(style)
      expect(handDrop).toBeGreaterThan(0.3)
      expect(stretch).toBeLessThan(2.2)
    })
  }
})
