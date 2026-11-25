import { AmbientLight, Box3, Color, DirectionalLight, HemisphereLight, type Light, Object3D, Sphere, SpotLight, Vector3 } from 'three'
import { directionFromAngles } from '../../../lighting/illustration.js'
import { lightState, type StyleLightSpec, type StyleParamValues } from '../../params.js'
import type { StyleContent, StyleFrame, StyleQuality } from '../types.js'

/** Shadow map size per quality. */
export const SHADOW_MAP_SIZE: Readonly<Record<StyleQuality, number>> = Object.freeze({ low: 512, normal: 1024, high: 2048 })

/** PCF blur radius (shadow-map texels) of a light at `softness` 0..1; `soft` keys go wider. */
export function shadowRadius(kind: StyleLightSpec['kind'], softness: number): number {
  const s = Math.min(1, Math.max(0, softness))
  return kind === 'soft' ? 2 + s * 14 : 1 + s * 6
}

/** Tuning of the rig's shadow cameras. */
export interface StyleLightRigOptions {
  /** Half extent of a directional shadow camera in content radii (default 1.6). Long low shadows need more. */
  shadowScale?: number
  /** Multiplier of the shadow camera's far plane (default 1). */
  shadowFarScale?: number
}

interface Entry {
  spec: StyleLightSpec
  light: Light
  target: Object3D | null
}

/**
 * The editable light rig of a style, built from its catalog `lights` and the `light:<id>.*` parameter values: every
 * light can be switched off, recoloured, dimmed, turned (azimuth/elevation, optionally following the camera),
 * softened and given a shadow. Directional, spot and soft-key lights aim at the content's centre from outside its
 * bounding sphere, with a shadow camera fitted to it. Add `objects` to the runtime's `lights`.
 */
export class StyleLightRig {
  readonly objects: Object3D[] = []
  private readonly entries: Entry[] = []
  private values: StyleParamValues
  private quality: StyleQuality
  private readonly sphere = new Sphere(new Vector3(0, 0.5, 0), 1)
  private cameraAzimuth = 45
  private shadowScale: number
  private shadowFarScale: number

  constructor(specs: readonly StyleLightSpec[], values: StyleParamValues, quality: StyleQuality = 'normal', options: StyleLightRigOptions = {}) {
    this.values = values
    this.quality = quality
    this.shadowScale = options.shadowScale ?? 1.6
    this.shadowFarScale = options.shadowFarScale ?? 1
    for (const spec of specs) {
      let light: Light
      let target: Object3D | null = null
      switch (spec.kind) {
        case 'hemisphere':
          light = new HemisphereLight()
          break
        case 'ambient':
          light = new AmbientLight()
          break
        case 'spot': {
          const s = new SpotLight()
          target = s.target
          light = s
          break
        }
        default: {
          const d = new DirectionalLight()
          target = d.target
          light = d
        }
      }
      light.name = `__zee_style_light:${spec.id}`
      light.userData.zeeHelper = true
      light.userData.zeeStyleLight = spec.id
      this.entries.push({ spec, light, target })
      this.objects.push(light)
      if (target) {
        target.name = `__zee_style_light_target:${spec.id}`
        this.objects.push(target)
      }
    }
    this.apply()
  }

  /** The light of `id` (test seam and for runtimes that tweak a light directly). */
  light(id: string): Light | undefined {
    return this.entries.find((e) => e.spec.id === id)?.light
  }

  /** Some light that is on casts a shadow-map shadow. */
  get castsShadow(): boolean {
    return this.entries.some((e) => e.light.visible && e.light.castShadow)
  }

  update(values: StyleParamValues): void {
    this.values = values
    this.apply()
  }

  setQuality(q: StyleQuality): void {
    if (q === this.quality) return
    this.quality = q
    for (const e of this.entries) {
      if (!e.light.castShadow) continue
      // The node shadow resizes its own render target from mapSize; never dispose `shadow.map` (it is that target).
      ;(e.light as DirectionalLight).shadow.mapSize.set(SHADOW_MAP_SIZE[q], SHADOW_MAP_SIZE[q])
    }
  }

  /** Aims and fits the lights to the content bounds. */
  fit(content: StyleContent | { bounds: Box3 }): void {
    if (!content.bounds.isEmpty()) content.bounds.getBoundingSphere(this.sphere)
    this.sphere.radius = Math.max(this.sphere.radius, 0.25)
    this.apply()
  }

  /** Follows the camera for lights with `follow`. */
  frame(f: Pick<StyleFrame, 'cameraAzimuth'>): void {
    if (f.cameraAzimuth === this.cameraAzimuth) return
    this.cameraAzimuth = f.cameraAzimuth
    if (this.entries.some((e) => lightState(e.spec, this.values).follow)) this.apply()
  }

  dispose(): void {
    for (const e of this.entries) {
      e.light.removeFromParent()
      e.target?.removeFromParent()
      e.light.dispose()
    }
    this.entries.length = 0
    this.objects.length = 0
  }

  private apply(): void {
    const { center, radius } = this.sphere
    for (const e of this.entries) {
      const s = lightState(e.spec, this.values)
      const light = e.light
      light.visible = s.on
      ;(light.color as Color).set(s.color)
      light.intensity = s.intensity
      if (light instanceof HemisphereLight) {
        light.groundColor.set(s.groundColor)
        continue
      }
      if (!(light instanceof DirectionalLight || light instanceof SpotLight)) continue
      const az = s.follow ? s.azimuth + (this.cameraAzimuth - 45) : s.azimuth
      const d = directionFromAngles(az, s.elevation)
      const dist = radius * 4
      light.position.set(center.x + d[0] * dist, center.y + d[1] * dist, center.z + d[2] * dist)
      e.target!.position.copy(center)
      e.target!.updateMatrixWorld()
      if (light instanceof SpotLight) {
        light.angle = (s.angle * Math.PI) / 180
        light.penumbra = Math.min(1, s.softness)
        light.distance = 0
        light.decay = 0
      }
      light.castShadow = s.on && s.shadow
      const shadow = light.shadow
      shadow.radius = shadowRadius(e.spec.kind, s.softness)
      shadow.bias = -0.0005
      shadow.normalBias = radius * 0.01
      shadow.mapSize.set(SHADOW_MAP_SIZE[this.quality], SHADOW_MAP_SIZE[this.quality])
      const cam = shadow.camera as unknown as { left: number; right: number; top: number; bottom: number; near: number; far: number; updateProjectionMatrix(): void }
      if (light instanceof DirectionalLight) {
        const r = radius * this.shadowScale
        cam.left = -r
        cam.right = r
        cam.top = r
        cam.bottom = -r
      }
      cam.near = Math.max(dist - radius * 3, 0.01)
      cam.far = (dist + radius * 3) * this.shadowFarScale
      cam.updateProjectionMatrix()
    }
  }
}
