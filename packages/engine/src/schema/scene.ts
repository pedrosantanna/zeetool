// Scene file types (Phase 2). Task 2.1 adds the zod schema and parse/serialize functions below the
// types; Tasks 2.2–2.6 import only the types and constants, which are fixed here.
import { z } from 'zod'
import { type Look, lookSchema } from './look.js'
import { compactLook } from '../styles/catalog.js'
import { ID_PATTERN, type Vec3, vec3Schema } from './common.js'
import { SchemaError } from './errors.js'
import { type MaterialSpec, materialSpecSchema } from './material.js'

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
  /** Which of the object's animations plays, with a time offset (seconds) and speed multiplier. */
  animation?: { id: string; offset: number; speed: number } | null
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
  /** View look (style, background, light, outline, shadow); absent = the scene's own environment and lights only */
  look?: Look
}

// ---------------------------------------------------------------------------------------------
// Zod schema, parse/serialize and defaults (Task 2.1)
// ---------------------------------------------------------------------------------------------
const num = (min: number, max: number, text: string) => z.number().min(min).max(max).describe(text)

const postEffectSchema = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('bloom').describe('Glow around bright areas.'),
      strength: num(0, 3, 'Bloom strength, 0 to 3.'),
      radius: num(0, 1, 'Bloom radius, 0 to 1.'),
      threshold: num(0, 1, 'Luminance above which pixels bloom, 0 to 1.'),
    })
    .strict(),
  z
    .object({
      kind: z.literal('vignette').describe('Darkened frame edges.'),
      amount: num(0, 1, 'Edge darkening, 0 to 1.'),
      softness: num(0, 1, 'Falloff softness, 0 to 1.'),
    })
    .strict(),
  z
    .object({
      kind: z.literal('colorGrade').describe('Exposure, contrast and saturation adjustment.'),
      exposure: num(-5, 5, 'Exposure in stops, -5 to 5.'),
      contrast: num(0, 2, 'Contrast, 0 to 2 (1 = unchanged).'),
      saturation: num(0, 2, 'Saturation, 0 to 2 (1 = unchanged).'),
    })
    .strict(),
  z
    .object({
      kind: z.literal('pixelate').describe('Blocky low-resolution look.'),
      size: z.number().int().min(1).max(64).describe('Block size in pixels (integer, 1 to 64).'),
    })
    .strict(),
  z
    .object({
      kind: z.literal('grain').describe('Film grain noise.'),
      amount: num(0, 1, 'Grain amount, 0 to 1.'),
    })
    .strict(),
])

const keyframeSchema = z
  .object({
    t: z.number().min(0).describe('Time in seconds, within [0, timeline.duration].'),
    value: z
      .union([z.number(), vec3Schema])
      .describe('Number for fov, lighting and environment targets; [x, y, z] for position, rotation, scale and camera.target.'),
    ease: z.enum(EASES).default('linear').describe('Easing from this key to the next: linear, ease-in, ease-out, ease-in-out or step.'),
  })
  .strict()

const trackSchema = z
  .object({
    target: z
      .string()
      .regex(TRACK_TARGET_PATTERN, 'Invalid track target')
      .describe(
        'Animated property: instance:<id>.position|rotation|scale, camera.position|target|fov, lighting.rotation|intensity or environment.intensity.',
      ),
    keys: z.array(keyframeSchema).describe('Keyframes; sorted by time on evaluation.'),
  })
  .strict()

const instanceSchema = z
  .object({
    id: z.string().regex(ID_PATTERN).describe('Kebab-case instance id, unique within the scene.'),
    object: z.string().min(1).describe('Object file path relative to the scene file, e.g. ../objects/hero.object.json.'),
    transform: z
      .object({
        position: vec3Schema.default([0, 0, 0]).describe('Position [x, y, z].'),
        rotation: vec3Schema.default([0, 0, 0]).describe('Rotation [x, y, z] in degrees.'),
        scale: vec3Schema.default([1, 1, 1]).describe('Scale [x, y, z].'),
      })
      .strict()
      .default({ position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] })
      .describe('Instance transform, applied on top of the object transform.'),
    materials: z
      .array(materialSpecSchema)
      .optional()
      .describe('Overrides the object materials when present.'),
    visible: z.boolean().default(true).describe('Whether the instance is shown.'),
    animation: z
      .object({
        id: z.string().regex(ID_PATTERN).describe("Id of one of the object's animations."),
        offset: z.number().default(0).describe('Time offset in seconds.'),
        speed: z.number().min(0.1).max(4).default(1).describe('Playback speed multiplier, 0.1 to 4.'),
      })
      .strict()
      .nullable()
      .optional()
      .describe("Animation played by this instance; overrides the object's activeAnimation. null stops it."),
  })
  .strict()

const cameraDefault = {
  projection: 'perspective',
  fov: 45,
  position: [3, 2.2, 3],
  target: [0, 0.5, 0],
} as const
const lightingDefault = { preset: 'studio', intensity: 1, rotation: 0 } as const
const environmentDefault = {
  kind: 'studio',
  intensity: 1,
  background: 'color',
  color: '#1e1e1e',
  blur: 0.4,
} as const
const timelineDefault = { duration: 4, fps: 30, loop: true, tracks: [] } as const

export const sceneFileSchema = z
  .object({
    version: z.literal(1).describe('Schema version. Always 1; never edit by hand.'),
    id: z.string().regex(ID_PATTERN).describe('Kebab-case identifier; must match the file name without .scene.json.'),
    name: z.string().describe('Human-readable name shown in the inventory.'),
    instances: z.array(instanceSchema).default([]).describe('Objects placed in the scene.'),
    camera: z
      .object({
        projection: z.enum(['perspective', 'orthographic']).default('perspective').describe('Camera projection.'),
        fov: num(10, 120, 'Vertical field of view in degrees, 10 to 120.').default(45),
        position: vec3Schema.default([3, 2.2, 3]).describe('Camera position [x, y, z].'),
        target: vec3Schema.default([0, 0.5, 0]).describe('Point the camera looks at [x, y, z].'),
      })
      .strict()
      .default({ ...cameraDefault, position: [...cameraDefault.position], target: [...cameraDefault.target] })
      .describe('Scene camera.'),
    lighting: z
      .object({
        preset: z.enum(LIGHTING_PRESET_IDS).default('studio').describe('Light rig preset.'),
        intensity: num(0, 10, 'Light intensity multiplier, 0 to 10.').default(1),
        rotation: z.number().default(0).describe('Rig rotation around Y in degrees.'),
      })
      .strict()
      .default({ ...lightingDefault })
      .describe('Light rig.'),
    environment: z
      .object({
        kind: z.enum(ENVIRONMENT_KINDS).default('studio').describe('Environment: studio, sky, hdri (needs hdri) or none.'),
        hdri: z.string().min(1).optional().describe('HDR/EXR path relative to the scene file; required when kind is hdri.'),
        intensity: num(0, 10, 'Environment light intensity, 0 to 10.').default(1),
        background: z
          .enum(['environment', 'color', 'transparent'])
          .default('color')
          .describe('Background: the environment, a flat color or transparent.'),
        color: z
          .string()
          .regex(/^#[0-9a-fA-F]{6}$/, 'Expected #rrggbb')
          .default('#1e1e1e')
          .describe('Background color as #rrggbb (used when background is color).'),
        blur: num(0, 1, 'Background blur, 0 to 1.').default(0.4),
      })
      .strict()
      .default({ ...environmentDefault })
      .describe('Environment lighting and background.'),
    post: z
      .object({
        effects: z.array(postEffectSchema).default([]).describe('Post-processing effects, applied in order.'),
      })
      .strict()
      .default({ effects: [] })
      .describe('Post-processing.'),
    timeline: z
      .object({
        duration: num(0.1, 600, 'Length in seconds, 0.1 to 600.').default(4),
        fps: z.union([z.literal(24), z.literal(30), z.literal(60)]).default(30).describe('Frames per second: 24, 30 or 60.'),
        loop: z.boolean().default(true).describe('Whether playback wraps around.'),
        tracks: z.array(trackSchema).default([]).describe('Animation tracks.'),
      })
      .strict()
      .default({ ...timelineDefault, tracks: [] })
      .describe('Animation timeline.'),
    look: lookSchema.optional().describe('View look: style, background, key light, outlines and cast shadow. Absent keeps the scene appearance.'),
  })
  .strict()
  .superRefine((scene, ctx) => {
    const seen = new Set<string>()
    scene.instances.forEach((inst, i) => {
      if (seen.has(inst.id)) {
        ctx.addIssue({ code: 'custom', message: `Duplicate instance id "${inst.id}"`, path: ['instances', i, 'id'] })
      }
      seen.add(inst.id)
    })
    if (scene.environment.kind === 'hdri' && scene.environment.hdri === undefined) {
      ctx.addIssue({ code: 'custom', message: 'environment.hdri is required when kind is "hdri"', path: ['environment', 'hdri'] })
    }
    const { duration } = scene.timeline
    scene.timeline.tracks.forEach((track, i) => {
      const vector = isVectorTarget(track.target)
      track.keys.forEach((key, k) => {
        const at = ['timeline', 'tracks', i, 'keys', k] as const
        if (key.t > duration) {
          ctx.addIssue({ code: 'custom', message: `Key time ${key.t} is past the timeline duration ${duration}`, path: [...at, 't'] })
        }
        if (vector !== Array.isArray(key.value)) {
          ctx.addIssue({
            code: 'custom',
            message: `Track "${track.target}" needs a ${vector ? '[x, y, z] vector' : 'number'} value`,
            path: [...at, 'value'],
          })
        }
      })
    })
  })

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

export function parseSceneFile(json: unknown, filePath: string): SceneFile {
  if (isPlainObject(json) && 'version' in json && json.version !== SCENE_FILE_VERSION) {
    throw new SchemaError(filePath, [
      { path: 'version', message: `Unsupported version ${JSON.stringify(json.version)}; expected ${SCENE_FILE_VERSION}` },
    ])
  }
  const result = sceneFileSchema.safeParse(json)
  if (!result.success) {
    throw new SchemaError(
      filePath,
      result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    )
  }
  return result.data as SceneFile
}

export function serializeSceneFile(file: SceneFile): string {
  const ordered: SceneFile = {
    version: file.version,
    id: file.id,
    name: file.name,
    instances: file.instances.map((i) => ({
      id: i.id,
      object: i.object,
      transform: { position: i.transform.position, rotation: i.transform.rotation, scale: i.transform.scale },
      ...(i.materials !== undefined ? { materials: i.materials } : {}),
      visible: i.visible,
      ...(i.animation !== undefined ? { animation: i.animation } : {}),
    })),
    camera: {
      projection: file.camera.projection,
      fov: file.camera.fov,
      position: file.camera.position,
      target: file.camera.target,
    },
    lighting: { preset: file.lighting.preset, intensity: file.lighting.intensity, rotation: file.lighting.rotation },
    environment: {
      kind: file.environment.kind,
      ...(file.environment.hdri !== undefined ? { hdri: file.environment.hdri } : {}),
      intensity: file.environment.intensity,
      background: file.environment.background,
      color: file.environment.color,
      blur: file.environment.blur,
    },
    post: { effects: file.post.effects },
    timeline: {
      duration: file.timeline.duration,
      fps: file.timeline.fps,
      loop: file.timeline.loop,
      tracks: file.timeline.tracks.map((t) => ({
        target: t.target,
        keys: t.keys.map((k) => ({ t: k.t, value: k.value, ease: k.ease })),
      })),
    },
    ...(file.look ? { look: compactLook(file.look) } : {}),
  }
  return JSON.stringify(ordered, null, 2) + '\n'
}

export function defaultSceneFile(id: string, name: string): SceneFile {
  return {
    version: 1,
    id,
    name,
    instances: [],
    camera: { projection: 'perspective', fov: 45, position: [3, 2.2, 3], target: [0, 0.5, 0] },
    lighting: { preset: 'studio', intensity: 1, rotation: 0 },
    environment: { kind: 'studio', intensity: 1, background: 'color', color: '#1e1e1e', blur: 0.4 },
    post: { effects: [] },
    timeline: { duration: 4, fps: 30, loop: true, tracks: [] },
  }
}
