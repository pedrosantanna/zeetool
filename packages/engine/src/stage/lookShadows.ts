import { Box3, CircleGeometry, Color, Group, Matrix4, Mesh, type Object3D, Sphere, Vector3 } from 'three'
import { float, length, pow, smoothstep, uniform, uv } from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import { shadowProjection } from '../lighting/illustration.js'
import type { Vec3 } from '../schema/common.js'
import type { LookShadow } from '../schema/look.js'
import { isZeeHelper } from './zeeHelper.js'

/** Lift above the ground plane so the flat shadow never z-fights with a model's own ground. */
const LIFT = 0.004
const CONTACT_OPACITY = 0.55

interface Entry {
  src: Mesh
  shadow: Mesh
}

const shown = (o: Object3D | null): boolean => {
  for (let n = o; n; n = n.parent) if (!n.visible) return false
  return true
}

/**
 * Cast shadow of the look. `flat`: every mesh is projected along the key light onto the ground plane in
 * one opaque tone (the background's shade pulled toward its dark tone), redrawn from the meshes' current
 * world matrices each frame, so animation and squash follow. `contact`: a soft round blob under the content.
 * The group is tagged `zeeHelper` so exports skip it, and its meshes have no outline id.
 */
export class LookShadows {
  readonly group = new Group()
  private readonly flatMaterial = new MeshBasicNodeMaterial({ depthWrite: false })
  private readonly contactMaterial = new MeshBasicNodeMaterial({ depthWrite: false, transparent: true })
  private readonly contactColor = uniform(new Color())
  private readonly contactOpacity = uniform(CONTACT_OPACITY)
  private readonly contact: Mesh
  private entries: Entry[] = []
  private roots: Object3D[] = []
  private mode: LookShadow = 'none'
  private groundY = 0
  private readonly projection = new Matrix4()
  private light: Vec3 = [0, 1, 0]

  constructor() {
    this.group.name = '__zee_look_shadow'
    this.group.userData.zeeHelper = true
    this.group.renderOrder = -1
    this.flatMaterial.color = new Color()
    this.contactMaterial.colorNode = this.contactColor
    const r = length(uv().sub(0.5)).mul(2)
    this.contactMaterial.opacityNode = pow(float(1).sub(smoothstep(0, 1, r)), 1.5).mul(this.contactOpacity)
    this.contact = new Mesh(new CircleGeometry(1, 48), this.contactMaterial)
    this.contact.rotation.x = -Math.PI / 2
    this.contact.name = '__zee_contact_shadow'
    this.contact.raycast = () => {}
    this.contact.visible = false
    this.group.add(this.contact)
  }

  /** Test seam: the projected meshes. */
  get count(): number {
    return this.entries.length
  }

  setMode(mode: LookShadow): void {
    this.mode = mode
    this.group.visible = mode !== 'none'
    for (const e of this.entries) e.shadow.visible = mode === 'flat'
    this.contact.visible = mode === 'contact'
    this.layoutContact()
  }

  /** Linear RGB tone of the shadow (flat: opaque; contact: the dark tone, faded). */
  setColors(flat: Vec3, contact: Vec3): void {
    ;(this.flatMaterial.color as Color).setRGB(flat[0], flat[1], flat[2])
    ;(this.contactColor.value as Color).setRGB(contact[0], contact[1], contact[2])
  }

  /** Peak opacity of the contact blob (default 0.55). */
  setContactOpacity(opacity: number): void {
    this.contactOpacity.value = Math.min(1, Math.max(0, opacity))
  }

  setLight(l: Vec3): void {
    this.light = l
  }

  /** Meshes under `roots` cast the shadow onto the plane y = `groundY` (meshes with `userData.noShadow` do not). */
  setContent(roots: Object3D[], groundY: number): void {
    this.clearEntries()
    this.roots = roots
    this.groundY = groundY
    for (const root of roots) {
      root.traverse((node) => {
        if (!(node instanceof Mesh) || isZeeHelper(node) || node.userData.noShadow === true) return
        const shadow = new Mesh(node.geometry, this.flatMaterial)
        shadow.matrixAutoUpdate = false
        shadow.frustumCulled = false
        shadow.raycast = () => {}
        shadow.visible = this.mode === 'flat'
        this.entries.push({ src: node, shadow })
        this.group.add(shadow)
      })
    }
    this.layoutContact()
  }

  /** Re-projects every shadow from the current world matrices (call after `updateMatrixWorld`, before drawing). */
  update(): void {
    if (this.mode !== 'flat') return
    const p = shadowProjection(this.light, this.groundY)
    p[7]! += LIFT
    this.projection.set(...(p as [number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number]))
    for (const { src, shadow } of this.entries) {
      shadow.geometry = src.geometry // deformers may swap the geometry
      shadow.visible = shown(src)
      if (!shadow.visible) continue
      shadow.matrix.multiplyMatrices(this.projection, src.matrixWorld)
      shadow.matrixWorld.copy(shadow.matrix)
    }
  }

  dispose(): void {
    this.clearEntries()
    this.group.removeFromParent()
    this.contact.geometry.dispose()
    this.flatMaterial.dispose()
    this.contactMaterial.dispose()
  }

  private layoutContact(): void {
    if (this.mode !== 'contact') return
    const box = new Box3()
    for (const r of this.roots) box.expandByObject(r)
    if (box.isEmpty()) {
      this.contact.visible = false
      return
    }
    const sphere = box.getBoundingSphere(new Sphere())
    const size = box.getSize(new Vector3())
    const radius = Math.max(size.x, size.z, sphere.radius * 0.5) * 0.65
    this.contact.position.set(sphere.center.x, this.groundY + LIFT * 0.5, sphere.center.z)
    this.contact.scale.setScalar(Math.max(radius, 1e-3))
    this.contact.visible = true
  }

  private clearEntries(): void {
    for (const e of this.entries) this.group.remove(e.shadow)
    this.entries = []
  }
}
