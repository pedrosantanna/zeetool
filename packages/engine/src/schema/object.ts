import { z } from 'zod'
import { ID_PATTERN, PRIMITIVE_KINDS, type PrimitiveKind, type Vec3, vec3Schema } from './common.js'
import { SchemaError } from './errors.js'
import { type Look, lookSchema } from './look.js'
import { type AdaptOp, adaptSchema } from './adapt.js'
import { compactLook } from '../styles/catalog.js'
import { type MaterialSpec, type ParamValue, materialSpecSchema } from './material.js'
import { type MeshOp, checkMeshOpLimits, meshOpSchema } from './meshOps.js'
import { migrateObjectFile } from './migrations.js'
import {
  CHARACTER_STYLES,
  HUMANOID_BONES,
  LOOP_IDS,
  MOTION_IDS,
  type CharacterParams,
  type CharacterStyle,
  type DeformerSpec,
  type HumanoidBone,
  type LoopId,
  type MotionId,
} from '../rig/types.js'

// The shared rig constants live in rig/types.ts (three-free); re-exported so the engine root exposes them.
export { CHARACTER_STYLES, HUMANOID_BONES, LOOP_IDS, MOTION_IDS }
export type { CharacterParams, CharacterStyle, DeformerSpec, HumanoidBone, LoopId, MotionId }

export const OBJECT_FILE_SUFFIX = '.object.json'

/** Code-modeled objects are plain ES modules with no imports: `export default function build(kit, params)` (see skills/zee-mesh). */
export const MODEL_MODULE_SUFFIX = '.model.js'

export type { Vec3 }

export const OBJECT_FILE_VERSION = 3

export type MeshSource =
  | { kind: 'primitive'; primitive: PrimitiveKind; size?: Vec3; segments?: number }
  | { kind: 'glb'; src: string } // path relative to the object file
  | { kind: 'procedural'; root: MeshOp }
  | { kind: 'character'; style: CharacterStyle; params: CharacterParams; skin: string; outfit: string } // skin/outfit are #rrggbb
  | { kind: 'model'; module: string; params?: Record<string, ParamValue> } // module: ./x.model.js, relative to the object file

export type RigSpec =
  | { kind: 'procedural' } // skeleton built by the character generator
  | { kind: 'glb'; humanoid: Partial<Record<HumanoidBone, string>> | 'auto' } // bones from the GLB; 'auto' = detectHumanoid

export interface AnimationSpec {
  id: string
  source: { kind: 'loop'; loop: LoopId } | { kind: 'glb'; clip: string } | { kind: 'motion'; motion: MotionId }
  /** 0.1 to 4 */
  speed: number
  loop: boolean
}

export interface ObjectFile {
  version: 3
  /** kebab-case, matches /^[a-z0-9][a-z0-9-]*$/ */
  id: string
  name: string
  mesh: MeshSource
  /** rotation is in degrees */
  transform: { position: Vec3; rotation: Vec3; scale: Vec3 }
  materials: MaterialSpec[]
  rig: RigSpec | null
  deformers: DeformerSpec[]
  animations: AnimationSpec[]
  /** id of the animation that plays by default, or null */
  activeAnimation: string | null
  /** View look (style, background, light, outline, shadow); absent = the stage's default appearance */
  look?: Look
  /** Entry and idle motion of the object's parts; absent = neither plays */
  motion?: ObjectMotion
  /** Mesh adaptation ops evaluated after the mesh loads and before materials; absent = the mesh as loaded */
  adapt?: AdaptOp[]
}

/**
 * Part motion of an object (`rig/entry.ts`): `entry` drops the parts tagged `userData.entryDelay` in on a spring
 * when the object is shown (the whole object when none is tagged); `idle` then plays each node's `userData.idle(node, t)`,
 * or a gentle bob. Not the same as `animations[]` motion presets, which move the whole object root.
 */
export interface ObjectMotion {
  entry: boolean
  idle: boolean
}

const COLOR_HEX = /^#[0-9a-fA-F]{6}$/
const unit = (text: string, def: number) => z.number().min(0).max(1).default(def).describe(text)

const characterParamsSchema = z
  .object({
    height: unit('Body height, 0 (short) to 1 (tall).', 0.5),
    build: unit('Body build, 0 (slim) to 1 (heavy).', 0.5),
    genderPresentation: z
      .number()
      .min(-1)
      .max(1)
      .default(0)
      .describe('Continuous body-shape axis from -1 to 1; 0 is neutral.'),
    headScale: unit('Head size, 0 to 1.', 0.5),
    legLength: unit('Leg length relative to the torso, 0 to 1.', 0.5),
    shoulderWidth: unit('Shoulder width, 0 to 1.', 0.5),
  })
  .strict()

const axisSchema = z.enum(['x', 'y', 'z'])

const deformerSchema = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('bend').describe('Bends the mesh around an axis.'),
      axis: axisSchema.describe('Axis the bend runs along.'),
      angle: z.number().describe('Bend angle in degrees.'),
      center: z.number().describe('Position along the axis where the bend is centered.'),
      extent: z.number().positive().describe('Length along the axis over which the bend applies.'),
    })
    .strict(),
  z
    .object({
      kind: z.literal('twist').describe('Twists the mesh around an axis.'),
      axis: axisSchema.describe('Axis the twist runs along.'),
      angle: z.number().describe('Total twist angle in degrees across the extent.'),
      extent: z.number().positive().describe('Length along the axis over which the twist applies.'),
    })
    .strict(),
  z
    .object({
      kind: z.literal('taper').describe('Scales the cross-section along an axis.'),
      axis: axisSchema.describe('Axis the taper runs along.'),
      amount: z.number().min(-1).max(1).describe('Taper amount, -1 to 1.'),
      extent: z.number().positive().describe('Length along the axis over which the taper applies.'),
    })
    .strict(),
  z
    .object({
      kind: z.literal('lattice').describe('Free-form lattice deformation.'),
      resolution: z
        .tuple([z.number().int().min(2).max(6), z.number().int().min(2).max(6), z.number().int().min(2).max(6)])
        .describe('Lattice points per axis [x, y, z], each an integer from 2 to 6.'),
      offsets: z.array(vec3Schema).describe('One [x, y, z] offset per lattice point; length is the product of the resolution.'),
    })
    .strict()
    .superRefine((lat, ctx) => {
      const [x, y, z] = lat.resolution
      const expected = x * y * z
      if (lat.offsets.length !== expected) {
        ctx.addIssue({
          code: 'custom',
          message: `lattice offsets must have ${expected} entries (${x}x${y}x${z}), got ${lat.offsets.length}`,
          path: ['offsets'],
        })
      }
    }),
])

const rigSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('procedural').describe('Skeleton built by the character generator.') }).strict(),
  z
    .object({
      kind: z.literal('glb').describe('Skeleton taken from the GLB.'),
      humanoid: z
        .union([z.literal('auto'), z.partialRecord(z.enum(HUMANOID_BONES), z.string().min(1))])
        .describe('"auto" detects the humanoid bones from the GLB, or map VRM bone names to GLB bone names.'),
    })
    .strict(),
])

const animationSchema = z
  .object({
    id: z.string().regex(ID_PATTERN).describe('Kebab-case animation id, unique within the object.'),
    source: z
      .discriminatedUnion('kind', [
        z.object({ kind: z.literal('loop').describe('A built-in procedural loop.'), loop: z.enum(LOOP_IDS).describe('Loop name.') }).strict(),
        z.object({ kind: z.literal('glb').describe('A clip stored in the GLB.'), clip: z.string().min(1).describe('Clip name in the GLB.') }).strict(),
        z
          .object({
            kind: z.literal('motion').describe('A whole-object motion preset that moves the object root; works for any object, rigged or not.'),
            motion: z.enum(MOTION_IDS).describe('Motion name: spin, float, bounce, sway or pulse.'),
          })
          .strict(),
      ])
      .describe('Where the animation comes from.'),
    speed: z.number().min(0.1).max(4).default(1).describe('Playback speed multiplier, 0.1 to 4.'),
    loop: z.boolean().default(true).describe('Whether the animation repeats.'),
  })
  .strict()

const meshSchema = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('primitive'),
      primitive: z.enum(PRIMITIVE_KINDS).describe('Built-in shape: box, sphere, cylinder, plane or torus.'),
      size: vec3Schema.optional().describe('Dimensions [x, y, z] in scene units.'),
      segments: z.number().int().min(3).optional().describe('Radial or width segment count (integer, at least 3).'),
    })
    .strict(),
  z
    .object({
      kind: z.literal('glb'),
      src: z.string().min(1).describe('Path to the GLB file, relative to the object file.'),
    })
    .strict(),
  z
    .object({
      kind: z.literal('procedural'),
      root: meshOpSchema.describe(
        'Root of the mesh operation tree (max 16 levels, 64 nodes). See the zee-mesh skill for the operation tree.',
      ),
    })
    .strict()
    .superRefine((mesh, ctx) => {
      const problem = checkMeshOpLimits(mesh.root)
      if (problem) ctx.addIssue({ code: 'custom', message: problem, path: ['root'] })
    }),
  z
    .object({
      kind: z.literal('character'),
      style: z.enum(CHARACTER_STYLES).describe('Look of the generated body: stylized, realistic or videogame.'),
      params: characterParamsSchema
        .default({ height: 0.5, build: 0.5, genderPresentation: 0, headScale: 0.5, legLength: 0.5, shoulderWidth: 0.5 })
        .describe('Body proportions. All 0 to 1 except genderPresentation (-1 to 1).'),
      skin: z.string().regex(COLOR_HEX, 'Expected #rrggbb').default('#e8b996').describe('Skin color as #rrggbb.'),
      outfit: z.string().regex(COLOR_HEX, 'Expected #rrggbb').default('#3b5bdb').describe('Outfit color as #rrggbb.'),
    })
    .strict(),
  z
    .object({
      kind: z.literal('model'),
      module: z
        .string()
        .refine((s) => s.endsWith(MODEL_MODULE_SUFFIX), { message: `must end with ${MODEL_MODULE_SUFFIX}` })
        .describe(
          'Path to a code-modeled object module (*.model.js, no imports, `export default function build(kit, params)` returning a THREE.Group), relative to the object file. See the zee-mesh skill.',
        ),
      params: z
        .record(z.string(), z.union([z.number(), z.boolean(), z.string()]))
        .optional()
        .describe('Values passed to build(kit, params) as `params`; the module decides their meaning and defaults.'),
    })
    .strict(),
])

export const objectFileSchema = z
  .object({
    version: z.literal(3).describe('Schema version. Always 3; never edit by hand. Version 1 and 2 files are migrated on load.'),
    id: z
      .string()
      .regex(ID_PATTERN)
      .describe('Kebab-case identifier; must match the file name without .object.json.'),
    name: z.string().describe('Human-readable name shown in the inventory.'),
    mesh: meshSchema.describe('Mesh source: a primitive, a GLB reference, a procedural operation tree, a generated character or a code-modeled module.'),
    transform: z
      .object({
        position: vec3Schema.default([0, 0, 0]).describe('Position [x, y, z].'),
        rotation: vec3Schema.default([0, 0, 0]).describe('Rotation [x, y, z] in degrees.'), // degrees
        scale: vec3Schema.default([1, 1, 1]).describe('Scale [x, y, z].'),
      })
      .strict()
      .default({ position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] })
      .describe('Object transform.'),
    materials: z
      .array(materialSpecSchema)
      .default([])
      .describe('Shader materials. [] keeps the mesh materials (GLB) or the default grey PBR; otherwise materials[0] applies to the whole object.'),
    rig: rigSchema
      .nullable()
      .default(null)
      .describe('Skeleton: null (none), { kind: "procedural" } for character meshes or { kind: "glb", humanoid } for a GLB rig.'),
    deformers: z.array(deformerSchema).default([]).describe('Deformers applied to the mesh, in order.'),
    animations: z.array(animationSchema).default([]).describe('Animations available on this object.'),
    activeAnimation: z
      .string()
      .nullable()
      .default(null)
      .describe('Id of the animation that plays by default, or null. Must match an animations[].id.'),
    look: lookSchema.optional().describe('View look: style, background, key light, outlines and cast shadow. Absent keeps the default appearance.'),
    adapt: adaptSchema
      .optional()
      .describe('Mesh adaptation ops (facet, simplify, smooth, round, inflate, snapColors) applied in order after the mesh loads, whatever its source, and before materials. See the zee-style skill. Absent keeps the mesh as loaded.'),
    motion: z
      .object({
        entry: z
          .boolean()
          .default(true)
          .describe('Drop the parts in on a spring when the object is shown (parts tagged userData.entryDelay in a *.model.js; otherwise the whole object).'),
        idle: z
          .boolean()
          .default(true)
          .describe("After the entry, play each node's userData.idle(node, t), or a gentle bob when the object has none."),
      })
      .strict()
      .optional()
      .describe('Entry and idle motion of the parts. Absent plays neither. Pure functions of time, so renders are deterministic.'),
  })
  .strict()
  .superRefine((file, ctx) => {
    if (file.mesh.kind === 'character' && file.rig?.kind !== 'procedural') {
      ctx.addIssue({ code: 'custom', message: 'character meshes need rig.kind "procedural"', path: ['rig'] })
    }
    const seen = new Set<string>()
    file.animations.forEach((a, i) => {
      if (seen.has(a.id)) ctx.addIssue({ code: 'custom', message: `Duplicate animation id "${a.id}"`, path: ['animations', i, 'id'] })
      seen.add(a.id)
    })
    if (file.activeAnimation !== null && !seen.has(file.activeAnimation)) {
      ctx.addIssue({
        code: 'custom',
        message: `activeAnimation "${file.activeAnimation}" does not match any animations[].id`,
        path: ['activeAnimation'],
      })
    }
  })

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

export function parseObjectFile(json: unknown, filePath: string): ObjectFile {
  let input = json
  if (isPlainObject(json) && 'version' in json) {
    const v = json.version
    if (v === 1 || v === 2) input = migrateObjectFile(json)
    else if (v !== 3) {
      throw new SchemaError(filePath, [
        { path: 'version', message: `Unsupported version ${JSON.stringify(v)}; expected 1, 2 or 3` },
      ])
    }
  }
  const result = objectFileSchema.safeParse(input)
  if (!result.success) {
    throw new SchemaError(
      filePath,
      result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    )
  }
  return result.data as ObjectFile
}

export function serializeObjectFile(file: ObjectFile): string {
  const ordered: ObjectFile = {
    version: file.version,
    id: file.id,
    name: file.name,
    mesh: file.mesh,
    transform: file.transform,
    materials: file.materials,
    rig: file.rig,
    deformers: file.deformers,
    animations: file.animations,
    activeAnimation: file.activeAnimation,
    ...(file.look ? { look: compactLook(file.look) } : {}),
    ...(file.motion ? { motion: file.motion } : {}),
    ...(file.adapt && file.adapt.length > 0 ? { adapt: file.adapt } : {}),
  }
  return JSON.stringify(ordered, null, 2) + '\n'
}

export function defaultObjectFile(id: string, name: string, mesh: MeshSource): ObjectFile {
  return {
    version: 3,
    id,
    name,
    mesh,
    transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    materials: [],
    rig: null,
    deformers: [],
    animations: [],
    activeAnimation: null,
  }
}
