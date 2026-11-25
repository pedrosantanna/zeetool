// A node material whose colour is a function of its base colour and the shadow-map shadow of ONE light (the style's
// key): the lighting model only collects that light's shadow factor and then replaces the outgoing light with the
// style's own colour formula. Lets the flat (unlit) styles receive cast shadows (self shadows, a model's own ground)
// without any physically based shading. Shared by `illustration`, `lineart` and `grain`.
import { DirectionalLight, type Light, type Object3D, Sphere, Vector3 } from 'three'
import { float } from 'three/tsl'
import { LightingModel, MeshLambertNodeMaterial } from 'three/webgpu'
import type { Vec3 } from '../../../schema/common.js'
import { SHADOW_MAP_SIZE } from '../shared/softLight.js'
import type { AnyNode, StyleContent, StyleQuality } from '../types.js'

type N = AnyNode

/** Builds the final colour from the key light's shadow factor (1 lit, 0 in shadow). */
export type KeyLitCompose = (shadow: N) => N

class KeyShadowModel extends LightingModel {
  private shadow: N = null

  constructor(
    private readonly key: () => Light | null,
    private readonly compose: KeyLitCompose,
  ) {
    super()
  }

  override start(builder: N): void {
    this.shadow = float(1).toVar('zeeKeyShadow')
    super.start(builder)
  }

  override direct(data: N): void {
    const { lightNode } = data
    if (!lightNode || lightNode.light !== this.key() || lightNode.shadowNode == null) return
    this.shadow.mulAssign(lightNode.shadowNode)
  }

  override finish(builder: N): void {
    builder.context.outgoingLight.rgb.assign(this.compose(this.shadow))
  }
}

/**
 * A lit material that ignores the lights' colours: `compose(shadow)` is its colour, where `shadow` is the key light's
 * shadow-map factor (1 where the key light reaches it, or when it casts no shadow). `base` goes in `colorNode` (alpha,
 * maps and skinning behave as on any node material). The runtime must keep the key light in the scene and visible:
 * without any light three skips the lighting model and the material would show `base`.
 */
export function keyLitMaterial(base: N, key: () => Light | null, compose: KeyLitCompose): MeshLambertNodeMaterial {
  const m = new (class extends MeshLambertNodeMaterial {
    override setupLightingModel(): N {
      return new KeyShadowModel(key, compose)
    }
  })()
  m.colorNode = base
  m.userData.zeeKeyLit = true
  return m
}

/**
 * The directional light whose shadow map `keyLitMaterial` reads: aimed at the content's bounding sphere along the
 * Stage's key direction every frame, its shadow camera fitted to that sphere. Add `light` to the runtime's `lights`
 * (it can live under the runtime's ground group so the scene sees one object).
 */
export class KeyShadowLight {
  readonly light = new DirectionalLight(0xffffff, 1)
  private readonly sphere = new Sphere(new Vector3(0, 0.5, 0), 1)

  constructor(quality: StyleQuality, parent?: Object3D) {
    const l = this.light
    l.name = '__zee_style_light:key'
    l.userData.zeeHelper = true
    l.castShadow = true
    l.shadow.radius = 1
    l.shadow.bias = -0.0005
    l.target.name = '__zee_style_light_target:key'
    this.setQuality(quality)
    parent?.add(l, l.target)
  }

  /** Shadow on or off (off: the materials see no shadow, the map is not rendered) and its edge softness 0..1. */
  set(on: boolean, softness = 0): void {
    this.light.castShadow = on
    this.light.shadow.radius = 1 + Math.min(1, Math.max(0, softness)) * 6
  }

  setQuality(q: StyleQuality): void {
    this.light.shadow.mapSize.set(SHADOW_MAP_SIZE[q], SHADOW_MAP_SIZE[q])
  }

  fit(content: Pick<StyleContent, 'bounds'>): void {
    if (!content.bounds.isEmpty()) content.bounds.getBoundingSphere(this.sphere)
    const s = this.sphere
    s.radius = Math.max(s.radius, 0.25)
    const cam = this.light.shadow.camera
    const r = s.radius * 1.05
    cam.left = -r
    cam.right = r
    cam.top = r
    cam.bottom = -r
    cam.near = s.radius * 0.5
    cam.far = s.radius * 9 // long shadows at low elevations reach far behind the content
    cam.updateProjectionMatrix()
    this.light.shadow.normalBias = s.radius * 0.004
  }

  /** `l`: world unit vector toward the key light. */
  aim(l: Vec3): void {
    const s = this.sphere
    const d = s.radius * 3
    this.light.position.set(s.center.x + l[0] * d, s.center.y + l[1] * d, s.center.z + l[2] * d)
    this.light.target.position.copy(s.center)
    this.light.updateMatrixWorld()
    this.light.target.updateMatrixWorld()
  }

  /** Content bounds as fitted (for styles that size other things from them). */
  get bounds(): Sphere {
    return this.sphere
  }

  dispose(): void {
    this.light.removeFromParent()
    this.light.target.removeFromParent()
    this.light.dispose()
  }
}
