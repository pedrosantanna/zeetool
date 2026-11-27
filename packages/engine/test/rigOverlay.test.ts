import { Bone, type BufferAttribute, Color, type InstancedMesh, LinearSRGBColorSpace, type LineSegments } from 'three'
import { describe, expect, it, vi } from 'vitest'
import { buildMannequin } from '../src/rig/mannequin.js'
import { HUMANOID_BONES, type HumanoidBone } from '../src/rig/types.js'
import { RIG_OVERLAY_COLORS, RigOverlay } from '../src/stage/rigOverlay.js'
import { isZeeHelper } from '../src/stage/zeeHelper.js'

const PARAMS = { height: 0.5, build: 0.5, genderPresentation: 0, headScale: 0.5, legLength: 0.5, shoulderWidth: 0.5 }

function setup(extra = false) {
  const { mesh, bones } = buildMannequin('realistic', PARAMS, { skin: '#e8b996', outfit: '#3b5bdb' })
  const map: Partial<Record<HumanoidBone, string>> = {}
  for (const b of HUMANOID_BONES) map[b] = bones[b].name
  if (extra) {
    const tail = new Bone()
    tail.name = 'tail'
    bones.hips.add(tail)
  }
  const overlay = new RigOverlay()
  overlay.setRig({ root: mesh, map })
  const parts = () => {
    const group = overlay.scene.children[0]!
    return { lines: group.children[0] as LineSegments, joints: group.children[1] as InstancedMesh }
  }
  return { mesh, bones, map, overlay, parts }
}

describe('RigOverlay', () => {
  it('builds one joint per bone and one segment per parented bone', () => {
    const { overlay, parts } = setup()
    expect(overlay.boneCount).toBe(HUMANOID_BONES.length)
    expect(parts().joints.count).toBe(HUMANOID_BONES.length)
    expect(parts().lines.geometry.getAttribute('position').count).toBe((HUMANOID_BONES.length - 1) * 2)
  })

  it('colours joints by status', () => {
    const { overlay, parts } = setup(true)
    const joints = parts().joints
    const c = new Color()
    joints.getColorAt(overlay.boneCount - 1, c) // tail is the last bone in traversal order
    expect(`#${c.getHexString(LinearSRGBColorSpace)}`).toBe(RIG_OVERLAY_COLORS.unmapped)
    joints.getColorAt(0, c)
    expect(`#${c.getHexString(LinearSRGBColorSpace)}`).toBe(RIG_OVERLAY_COLORS.mapped)
  })

  it('update follows the pose', () => {
    const { bones, mesh, overlay, parts } = setup()
    const pos = parts().lines.geometry.getAttribute('position') as BufferAttribute
    // Segment order follows the depth-first bone list: find leftLowerArm's segment end.
    const nodesOrder: string[] = []
    mesh.traverse((o) => {
      if ((o as Bone).isBone) nodesOrder.push(o.name)
    })
    const seg = nodesOrder.indexOf(bones.leftLowerArm.name) - 1 // hips has no segment
    const before = [pos.getX(seg * 2 + 1), pos.getY(seg * 2 + 1), pos.getZ(seg * 2 + 1)]
    bones.leftUpperArm.rotateZ(Math.PI / 2)
    overlay.update()
    const after = [pos.getX(seg * 2 + 1), pos.getY(seg * 2 + 1), pos.getZ(seg * 2 + 1)]
    const moved = Math.hypot(after[0]! - before[0]!, after[1]! - before[1]!, after[2]! - before[2]!)
    expect(moved).toBeGreaterThan(1e-3)
  })

  it('is tagged as an editor helper', () => {
    const { overlay } = setup()
    expect(isZeeHelper(overlay.scene.children[0]!)).toBe(true)
  })

  it('dispose releases geometry and materials', () => {
    const { overlay, parts } = setup()
    const { lines, joints } = parts()
    const spies = [lines.geometry, joints.geometry, lines.material, joints.material].map((r) =>
      vi.spyOn(r as { dispose(): void }, 'dispose'),
    )
    overlay.dispose()
    for (const s of spies) expect(s).toHaveBeenCalledTimes(1)
    expect(overlay.boneCount).toBe(0)
    expect(overlay.scene.children).toHaveLength(0)
  })
})
