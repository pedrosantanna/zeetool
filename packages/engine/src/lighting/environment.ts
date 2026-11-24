import {
  BackSide,
  Color,
  EquirectangularReflectionMapping,
  Mesh,
  Scene,
  SphereGeometry,
  type Texture,
} from 'three'
import { clamp, color, mix, normalWorld, pow } from 'three/tsl'
import { MeshBasicNodeMaterial, PMREMGenerator, type WebGPURenderer } from 'three/webgpu'
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import type { SceneEnvironment } from '../schema/scene.js'

export interface EnvironmentHandle {
  /** Prefiltered environment map for `scene.environment`, or null. */
  texture: Texture | null
  /** For `scene.background`: the environment map, a color, or null (transparent). */
  background: Texture | Color | null
  dispose(): void
}

const SKY_ZENITH = '#5d8bd6'
const SKY_HORIZON = '#f2efe6'
const SKY_GROUND = '#5a5348'

/** Gradient dome used as the `sky` environment: zenith above, horizon band, ground below, by world-space normal Y. */
function buildSkyScene(): { scene: Scene; dispose(): void } {
  const y = normalWorld.y
  const up = mix(color(SKY_HORIZON), color(SKY_ZENITH), pow(clamp(y, 0, 1), 0.6))
  const gradient = mix(up, color(SKY_GROUND), clamp(y.negate().mul(4), 0, 1))
  const material = new MeshBasicNodeMaterial({ side: BackSide, depthWrite: false })
  material.colorNode = gradient
  const geometry = new SphereGeometry(50, 32, 16)
  const scene = new Scene()
  scene.add(new Mesh(geometry, material))
  return {
    scene,
    dispose() {
      geometry.dispose()
      material.dispose()
    },
  }
}

/** Builds the PMREM environment for a scene. The caller applies `intensity` (scene.environmentIntensity) and blur (scene.backgroundBlurriness). The renderer must already be initialized. */
export async function buildEnvironment(
  renderer: WebGPURenderer,
  spec: SceneEnvironment,
  resolveUrl: (ref: string) => string,
): Promise<EnvironmentHandle> {
  const background = (texture: Texture | null): Texture | Color | null => {
    if (spec.background === 'environment') return texture
    if (spec.background === 'color') return new Color(spec.color)
    return null
  }
  if (spec.kind === 'none') return { texture: null, background: background(null), dispose() {} }

  await renderer.init()
  const pmrem = new PMREMGenerator(renderer)
  const cleanups: Array<() => void> = []
  try {
    let target
    if (spec.kind === 'studio') {
      const room = new RoomEnvironment()
      cleanups.push(() => room.dispose())
      target = pmrem.fromScene(room, spec.blur * 0.1)
    } else if (spec.kind === 'sky') {
      const sky = buildSkyScene()
      cleanups.push(sky.dispose)
      target = pmrem.fromScene(sky.scene, spec.blur * 0.1)
    } else {
      if (!spec.hdri) throw new Error('Environment kind "hdri" needs an hdri path')
      const url = resolveUrl(spec.hdri)
      const loader = spec.hdri.toLowerCase().endsWith('.exr') ? new EXRLoader() : new HDRLoader()
      const source = await loader.loadAsync(url)
      cleanups.push(() => source.dispose())
      source.mapping = EquirectangularReflectionMapping
      target = pmrem.fromEquirectangular(source)
    }
    cleanups.push(() => target.dispose())
    const texture = target.texture
    return {
      texture,
      background: background(texture),
      dispose() {
        for (const c of cleanups) c()
      },
    }
  } catch (err) {
    for (const c of cleanups) c()
    throw err
  } finally {
    pmrem.dispose()
  }
}
