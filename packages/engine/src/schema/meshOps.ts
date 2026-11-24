import { z } from 'zod'
import { PRIMITIVE_KINDS, type PrimitiveKind, type Vec2, type Vec3, vec2Schema, vec3Schema } from './common.js'

export type { Vec2 }

/**
 * A procedural mesh is a tree of operations evaluated by `buildProcedural` (`@zee-tool/engine/mesh`).
 * Primitive `size`/`segments` follow the same mapping as `mesh.kind: 'primitive'`.
 */
export type MeshOp =
  | { op: 'primitive'; primitive: PrimitiveKind; size?: Vec3; segments?: number }
  | { op: 'union' | 'subtract' | 'intersect'; a: MeshOp; b: MeshOp }
  | { op: 'transform'; of: MeshOp; position?: Vec3; rotation?: Vec3 /* degrees */; scale?: Vec3 }
  | { op: 'extrude'; profile: Vec2[]; depth: number; bevel?: number }

export const MAX_MESH_OP_DEPTH = 16
export const MAX_MESH_OP_NODES = 64

export const meshOpSchema: z.ZodType<MeshOp> = z.lazy(() =>
  z.union([
    z
      .object({
        op: z.literal('primitive'),
        primitive: z.enum(PRIMITIVE_KINDS),
        size: vec3Schema.optional(),
        segments: z.number().int().min(3).optional(),
      })
      .strict(),
    z.object({ op: z.enum(['union', 'subtract', 'intersect']), a: meshOpSchema, b: meshOpSchema }).strict(),
    z
      .object({
        op: z.literal('transform'),
        of: meshOpSchema,
        position: vec3Schema.optional(),
        rotation: vec3Schema.optional(),
        scale: vec3Schema.optional(),
      })
      .strict(),
    z
      .object({
        op: z.literal('extrude'),
        profile: z.array(vec2Schema).min(3),
        depth: z.number().positive(),
        bevel: z.number().min(0).optional(),
      })
      .strict(),
  ]),
)

/** Returns a problem description when the tree is too deep or too large, else null. */
export function checkMeshOpLimits(root: MeshOp): string | null {
  let nodes = 0
  let deepest = 0
  const visit = (op: MeshOp, depth: number): void => {
    nodes++
    deepest = Math.max(deepest, depth)
    if (op.op === 'union' || op.op === 'subtract' || op.op === 'intersect') {
      visit(op.a, depth + 1)
      visit(op.b, depth + 1)
    } else if (op.op === 'transform') {
      visit(op.of, depth + 1)
    }
  }
  visit(root, 1)
  if (deepest > MAX_MESH_OP_DEPTH) return `mesh op tree is ${deepest} levels deep (max ${MAX_MESH_OP_DEPTH})`
  if (nodes > MAX_MESH_OP_NODES) return `mesh op tree has ${nodes} nodes (max ${MAX_MESH_OP_NODES})`
  return null
}
