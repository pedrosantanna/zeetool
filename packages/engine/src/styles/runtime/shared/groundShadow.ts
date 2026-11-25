import { Color, DirectionalLight, Group, type Light, Matrix4, Mesh, Object3D, PlaneGeometry, Sphere, SpotLight, Vector3, Vector4, WebGPUCoordinateSystem } from 'three'
import { abs, float, length, max, positionWorld, select, smoothstep, step, uniform, vec4 } from 'three/tsl'
import { ShadowNodeMaterial } from 'three/webgpu'
import type { Vec3 } from '../../../schema/common.js'
import type { StyleShadow } from '../../params.js'
import { LookShadows } from '../../../stage/lookShadows.js'
import type { AnyNode, StyleContent } from '../types.js'

const LIFT = 0.002
/** Shadow lights the soft catcher fades out for (a style rarely has more than one or two shadow casters). */
const FADE_SLOTS = 2
/** The catcher starts to fade at this fraction of the shadow frustum's half extent and is gone at the edge. */
const FADE_START = 0.7

type ShadowLight = DirectionalLight | SpotLight

interface FadeSlot {
  viewProj: AnyNode
  active: AnyNode
  radial: AnyNode
  /** Lowest NDC depth of the shadow camera's coordinate system (-1 WebGL, 0 WebGPU). */
  zMin: AnyNode
  light: ShadowLight | null
}

const isShadowLight = (o: Object3D): o is ShadowLight => (o instanceof DirectionalLight || o instanceof SpotLight) && o.castShadow && o.visible

/** The topmost ancestor of `o` (the scene once the ground is added to it). */
function rootOf(o: Object3D): Object3D {
  let n = o
  while (n.parent) n = n.parent
  return n
}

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
  private readonly strength: AnyNode = uniform(0.5)
  private extraOpacity: AnyNode = float(1)
  private readonly slots: FadeSlot[] = Array.from({ length: FADE_SLOTS }, () => ({
    viewProj: uniform(new Matrix4()),
    active: uniform(0),
    radial: uniform(0),
    zMin: uniform(-1),
    light: null,
  }))
  private explicitLights: ShadowLight[] | null = null
  private scanned = -1
  private found: ShadowLight[] = []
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
    this.buildOpacity()
  }

  /**
   * The catcher's alpha is strength × the extra opacity node × the frustum fade: where a shadow light's frustum (or a
   * spot's cone) ends the shadow map stops, so the catcher fades out before that edge instead of showing a band.
   */
  private buildOpacity(): void {
    let fade: AnyNode = float(1)
    for (const s of this.slots) {
      const clip: AnyNode = s.viewProj.mul(vec4(positionWorld, 1))
      const ndc: AnyNode = clip.xyz.div(clip.w)
      const extent: AnyNode = select(s.radial.greaterThan(0.5), length(ndc.xy), max(abs(ndc.x), abs(ndc.y)))
      // Depth inside the shadow camera's near..far range as -1..1, so the fade also covers the near and far planes.
      const z01: AnyNode = ndc.z.sub(s.zMin).div(float(1).sub(s.zMin))
      const edge: AnyNode = max(extent, abs(z01.mul(2).sub(1)))
      const inside: AnyNode = float(1).sub(smoothstep(FADE_START, 1, edge)).mul(step(0, clip.w))
      fade = fade.mul(float(1).add(s.active.mul(inside.sub(1))))
    }
    this.catcherMaterial.opacityNode = this.strength.mul(this.extraOpacity).mul(fade)
    this.catcherMaterial.needsUpdate = true
  }

  /**
   * Multiplies the catcher's alpha by `node` (a float node, e.g. a distance fade built from `positionWorld`); null
   * restores plain strength.
   */
  setOpacityNode(node: AnyNode | null): void {
    this.extraOpacity = node ?? float(1)
    this.buildOpacity()
  }

  /** Lights whose shadow frustum limits the soft catcher; omit to use the shadow-casting lights found in the scene. */
  setShadowLights(lights: Light[] | null): void {
    this.explicitLights = lights ? lights.filter((l): l is ShadowLight => l instanceof DirectionalLight || l instanceof SpotLight) : null
    this.scanned = -1
  }

  /** Test seam: NDC of a world point in the shadow camera of fade slot `i` (|x|, |y| ≤ 1 inside the frustum). */
  shadowNdc(i: number, p: Vector3): Vector3 {
    const m = (this.slots[i]!.viewProj.value as Matrix4)
    const v = new Vector4(p.x, p.y, p.z, 1).applyMatrix4(m)
    return new Vector3(v.x / v.w, v.y / v.w, v.z / v.w)
  }

  /** Test seam: the light fade slot `i` follows (null when unused). */
  fadeLight(i: number): Light | null {
    return this.slots[i]!.active.value === 1 ? this.slots[i]!.light : null
  }

  /** Assigns the shadow lights to the fade slots and refreshes their frustum matrices. */
  private updateFade(): void {
    if (this.mode !== 'soft') return
    let lights: ShadowLight[]
    if (this.explicitLights) lights = this.explicitLights.filter((l) => l.castShadow && l.visible)
    else {
      const root = rootOf(this.object)
      if (root.children.length !== this.scanned) {
        this.scanned = root.children.length
        this.found = root.children.filter(isShadowLight)
      }
      lights = this.found.filter((l) => l.castShadow && l.visible)
    }
    this.slots.forEach((slot, i) => {
      const light = lights[i] ?? null
      slot.light = light
      slot.active.value = light ? 1 : 0
      if (!light) return
      light.updateMatrixWorld()
      light.target.updateMatrixWorld()
      const shadow = light.shadow
      shadow.updateMatrices(light)
      const cam = shadow.camera
      ;(slot.viewProj.value as Matrix4).multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
      slot.radial.value = light instanceof SpotLight ? 1 : 0
      slot.zMin.value = cam.coordinateSystem === WebGPUCoordinateSystem ? 0 : -1
    })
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
    this.strength.value = this.catcherMaterial.opacity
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
    this.updateFade()
  }

  dispose(): void {
    this.look.dispose()
    this.catcher.geometry.dispose()
    this.catcherMaterial.dispose()
    this.object.removeFromParent()
  }
}
