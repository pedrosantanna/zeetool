import { z } from 'zod'
import { namedPalette } from '../model/palette.js'

/**
 * Adaptation ops of an object (`adapt: AdaptOp[]`): changes applied to the loaded mesh, whatever its source, after
 * loading and before materials, so a mesh fits a style (see `@zee-tool/engine/mesh` `applyAdapt`). Node-safe (zod only).
 *
 * - `facet`     unweld to flat per-face normals (low-poly, retro, poster).
 * - `simplify`  fewer triangles by `ratio` (0-1 of the current count) or down to `triangles` (meshoptimizer).
 * - `smooth`    smooth normals; edges sharper than `creaseAngle` degrees stay hard.
 * - `round`     bevel-like normal rounding: blends each normal toward the average at its position by `amount`.
 * - `inflate`   pushes vertices along their smooth normals by `amount` of the object's largest size (chunkier toys).
 * - `snapColors` snaps vertex colours, material colours and kit colours to a palette (named or a list of #rrggbb).
 */
export type AdaptOp =
  | { op: 'facet' }
  | { op: 'simplify'; ratio?: number; triangles?: number }
  | { op: 'smooth'; creaseAngle?: number }
  | { op: 'round'; amount?: number }
  | { op: 'inflate'; amount: number }
  | { op: 'snapColors'; palette: string | string[] }

export const ADAPT_OPS = ['facet', 'simplify', 'smooth', 'round', 'inflate', 'snapColors'] as const
export const MAX_ADAPT_OPS = 16

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Expected #rrggbb')

export const adaptOpSchema: z.ZodType<AdaptOp> = z.union([
  z.object({ op: z.literal('facet') }).strict().describe('Unweld to flat per-face normals (faceted look).'),
  z
    .object({
      op: z.literal('simplify'),
      ratio: z.number().gt(0).max(1).optional().describe('Keep this fraction of the triangles (0 to 1). Give ratio or triangles, not both.'),
      triangles: z.number().int().min(4).optional().describe('Reduce to about this many triangles per mesh. Give ratio or triangles, not both.'),
    })
    .strict()
    .refine((o) => (o.ratio === undefined) !== (o.triangles === undefined), { message: 'simplify needs exactly one of ratio or triangles' })
    .describe('Fewer triangles through meshoptimizer; the seams of the mesh stay put.'),
  z
    .object({
      op: z.literal('smooth'),
      creaseAngle: z.number().min(0).max(180).default(30).describe('Edges whose faces meet at this angle (degrees) or more stay hard. 180 smooths everything.'),
    })
    .strict()
    .describe('Recompute smooth normals with a crease angle.'),
  z
    .object({
      op: z.literal('round'),
      amount: z.number().min(0).max(1).default(0.5).describe('0 keeps the normals, 1 uses the average normal at each position (pillow edges).'),
    })
    .strict()
    .describe('Bevel-like normal rounding: soft edge shading without changing the silhouette.'),
  z
    .object({
      op: z.literal('inflate'),
      amount: z.number().min(-0.2).max(0.2).describe('Push distance as a fraction of the largest size of the object (0.02 = 2%). Negative shrinks.'),
    })
    .strict()
    .describe('Pushes vertices along their smooth normals for chunkier toy-like forms.'),
  z
    .object({
      op: z.literal('snapColors'),
      palette: z
        .union([z.string().min(1), z.array(hex).min(1).max(64)])
        .describe('A named built-in palette (see the zee-style skill) or a list of #rrggbb colours.'),
    })
    .strict()
    .refine((o) => typeof o.palette !== 'string' || namedPalette(o.palette) !== undefined, { message: 'unknown palette name (see NAMED_PALETTES)', path: ['palette'] })
    .describe('Snaps vertex colours, material base colours and kit colours to the nearest palette colour.'),
]) as unknown as z.ZodType<AdaptOp>

export const adaptSchema = z.array(adaptOpSchema).max(MAX_ADAPT_OPS)
