import { z } from 'zod'
import { ID_PATTERN, PRIMITIVE_KINDS, type PrimitiveKind, type Vec3, vec3Schema } from './common.js'
import { SchemaError } from './errors.js'
import { type MaterialSpec, materialSpecSchema } from './material.js'
import { type MeshOp, checkMeshOpLimits, meshOpSchema } from './meshOps.js'
import { migrateObjectFile } from './migrations.js'

export const OBJECT_FILE_SUFFIX = '.object.json'

export type { Vec3 }

export const OBJECT_FILE_VERSION = 2

export type MeshSource =
  | { kind: 'primitive'; primitive: PrimitiveKind; size?: Vec3; segments?: number }
  | { kind: 'glb'; src: string } // path relative to the object file
  | { kind: 'procedural'; root: MeshOp }

export interface ObjectFile {
  version: 2
  /** kebab-case, matches /^[a-z0-9][a-z0-9-]*$/ */
  id: string
  name: string
  mesh: MeshSource
  /** rotation is in degrees */
  transform: { position: Vec3; rotation: Vec3; scale: Vec3 }
  materials: MaterialSpec[]
  rig: null // reserved, Phase 3
  deformers: unknown[] // reserved, Phase 3
  animations: unknown[] // reserved, Phase 3
}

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
])

export const objectFileSchema = z
  .object({
    version: z.literal(2).describe('Schema version. Always 2; never edit by hand. Version 1 files are migrated on load.'),
    id: z
      .string()
      .regex(ID_PATTERN)
      .describe('Kebab-case identifier; must match the file name without .object.json.'),
    name: z.string().describe('Human-readable name shown in the inventory.'),
    mesh: meshSchema.describe('Mesh source: a primitive, a GLB reference or a procedural operation tree.'),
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
    rig: z.null().default(null).describe('Reserved for Phase 3. Keep as null.'),
    deformers: z.array(z.unknown()).default([]).describe('Reserved for Phase 3. Keep as [].'),
    animations: z.array(z.unknown()).default([]).describe('Reserved for Phase 3. Keep as [].'),
  })
  .strict()

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

export function parseObjectFile(json: unknown, filePath: string): ObjectFile {
  let input = json
  if (isPlainObject(json) && 'version' in json) {
    const v = json.version
    if (v === 1) input = migrateObjectFile(json)
    else if (v !== 2) {
      throw new SchemaError(filePath, [
        { path: 'version', message: `Unsupported version ${JSON.stringify(v)}; expected 1 or 2` },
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
  }
  return JSON.stringify(ordered, null, 2) + '\n'
}

export function defaultObjectFile(id: string, name: string, mesh: MeshSource): ObjectFile {
  return {
    version: 2,
    id,
    name,
    mesh,
    transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    materials: [],
    rig: null,
    deformers: [],
    animations: [],
  }
}
