import { Color, Group, Mesh, PlaneGeometry, Sphere } from 'three'
import { ShadowNodeMaterial } from 'three/webgpu'
import type { Vec3 } from '../../../schema/common.js'
import type { StyleShadow } from '../../params.js'
import { LookShadows } from '../../../stage/lookShadows.js'
import type { StyleContent } from '../types.js'

const LIFT = 0.002

/**
 * Ground of a style: `flat` projects every mesh along the key light onto the ground in one opaque tone (redrawn from
 * the animated pose each frame), `soft` is a shadow catcher plane that shows the shadow maps of the style's
 * shadow-casting lights (needs one; content meshes cast), `contact` a soft blob under the content, `none`.
 * Put `object` in the runtime's `ground`; call `setContent` from `attach` and `update` from `frame`.
 */
export class GroundShadow {
  readonly object = new Group()
  private readonly look = new LookShadows()
  private readonly catcherMaterial = new ShadowNodeMaterial({ color: new Color(0x000000), opacity: 0.5 })
  private readonly catcher = new Mesh(new PlaneGeometry(1, 1), this.catcherMaterial)
  private mode: StyleShadow = 'none'

  constructor() {
    this.object.name = '__zee_style_ground'
    this.object.userData.zeeHelper = true
    this.object.add(this.look.group)
    this.catcher.name = '__zee_shadow_catcher'
    this.catcher.rotation.x = -Math.PI / 2
    this.catcher.receiveShadow = true
    this.catcher.raycast = () => {}
    this.catcher.visible = false
    this.object.add(this.catcher)
  }

  get currentMode(): StyleShadow {
    return this.mode
  }

  /** Test seam: projected meshes of the flat shadow. */
  get flatCount(): number {
    return this.look.count
  }

  setMode(mode: StyleShadow): void {
    this.mode = mode
    this.look.setMode(mode === 'flat' || mode === 'contact' ? mode : 'none')
    this.catcher.visible = mode === 'soft'
  }

  /**
   * Tones in linear RGB: `flat` is the opaque flat-shadow colour, `contact` the blob and catcher colour.
   * `strength` (0..1) is the blob's and the catcher's opacity.
   */
  setTones(flat: Vec3, contact: Vec3, strength = 0.55): void {
    this.look.setColors(flat, contact)
    this.look.setContactOpacity(strength)
    ;(this.catcherMaterial.color as Color).setRGB(contact[0], contact[1], contact[2])
    this.catcherMaterial.opacity = Math.min(1, Math.max(0, strength))
  }

  /** Casters and the ground plane: content meshes cast (and, for `soft`, the catcher spans 8× the content). */
  setContent(content: StyleContent): void {
    this.look.setContent(content.roots, content.groundY)
    const sphere = content.bounds.isEmpty() ? new Sphere() : content.bounds.getBoundingSphere(new Sphere())
    const size = Math.max(sphere.radius, 0.5) * 8
    this.catcher.scale.set(size, size, 1)
    this.catcher.position.set(sphere.center.x, content.groundY + LIFT, sphere.center.z)
  }

  /** World direction toward the key light (flat shadow projection). */
  setLight(l: Vec3): void {
    this.look.setLight(l)
  }

  /** Per frame, after the world matrices are up to date: re-projects the flat shadow from the current pose. */
  update(): void {
    this.look.update()
  }

  dispose(): void {
    this.look.dispose()
    this.catcher.geometry.dispose()
    this.catcherMaterial.dispose()
    this.object.removeFromParent()
  }
}
