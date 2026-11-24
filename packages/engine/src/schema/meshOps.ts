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
        primitive: z.enum(PRIMITIVE_KINDS).describe('Built-in shape: box, sphere, cylinder, plane or torus.'),
        size: vec3Schema.optional().describe('Dimensions [x, y, z], same mapping as mesh.kind primitive.'),
        segments: z.number().int().min(3).optional().describe('Radial or width segment count (integer, at least 3).'),
      })
      .strict()
      .describe('A primitive leaf.'),
    z
      .object({
        op: z.enum(['union', 'subtract', 'intersect']).describe('Boolean operation applied as a op b.'),
        a: meshOpSchema.describe('Left operand.'),
        b: meshOpSchema.describe('Right operand (subtracted from a for subtract).'),
      })
      .strict()
      .describe('A boolean (CSG) node.'),
    z
      .object({
        op: z.literal('transform'),
        of: meshOpSchema.describe('The operation to transform.'),
        position: vec3Schema.optional().describe('Translation [x, y, z].'),
        rotation: vec3Schema.optional().describe('Rotation [x, y, z] in degrees (XYZ order).'),
        scale: vec3Schema.optional().describe('Scale [x, y, z].'),
      })
      .strict()
      .describe('Moves, rotates or scales a subtree.'),
    z
      .object({
        op: z.literal('extrude'),
        profile: z.array(vec2Schema).min(3).describe('Closed 2D outline [[x, y], ...] in the XY plane, at least 3 points.'),
        depth: z.number().positive().describe('Extrusion depth along z, centered on the origin.'),
        bevel: z.number().min(0).optional().describe('Bevel size; 0 or absent means no bevel.'),
      })
      .strict()
      .describe('Extrudes a 2D profile.'),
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
