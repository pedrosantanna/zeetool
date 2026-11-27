import { CircleGeometry, Color, Group, Mesh, Sphere, Vector2 } from 'three'
import { float, length, mix, positionWorld, smoothstep, step, uniform, vec3 } from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import type { StyleParamValues } from '../../params.js'
import type { AnyNode, StyleContent } from '../types.js'

/** Floor radius in content radii: far enough that a perspective camera sees a horizon, not an edge. */
const EXTENT = 400
/** The floor keeps its own colour up to this many content radii from the content centre before `fade` starts. */
const HOLD = 2.5

/**
 * A ground plane in one colour under the content: a floor that fills the frame from above (catalogue layouts) or
 * meets the background at a horizon (low cameras). Unlit and drawn first without depth write, so the look's shadows
 * (`GroundShadow`: flat, soft catcher, contact) draw on top of it and content always covers it. `fade` (0..1) melts
 * the floor into the background with distance: 0 keeps a crisp horizon, 1 loses it a few content radii away. Pass the
 * style's background node so the melt matches a gradient background exactly.
 *
 * Add `object` to the runtime's `extras` (or under its ground group); call `setContent` from `attach` and `update`
 * with the parameter values (`background.floor`, `background.floorColor`, `background.floorFade`).
 */
export class StyleFloor {
  /** A group, so its render order sorts against the flat shadow's group (three sorts group order before object order). */
  readonly object = new Group()
  private readonly mesh: Mesh
  private readonly material = new MeshBasicNodeMaterial({ depthWrite: false })
  private readonly color: AnyNode = uniform(new Color('#ffffff'))
  private readonly fade = uniform(0)
  private readonly center: AnyNode = uniform(new Vector2())
  private readonly radius = uniform(1)

  constructor(backgroundNode?: AnyNode) {
    const d: AnyNode = length(positionWorld.xz.sub(this.center)).div(this.radius)
    const span: AnyNode = mix(float(40), float(3), this.fade)
    const melt: AnyNode = smoothstep(float(HOLD), float(HOLD).add(span), d).mul(step(0.001, this.fade))
    this.material.colorNode = backgroundNode ? vec3(mix(this.color, backgroundNode, melt)) : vec3(this.color)
    this.mesh = new Mesh(new CircleGeometry(1, 96), this.material)
    this.mesh.name = '__zee_style_floor'
    this.mesh.userData.zeeHelper = true
    this.mesh.userData.noShadow = true
    this.mesh.rotation.x = -Math.PI / 2
    this.mesh.frustumCulled = false
    this.mesh.raycast = () => {}
    this.object.name = '__zee_style_floor_group'
    this.object.userData.zeeHelper = true
    this.object.renderOrder = -2
    this.object.add(this.mesh)
    this.object.visible = false
  }

  set(s: { on?: boolean; color?: string; fade?: number }): void {
    if (s.on !== undefined) this.object.visible = s.on
    if (s.color !== undefined) (this.color.value as Color).set(s.color)
    if (s.fade !== undefined) this.fade.value = Math.min(1, Math.max(0, s.fade))
  }

  /** Reads `background.floor`, `background.floorColor` and `background.floorFade` from the values. */
  update(values: StyleParamValues): void {
    const on = values['background.floor']
    const color = values['background.floorColor']
    const fade = values['background.floorFade']
    this.set({
      ...(typeof on === 'boolean' ? { on } : {}),
      ...(typeof color === 'string' ? { color } : {}),
      ...(typeof fade === 'number' ? { fade } : {}),
    })
  }

  /** Centres the floor under the content at its ground height. */
  setContent(content: StyleContent): void {
    const sphere = content.bounds.isEmpty() ? new Sphere() : content.bounds.getBoundingSphere(new Sphere())
    const r = Math.max(sphere.radius, 0.5)
    this.radius.value = r
    ;(this.center.value as Vector2).set(sphere.center.x, sphere.center.z)
    this.mesh.scale.set(r * EXTENT, r * EXTENT, 1)
    this.mesh.position.set(sphere.center.x, content.groundY - 0.001, sphere.center.z)
  }

  dispose(): void {
    this.object.removeFromParent()
    this.mesh.geometry.dispose()
    this.material.dispose()
  }
}
