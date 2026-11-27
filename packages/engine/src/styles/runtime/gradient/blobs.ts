// Soft ellipse shadows under each object: one blob per content root (every instance of a scene gets its own), sized
// from the root's footprint. Opacity falls off radially; colour and strength are uniforms, so switching the look's
// shadow colour never rebuilds anything. Part of the `gradient` and `nocturne` private runtime.
import { Box3, CircleGeometry, Color, Group, Mesh, Vector3 } from 'three'
import { float, length, mix, pow, smoothstep, uniform, uv } from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import type { AnyNode, StyleContent } from '../types.js'

type N = AnyNode

/** Footprint (half extents on x and z, and the centre) of a root, from its bounds; at least `minRadius` wide. */
export function blobFootprint(box: Box3, scale: number, minHeightRatio = 0.22): { cx: number; cz: number; rx: number; rz: number } {
  const size = box.getSize(new Vector3())
  const centre = box.getCenter(new Vector3())
  const floor = Math.max(size.y * minHeightRatio, 1e-3)
  return { cx: centre.x, cz: centre.z, rx: Math.max(size.x * 0.5 * scale, floor * scale), rz: Math.max(size.z * 0.5 * scale, floor * scale) }
}

export class ContactBlobs {
  readonly object = new Group()
  private readonly color: N = uniform(new Color('#000000'))
  private readonly strength: N = uniform(0.5)
  private readonly softness: N = uniform(0.6)
  private readonly material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
  private readonly geometry = new CircleGeometry(1, 48)
  private roots: StyleContent['roots'] = []
  private groundY = 0
  private scale = 1
  private readonly box = new Box3()

  constructor() {
    this.object.name = '__zee_style_blobs'
    this.object.userData.zeeHelper = true
    // Radial alpha: full in the middle for (1 - softness) of the radius, then a smooth fall to the edge.
    const r = length(uv().sub(0.5)).mul(2)
    const edge = float(1).sub(this.softness.mul(0.95))
    const falloff = float(1).sub(smoothstep(edge, float(1), r))
    this.material.colorNode = this.color
    this.material.opacityNode = pow(falloff, mix(float(1), float(2), this.softness)).mul(this.strength)
  }

  set(s: { color?: string; strength?: number; softness?: number; size?: number; visible?: boolean }): void {
    if (s.color !== undefined) (this.color.value as Color).set(s.color)
    if (s.strength !== undefined) this.strength.value = Math.min(1, Math.max(0, s.strength))
    if (s.softness !== undefined) this.softness.value = Math.min(1, Math.max(0, s.softness))
    if (s.visible !== undefined) this.object.visible = s.visible
    if (s.size !== undefined && s.size !== this.scale) {
      this.scale = s.size
      this.layout()
    }
  }

  setContent(content: Pick<StyleContent, 'roots' | 'groundY'>): void {
    this.roots = content.roots
    this.groundY = content.groundY
    this.layout()
  }

  private layout(): void {
    for (const m of [...this.object.children]) m.removeFromParent()
    for (let i = 0; i < this.roots.length; i++) {
      const m = new Mesh(this.geometry, this.material)
      m.name = '__zee_style_blob'
      m.rotation.x = -Math.PI / 2
      m.renderOrder = -1
      m.frustumCulled = false
      m.raycast = () => {}
      m.userData.zeeHelper = true
      m.userData.noShadow = true
      m.visible = false
      this.object.add(m)
    }
    this.update()
  }

  /** Re-places every blob under its root's current bounds (the instances are positioned after `attach`, and animate). */
  update(): void {
    const blobs = this.object.children
    this.roots.forEach((root, i) => {
      const m = blobs[i]
      if (!m) return
      root.updateWorldMatrix(true, true)
      const box = this.box.setFromObject(root)
      m.visible = !box.isEmpty()
      if (box.isEmpty()) return
      const fp = blobFootprint(box, this.scale)
      m.position.set(fp.cx, this.groundY + 0.003 * Math.max(fp.rx, fp.rz, 0.1), fp.cz)
      // After the rotation about x, the circle's local y is world -z: scale (x, y) = (rx, rz).
      m.scale.set(fp.rx, fp.rz, 1)
    })
  }

  get count(): number {
    return this.object.children.length
  }

  dispose(): void {
    for (const m of [...this.object.children]) m.removeFromParent()
    this.geometry.dispose()
    this.material.dispose()
    this.object.removeFromParent()
  }
}
