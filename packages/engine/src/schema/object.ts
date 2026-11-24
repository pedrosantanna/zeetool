import { z } from 'zod'
import { SchemaError } from './errors.js'

export const OBJECT_FILE_SUFFIX = '.object.json'

export type Vec3 = [number, number, number]

export type MeshSource =
  | {
      kind: 'primitive'
      primitive: 'box' | 'sphere' | 'cylinder' | 'plane' | 'torus'
      size?: Vec3
      segments?: number
    }
  | { kind: 'glb'; src: string } // path relative to the object file

export interface ObjectFile {
  version: 1
  /** kebab-case, matches /^[a-z0-9][a-z0-9-]*$/ */
  id: string
  name: string
  mesh: MeshSource
  /** rotation is in degrees */
  transform: { position: Vec3; rotation: Vec3; scale: Vec3 }
  materials: unknown[] // reserved, Phase 1
  rig: null // reserved, Phase 3
  deformers: unknown[] // reserved, Phase 3
  animations: unknown[] // reserved, Phase 3
}

const vec3 = z.tuple([z.number(), z.number(), z.number()])

const meshSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('primitive'),
    primitive: z.enum(['box', 'sphere', 'cylinder', 'plane', 'torus']),
    size: vec3.optional(),
    segments: z.number().int().min(3).optional(),
  }),
  z.object({ kind: z.literal('glb'), src: z.string().min(1) }),
])

const objectFileSchema = z.object({
  version: z.literal(1),
  id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/),
  name: z.string(),
  mesh: meshSchema,
  transform: z
    .object({
      position: vec3.default([0, 0, 0]),
      rotation: vec3.default([0, 0, 0]), // degrees
      scale: vec3.default([1, 1, 1]),
    })
    .default({ position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] }),
  materials: z.array(z.unknown()).default([]),
  rig: z.null().default(null),
  deformers: z.array(z.unknown()).default([]),
  animations: z.array(z.unknown()).default([]),
})

export function parseObjectFile(json: unknown, filePath: string): ObjectFile {
  const result = objectFileSchema.safeParse(json)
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
    version: 1,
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
