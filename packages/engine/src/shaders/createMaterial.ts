import type { Texture } from 'three'
import type { Node, NodeMaterial } from 'three/webgpu'
import { BUILTIN_PREFIX, type MaterialSpec, type ParamValue, type ShaderPreset } from '../schema/material.js'
import { PRESET_PARAMS, type ParamDef, resolveParams } from './params.js'
import { createModuleMaterial, ShaderModuleError } from './moduleMaterial.js'
import { buildClay } from './presets/clay.js'
import { buildGlass } from './presets/glass.js'
import { buildMatcap } from './presets/matcap.js'
import { buildPbr } from './presets/pbr.js'
import { buildPixel } from './presets/pixel.js'
import { buildToon } from './presets/toon.js'

export { ShaderModuleError }
export { defaultLoadTexture } from './textures.js'

export interface MaterialContext {
  /** `builtin:x` → builtinBaseUrl + x; anything else resolves against the object file's directory. */
  resolveTexture(ref: string): string
  /** Resolves a module path against the object file's directory. */
  resolveModule(ref: string): string
  /** Default: `TextureLoader.loadAsync`. Color maps (matcap) are marked sRGB by the caller. */
  loadTexture?(url: string): Promise<Texture>
  /** Appended as `?v=<n>` to the module URL so an edited module is imported again. */
  moduleVersion?: number
}

export interface MaterialBuild {
  /** `preset:<name>` or `module:<resolved url>` (without the version). */
  key: string
  material: NodeMaterial
  /** Extra hull passes rendered with the same geometry (toon outline). */
  shells: NodeMaterial[]
  /** Warnings from the initial build (param resolution, texture loads). */
  warnings: string[]
  /** The param definitions values are resolved against (preset table or the module's `params`). */
  params: ParamDef[]
  /** Uniform or texture node per param key, for inspection; `update` mutates these in place. */
  uniforms: Record<string, Node & { value: unknown }>
  /** Applies new param values in place through the uniforms; returns resolveParams/texture warnings. */
  update(params: Record<string, ParamValue>): Promise<string[]>
  dispose(): void
}

export interface MaterialReport {
  warnings: string[]
  error: string | null
}

/** What a preset builder returns; `createMaterial` adds param resolution around it. */
export interface PresetParts {
  material: NodeMaterial
  shells?: NodeMaterial[]
  uniforms: Record<string, Node & { value: unknown }>
  warnings?: string[]
  /** Receives resolved values; returns warnings (texture loads). */
  update(values: Record<string, ParamValue>): Promise<string[]> | string[] | void
  dispose?(): void
}

export type PresetBuilder = (values: Record<string, ParamValue>, ctx: MaterialContext) => Promise<PresetParts> | PresetParts

const PRESET_BUILDERS: Record<ShaderPreset, PresetBuilder> = {
  pbr: buildPbr,
  toon: buildToon,
  pixel: buildPixel,
  matcap: buildMatcap,
  clay: buildClay,
  glass: buildGlass,
}

export interface MaterialContextOptions {
  /** Absolute URL of the object file's directory, ending with `/`. */
  objectBaseUrl: string
  /** Absolute URL that `builtin:` refs resolve against, ending with `/`. */
  builtinBaseUrl: string
  loadTexture?: (url: string) => Promise<Texture>
  moduleVersion?: number
}

export function createMaterialContext(opts: MaterialContextOptions): MaterialContext {
  return {
    resolveTexture: (ref) =>
      ref.startsWith(BUILTIN_PREFIX)
        ? new URL(ref.slice(BUILTIN_PREFIX.length), opts.builtinBaseUrl).href
        : new URL(ref, opts.objectBaseUrl).href,
    resolveModule: (ref) => new URL(ref, opts.objectBaseUrl).href,
    ...(opts.loadTexture ? { loadTexture: opts.loadTexture } : {}),
    ...(opts.moduleVersion === undefined ? {} : { moduleVersion: opts.moduleVersion }),
  }
}

export function materialKey(spec: MaterialSpec, ctx: MaterialContext): string {
  return 'module' in spec ? `module:${ctx.resolveModule(spec.module)}` : `preset:${spec.preset}`
}

/**
 * Builds a TSL node material for a preset or a custom module. Preset builds never throw (bad params and
 * texture failures become warnings); module failures reject with `ShaderModuleError`.
 */
export async function createMaterial(spec: MaterialSpec, ctx: MaterialContext): Promise<MaterialBuild> {
  if ('module' in spec) return createModuleMaterial(spec, ctx)
  const defs = PRESET_PARAMS[spec.preset]
  const resolved = resolveParams(defs, spec.params)
  const parts = await PRESET_BUILDERS[spec.preset](resolved.values, ctx)
  const shells = parts.shells ?? []
  return {
    key: materialKey(spec, ctx),
    material: parts.material,
    shells,
    warnings: [...resolved.warnings, ...(parts.warnings ?? [])],
    params: defs,
    uniforms: parts.uniforms,
    async update(params) {
      const next = resolveParams(defs, params)
      const extra = (await parts.update(next.values)) ?? []
      return [...next.warnings, ...extra]
    },
    dispose() {
      parts.dispose?.()
      parts.material.dispose()
      for (const s of shells) s.dispose()
    },
  }
}
