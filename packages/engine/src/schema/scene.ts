// Scene file types (Phase 2). Task 2.1 adds the zod schema and parse/serialize functions below the
// types; Tasks 2.2–2.6 import only the types and constants, which are fixed here.
import type { Vec3 } from './common.js'
import type { MaterialSpec } from './material.js'

export const SCENE_FILE_SUFFIX = '.scene.json'
export const SCENE_FILE_VERSION = 1

export const LIGHTING_PRESET_IDS = ['studio', 'softbox', 'rim', 'flat', 'dramatic', 'outdoor', 'none'] as const
export type LightingPresetId = (typeof LIGHTING_PRESET_IDS)[number]

export const ENVIRONMENT_KINDS = ['studio', 'sky', 'hdri', 'none'] as const
export type EnvironmentKind = (typeof ENVIRONMENT_KINDS)[number]

export const POST_EFFECT_KINDS = ['bloom', 'vignette', 'colorGrade', 'pixelate', 'grain'] as const
export type PostEffect =
  | { kind: 'bloom'; strength: number; radius: number; threshold: number }
  | { kind: 'vignette'; amount: number; softness: number }
  | { kind: 'colorGrade'; exposure: number; contrast: number; saturation: number }
  | { kind: 'pixelate'; size: number }
  | { kind: 'grain'; amount: number }

export const EASES = ['linear', 'ease-in', 'ease-out', 'ease-in-out', 'step'] as const
export type Ease = (typeof EASES)[number]

export interface Keyframe {
  t: number
  value: number | Vec3
  ease: Ease
}

/** `target` follows TRACK_TARGET_PATTERN, e.g. `instance:hero.position`, `camera.target`, `lighting.rotation`. */
export interface Track {
  target: string
  keys: Keyframe[]
}

export const TRACK_TARGET_PATTERN =
  /^(instance:[a-z0-9][a-z0-9-]*\.(position|rotation|scale)|camera\.(position|target|fov)|lighting\.(rotation|intensity)|environment\.intensity)$/

/** Track targets whose values are vectors; every other target is a number. */
export function isVectorTarget(target: string): boolean {
  return /\.(position|rotation|scale|target)$/.test(target)
}

export interface SceneTransform {
  position: Vec3
  /** degrees */
  rotation: Vec3
  scale: Vec3
}

export interface SceneInstance {
  id: string
  /** Object file path relative to the scene file, e.g. `../objects/hero.object.json`. */
  object: string
  transform: SceneTransform
  /** Overrides the object's own materials when present. */
  materials?: MaterialSpec[]
  visible: boolean
}

export interface SceneCamera {
  projection: 'perspective' | 'orthographic'
  fov: number
  position: Vec3
  target: Vec3
}

export interface SceneLighting {
  preset: LightingPresetId
  intensity: number
  /** degrees around Y */
  rotation: number
}

export interface SceneEnvironment {
  kind: EnvironmentKind
  /** Path relative to the scene file; required when kind is 'hdri'. */
  hdri?: string
  intensity: number
  background: 'environment' | 'color' | 'transparent'
  color: string
  blur: number
}

export interface SceneTimeline {
  /** seconds */
  duration: number
  fps: 24 | 30 | 60
  loop: boolean
  tracks: Track[]
}

export interface SceneFile {
  version: 1
  id: string
  name: string
  instances: SceneInstance[]
  camera: SceneCamera
  lighting: SceneLighting
  environment: SceneEnvironment
  post: { effects: PostEffect[] }
  timeline: SceneTimeline
}
