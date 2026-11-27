// The clay slab under the content (the diorama floor of the reference): a lit box that catches the sun and its
// shadows. It is a style helper (never exported or restyled) with an outline id of its own so the line, the occlusion
// and the gradient map treat it as content.
import { Box3, BoxGeometry, Mesh, Vector3 } from 'three'
import type { Material } from 'three'
import type { StyleContent } from '../types.js'

/** Outline id of the slab: above every content id (ids count up from 2), exact in half floats. */
export const BASE_OUTLINE_ID = 1500

export class ClayBase {
  readonly object: Mesh
  private margin = 0.3
  private thickness = 0.05
  private content: StyleContent | null = null

  constructor(material: Material) {
    this.object = new Mesh(new BoxGeometry(1, 1, 1), material)
    this.object.name = '__zee_style_base'
    this.object.userData.zeeHelper = true
    this.object.userData.noShadow = true
    this.object.userData.zeeOutlineId = BASE_OUTLINE_ID
    this.object.castShadow = false
    this.object.receiveShadow = true
    this.object.raycast = () => {}
    this.object.visible = false
  }

  set(s: { on?: boolean; margin?: number; thickness?: number }): void {
    if (s.on !== undefined) this.object.visible = s.on
    if (s.margin !== undefined) this.margin = s.margin
    if (s.thickness !== undefined) this.thickness = s.thickness
    if (this.content) this.setContent(this.content)
  }

  setContent(content: StyleContent): void {
    this.content = content
    // Footprint of every root (scene mode: every instance), falling back to the reported bounds.
    const b = new Box3()
    for (const r of content.roots) b.union(new Box3().setFromObject(r))
    if (b.isEmpty()) b.copy(content.bounds)
    if (b.isEmpty()) return
    const size = b.getSize(new Vector3())
    const c = b.getCenter(new Vector3())
    const minSide = 0.4 * size.y
    const span = Math.max(size.x, size.z, 0.2)
    const t = Math.max(0.005, this.thickness) * Math.max(size.y, span)
    const w = Math.max(size.x * (1 + this.margin), minSide)
    const d = Math.max(size.z * (1 + this.margin), minSide)
    this.object.scale.set(Math.max(w, 0.2), t, Math.max(d, 0.2))
    this.object.position.set(c.x, content.groundY - t / 2 - 0.0005, c.z)
  }

  dispose(): void {
    this.object.removeFromParent()
    this.object.geometry.dispose()
  }
}
