import {
  AmbientLight,
  DirectionalLight,
  Group,
  HemisphereLight,
  type Light,
  MathUtils,
  SpotLight,
} from 'three'
import type { LightingPresetId } from '../schema/scene.js'
import { type LightDef, LIGHTING_PRESETS } from './presets.js'

const SHADOW_MAP_SIZE = 2048
const SHADOW_EXTENT = 6

function createLight(def: LightDef, intensity: number, group: Group): Light {
  const scaled = def.intensity * intensity
  let light: Light
  switch (def.type) {
    case 'directional': {
      const d = new DirectionalLight(def.color, scaled)
      if (def.target) d.target.position.set(...def.target)
      group.add(d.target) // the target must live in the rig so rotating the rig rotates the aim
      if (def.castShadow) {
        d.castShadow = true
        d.shadow.mapSize.set(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE)
        const cam = d.shadow.camera
        cam.left = -SHADOW_EXTENT
        cam.right = SHADOW_EXTENT
        cam.top = SHADOW_EXTENT
        cam.bottom = -SHADOW_EXTENT
        cam.near = 0.5
        cam.far = 30
        cam.updateProjectionMatrix()
      }
      light = d
      break
    }
    case 'spot': {
      const s = new SpotLight(def.color, scaled)
      s.angle = MathUtils.degToRad(def.angle ?? 45)
      s.penumbra = 0.5
      if (def.target) s.target.position.set(...def.target)
      group.add(s.target)
      light = s
      break
    }
    case 'hemisphere':
      light = new HemisphereLight(def.color, def.groundColor ?? '#444444', scaled)
      break
    case 'ambient':
      light = new AmbientLight(def.color, scaled)
      break
  }
  if (def.position) light.position.set(...def.position)
  return light
}

/** Lights of a preset in one group, intensities scaled by `opts.intensity`, rotated `opts.rotation` degrees around Y. */
export function buildLightRig(preset: LightingPresetId, opts: { intensity: number; rotation: number }): Group {
  const group = new Group()
  group.name = '__zee_lights'
  for (const def of LIGHTING_PRESETS[preset].lights) group.add(createLight(def, opts.intensity, group))
  group.rotation.y = MathUtils.degToRad(opts.rotation)
  return group
}
