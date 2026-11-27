// Skeleton overlay for the viewport: one line per bone (parent to child) and one joint per bone.
// It lives in its own scene that the Stage draws after post-processing, so it never reaches the post chain,
// outlines, picking or an export. `PostPipeline.setOverlay` composites it over the final image in the output pass
// (colours are display values, not converted). Construction is Node-safe.
import {
  BufferAttribute,
  BufferGeometry,
  type Bone,
  Box3,
  Color,
  Group,
  InstancedMesh,
  LinearSRGBColorSpace,
  LineSegments,
  Matrix4,
  OctahedronGeometry,
  Quaternion,
  Scene,
  Vector3,
} from 'three'
import { LineBasicNodeMaterial, MeshBasicNodeMaterial } from 'three/webgpu'
import { type RigBoneStatus, type RigTreeInput, rigTree } from '../rig/tree.js'

export const RIG_OVERLAY_COLORS = { mapped: '#3ea6ff', unmapped: '#a0a0a0', problem: '#ff5a4e' } as const

const MIN_RADIUS = 0.004
const RADIUS_PER_HEIGHT = 0.012

interface Built {
  root: Group
  lines: LineSegments
  joints: InstancedMesh
  bones: Bone[]
  /** Per segment: the child bone's index in `bones` and the parent bone's. */
  segments: { child: number; parent: number }[]
  radius: number
  input: RigTreeInput
}

export class RigOverlay {
  readonly scene = new Scene()
  private built: Built | null = null
  private visibleValue = false
  private readonly m = new Matrix4()
  private readonly position = new Vector3()
  private readonly quaternion = new Quaternion()
  private readonly scale = new Vector3()

  setRig(rig: RigTreeInput | null): void {
    this.clear()
    if (!rig) return
    const nodes = rigTree(rig)
    if (nodes.length === 0) return
    const byName = new Map<string, Bone>()
    rig.root.traverse((o) => {
      const b = o as Bone
      if (b.isBone && !byName.has(b.name)) byName.set(b.name, b)
    })
    const bones: Bone[] = []
    const status: RigBoneStatus[] = []
    const index = new Map<string, number>()
    for (const n of nodes) {
      const b = byName.get(n.name)
      if (!b || index.has(n.name)) continue
      index.set(n.name, bones.length)
      bones.push(b)
      status.push(n.status)
    }
    const segments: { child: number; parent: number }[] = []
    for (const n of nodes) {
      const child = index.get(n.name)
      const parent = n.parent === null ? undefined : index.get(n.parent)
      if (child !== undefined && parent !== undefined) segments.push({ child, parent })
    }

    const box = new Box3().setFromObject(rig.root)
    const height = box.isEmpty() ? 0 : box.max.y - box.min.y
    const radius = Math.max(MIN_RADIUS, RADIUS_PER_HEIGHT * height)

    const positions = new Float32Array(segments.length * 6)
    const colors = new Float32Array(segments.length * 6)
    const color = new Color()
    segments.forEach((s, i) => {
      color.setStyle(RIG_OVERLAY_COLORS[status[s.child]!], LinearSRGBColorSpace)
      for (let k = 0; k < 2; k++) {
        colors[i * 6 + k * 3] = color.r
        colors[i * 6 + k * 3 + 1] = color.g
        colors[i * 6 + k * 3 + 2] = color.b
      }
    })
    const lineGeometry = new BufferGeometry()
    lineGeometry.setAttribute('position', new BufferAttribute(positions, 3))
    lineGeometry.setAttribute('color', new BufferAttribute(colors, 3))
    const lineMaterial = new LineBasicNodeMaterial({ vertexColors: true, depthTest: false, depthWrite: false })
    lineMaterial.toneMapped = false
    const lines = new LineSegments(lineGeometry, lineMaterial)
    lines.frustumCulled = false
    lines.renderOrder = 1

    const jointMaterial = new MeshBasicNodeMaterial({ depthTest: false, depthWrite: false })
    jointMaterial.toneMapped = false
    const joints = new InstancedMesh(new OctahedronGeometry(1, 0), jointMaterial, bones.length)
    joints.frustumCulled = false
    joints.renderOrder = 2
    bones.forEach((_, i) => joints.setColorAt(i, color.setStyle(RIG_OVERLAY_COLORS[status[i]!], LinearSRGBColorSpace)))
    if (joints.instanceColor) joints.instanceColor.needsUpdate = true

    const root = new Group()
    root.name = 'rig-overlay'
    root.userData.zeeHelper = true
    root.visible = this.visibleValue
    root.add(lines, joints)
    this.scene.add(root)
    this.built = { root, lines, joints, bones, segments, radius, input: rig }
    this.update()
  }

  setVisible(visible: boolean): void {
    this.visibleValue = visible
    if (this.built) this.built.root.visible = visible
  }

  get visible(): boolean {
    return this.visibleValue
  }

  get boneCount(): number {
    return this.built?.bones.length ?? 0
  }

  /** Reads bone.matrixWorld into the line vertices and joint instance matrices (call after the pose update). */
  update(): void {
    const b = this.built
    if (!b) return
    // The overlay scene is never traversed by the renderer's world update, and the content's may not have run yet.
    b.input.root.updateWorldMatrix(true, true)
    const pos = b.lines.geometry.getAttribute('position') as BufferAttribute
    const p = new Vector3()
    const q = new Vector3()
    b.segments.forEach((s, i) => {
      p.setFromMatrixPosition(b.bones[s.parent]!.matrixWorld)
      q.setFromMatrixPosition(b.bones[s.child]!.matrixWorld)
      pos.setXYZ(i * 2, p.x, p.y, p.z)
      pos.setXYZ(i * 2 + 1, q.x, q.y, q.z)
    })
    pos.needsUpdate = true
    this.quaternion.identity()
    this.scale.set(b.radius, b.radius, b.radius)
    b.bones.forEach((bone, i) => {
      this.position.setFromMatrixPosition(bone.matrixWorld)
      this.m.compose(this.position, this.quaternion, this.scale)
      b.joints.setMatrixAt(i, this.m)
    })
    b.joints.instanceMatrix.needsUpdate = true
  }

  dispose(): void {
    this.clear()
  }

  private clear(): void {
    const b = this.built
    if (!b) return
    this.built = null
    this.scene.remove(b.root)
    b.lines.geometry.dispose()
    ;(b.lines.material as LineBasicNodeMaterial).dispose()
    b.joints.geometry.dispose()
    ;(b.joints.material as MeshBasicNodeMaterial).dispose()
    b.joints.dispose()
  }
}
