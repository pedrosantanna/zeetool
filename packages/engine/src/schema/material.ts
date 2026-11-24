import { z } from 'zod'
import { ID_PATTERN } from './common.js'

/** Built-in TSL shader presets. Their parameters are defined in `shaders/params.ts`. */
export const SHADER_PRESETS = ['pbr', 'toon', 'pixel', 'matcap', 'clay', 'glass'] as const
export type ShaderPreset = (typeof SHADER_PRESETS)[number]

/**
 * A material parameter value. Colors are `#rrggbb`. Textures are a path relative to the object
 * file (`./wood.png`) or a built-in asset (`builtin:matcaps/clay.png`).
 */
export type ParamValue = number | boolean | string

export const COLOR_PATTERN = /^#[0-9a-f]{6}$/i
export const BUILTIN_PREFIX = 'builtin:'
/** Custom shader modules are plain ES modules with no imports (see skills/zee-shader). */
export const SHADER_MODULE_SUFFIX = '.tsl.js'

export type MaterialSpec =
  | { id: string; preset: ShaderPreset; params: Record<string, ParamValue> }
  | { id: string; module: string; params: Record<string, ParamValue> }

const paramValueSchema = z.union([z.number(), z.boolean(), z.string()])
const paramsSchema = z
  .record(z.string(), paramValueSchema)
  .default({})
  .describe('Parameter values by key; missing keys use the preset or module defaults.')
const materialIdSchema = z.string().regex(ID_PATTERN).describe('Kebab-case material id, unique in the object.')

export const presetMaterialSchema = z
  .object({
    id: materialIdSchema,
    preset: z.enum(SHADER_PRESETS).describe('Built-in shader preset.'),
    params: paramsSchema,
  })
  .strict()

export const moduleMaterialSchema = z
  .object({
    id: materialIdSchema,
    module: z
      .string()
      .refine((s) => s.endsWith(SHADER_MODULE_SUFFIX), { message: `must end with ${SHADER_MODULE_SUFFIX}` })
      .describe('Path to a custom shader module (*.tsl.js), relative to the object file.'),
    params: paramsSchema,
  })
  .strict()

export const materialSpecSchema = z.union([presetMaterialSchema, moduleMaterialSchema])

export function isModuleMaterial(spec: MaterialSpec): spec is Extract<MaterialSpec, { module: string }> {
  return 'module' in spec
}
