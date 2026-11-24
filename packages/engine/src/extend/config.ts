// Node-safe: the `zee/zee.config.ts` extension API (types, `defineZeeConfig`, `validateZeeConfig`).
// Loaded by the dev server (app) and by the CLI (`validate` budgets); never imports three.
import { z } from 'zod'
import { RENDER_PRESETS, validateRenderPreset, type RenderPreset } from '../render/presets.js'
import { VIDEO_PRESETS, type VideoPreset } from '../render/videoPresets.js'
import { SHADER_PRESETS, type ParamValue, type ShaderPreset } from '../schema/material.js'

/** A material preset: a built-in shader preset with preset params, shown in the preset bar after the built-ins. */
export interface MaterialPresetDef {
  /** Unique within `presets.materials`. */
  id: string
  label: string
  base: ShaderPreset
  params: Record<string, ParamValue>
}

export interface ZeeConfig {
  presets?: {
    materials?: MaterialPresetDef[]
    /** Listed under "Workspace" in the Render dialog. */
    render?: RenderPreset[]
    /** Listed under "Workspace" in the Render dialog's Video and GIF modes. */
    video?: VideoPreset[]
  }
  /** Defaults for `zee-tool validate`; the `--max-tris` and `--max-texture` flags win. */
  budgets?: { maxTriangles?: number; maxTexture?: number }
  // Planned, not part of the type yet: `presets.lighting` and `panels`.
}

/** Identity helper for type-checked, autocompleted config files. */
export function defineZeeConfig(config: ZeeConfig): ZeeConfig {
  return config
}

const TOP_KEYS = ['presets', 'budgets']
const PRESET_KEYS = ['materials', 'render', 'video']
const BUDGET_KEYS = ['maxTriangles', 'maxTexture']

const paramValue = z.union([z.number(), z.boolean(), z.string()])
const materialPreset = z
  .object({
    id: z.string().min(1),
    label: z.string().min(1),
    base: z.enum(SHADER_PRESETS),
    params: z.record(z.string(), paramValue),
  })
  .strict()
const renderPreset = z
  .object({
    id: z.string().min(1),
    label: z.string().min(1),
    group: z.enum(['social', 'screen', 'icon']),
    width: z.number(),
    height: z.number(),
    format: z.enum(['png', 'webp', 'jpg']),
    quality: z.number().optional(),
    transparent: z.boolean(),
    supersample: z.union([z.literal(1), z.literal(2), z.literal(4)]),
  })
  .strict()
const videoPreset = z
  .object({
    id: z.string().min(1),
    label: z.string().min(1),
    group: z.enum(['social', 'screen', 'master', 'gif']),
    width: z.number().int().min(16).max(8192),
    height: z.number().int().min(16).max(8192),
    fps: z.union([z.literal(12), z.literal(15), z.literal(24), z.literal(30), z.literal(60)]),
    container: z.enum(['mp4', 'webm', 'gif']),
    codec: z.enum(['avc', 'vp9']).nullable(),
    bitrateMbps: z.number().positive().nullable(),
    maxColors: z.number().int().min(2).max(256).optional(),
  })
  .strict()
const budgetValue = z.number().int().min(1)

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

function issueText(err: z.ZodError): string {
  return err.issues.map((i) => (i.path.length ? `${i.path.join('.')}: ${i.message}` : i.message)).join('; ')
}

function unknownKeys(obj: Record<string, unknown>, allowed: string[], prefix: string, problems: string[]): void {
  for (const key of Object.keys(obj)) {
    if (!allowed.includes(key)) problems.push(`unknown key "${prefix}${key}"`)
  }
}

/** Validates a list entry by entry: invalid entries and duplicate or built-in ids become problems and are skipped. */
function parseList<T extends { id: string }>(
  value: unknown,
  path: string,
  schema: z.ZodType<T>,
  taken: Set<string>,
  problems: string[],
  extra?: (item: T) => string[],
): T[] | undefined {
  if (!Array.isArray(value)) {
    problems.push(`${path} must be an array`)
    return undefined
  }
  const out: T[] = []
  value.forEach((raw, i) => {
    const where = `${path}[${i}]`
    const parsed = schema.safeParse(raw)
    if (!parsed.success) return void problems.push(`${where}: ${issueText(parsed.error)}`)
    const item = parsed.data
    const bad = extra?.(item) ?? []
    if (bad.length) return void problems.push(`${where}: ${bad.join('; ')}`)
    if (taken.has(item.id)) return void problems.push(`${where}: id "${item.id}" is already taken`)
    taken.add(item.id)
    out.push(item)
  })
  return out.length ? out : undefined
}

/**
 * Checks the default export of `zee.config.ts`. Never throws: every defect becomes a problem string
 * and the offending part is left out of `config`, so the rest still applies.
 */
export function validateZeeConfig(input: unknown): { config: ZeeConfig; problems: string[] } {
  const problems: string[] = []
  const config: ZeeConfig = {}
  if (input === undefined || input === null) return { config, problems }
  if (!isRecord(input)) return { config, problems: ['the default export must be an object'] }
  unknownKeys(input, TOP_KEYS, '', problems)

  if (input.presets !== undefined) {
    if (!isRecord(input.presets)) problems.push('presets must be an object')
    else {
      const p = input.presets
      unknownKeys(p, PRESET_KEYS, 'presets.', problems)
      const presets: NonNullable<ZeeConfig['presets']> = {}
      if (p.materials !== undefined) {
        const m = parseList(p.materials, 'presets.materials', materialPreset, new Set(), problems)
        if (m) presets.materials = m
      }
      if (p.render !== undefined) {
        const taken = new Set(RENDER_PRESETS.map((r) => r.id))
        const r = parseList(p.render, 'presets.render', renderPreset, taken, problems, (x) => validateRenderPreset(x))
        if (r) presets.render = r
      }
      if (p.video !== undefined) {
        const taken = new Set(VIDEO_PRESETS.map((v) => v.id))
        const v = parseList(p.video, 'presets.video', videoPreset, taken, problems, (x) =>
          x.container === 'gif' ? [] : x.codec === null || x.bitrateMbps === null ? ['codec and bitrateMbps are required unless container is "gif"'] : [],
        )
        if (v) presets.video = v
      }
      if (Object.keys(presets).length) config.presets = presets
    }
  }

  if (input.budgets !== undefined) {
    if (!isRecord(input.budgets)) problems.push('budgets must be an object')
    else {
      const b = input.budgets
      unknownKeys(b, BUDGET_KEYS, 'budgets.', problems)
      const budgets: NonNullable<ZeeConfig['budgets']> = {}
      for (const key of ['maxTriangles', 'maxTexture'] as const) {
        if (b[key] === undefined) continue
        const parsed = budgetValue.safeParse(b[key])
        if (parsed.success) budgets[key] = parsed.data
        else problems.push(`budgets.${key} must be a positive integer`)
      }
      if (Object.keys(budgets).length) config.budgets = budgets
    }
  }
  return { config, problems }
}
