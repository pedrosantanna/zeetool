import type { Texture } from 'three'
import type { Node, NodeMaterial } from 'three/webgpu'
import {
  BUILTIN_PREFIX,
  isGraphMaterial,
  type MaterialSpec,
  type ParamValue,
  type ShaderGraph,
  type ShaderPreset,
} from '../schema/material.js'
import { compileGraph, GraphError, graphTopologyHash } from './graph/compile.js'
import { PRESET_PARAMS, type ParamDef, resolveParams } from './params.js'
import { createModuleMaterial, ShaderModuleError } from './moduleMaterial.js'
import { buildClay } from './presets/clay.js'
import { buildGlass } from './presets/glass.js'
import { buildIllustration } from './presets/illustration.js'
import { buildPlush } from './presets/plush.js'
import type { LookUniforms } from './lookUniforms.js'
import { buildMatcap } from './presets/matcap.js'
import { buildPbr } from './presets/pbr.js'
import { buildPixel } from './presets/pixel.js'
import { buildToon } from './presets/toon.js'

export { GraphError, ShaderModuleError }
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
  /** Shared look uniforms the Stage owns (key light, background tones, pixel size); default: `defaultLookUniforms()`. */
  look?: LookUniforms
}

export interface MaterialBuild {
  /** `preset:<name>`, `module:<resolved url>` (without the version) or `graph:<topology hash>`. */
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
  /**
   * Graph builds only: writes the param values of a graph with the same topology (same key) into the
   * uniforms; returns warnings. `update` is a no-op for graph builds.
   */
  updateGraph?(graph: ShaderGraph): Promise<string[]>
  dispose(): void
}

export interface MaterialReport {
  warnings: string[]
  error: string | null
  /** Graph materials: the node the error belongs to, when there is one. */
  errorNodeId?: string
  /** Rig and animation problems of the object (e.g. `No humanoid bone map: …`), set by the Stage when there are any (RF4). */
  problems?: string[]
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
  illustration: buildIllustration,
  plush: buildPlush,
}

export interface MaterialContextOptions {
  /** Absolute URL of the object file's directory, ending with `/`. */
  objectBaseUrl: string
  /** Absolute URL that `builtin:` refs resolve against, ending with `/`. */
  builtinBaseUrl: string
  loadTexture?: (url: string) => Promise<Texture>
  moduleVersion?: number
  look?: LookUniforms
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
    ...(opts.look ? { look: opts.look } : {}),
  }
}

/** Same key → the binder updates the build in place. Graph keys change only with the graph topology. */
export function materialKey(spec: MaterialSpec, ctx: MaterialContext): string {
  if ('module' in spec) return `module:${ctx.resolveModule(spec.module)}`
  if (isGraphMaterial(spec)) return `graph:${graphTopologyHash(spec.graph)}`
  return `preset:${spec.preset}`
}

async function createGraphMaterial(graph: ShaderGraph, ctx: MaterialContext): Promise<MaterialBuild> {
  const compiled = await compileGraph(graph, ctx)
  return {
    key: `graph:${graphTopologyHash(graph)}`,
    material: compiled.material,
    shells: [],
    warnings: compiled.warnings,
    params: [],
    uniforms: compiled.uniforms,
    update: async () => [],
    async updateGraph(next) {
      const r = await compiled.update(next)
      // Only reachable on a key collision: the binder rebuilds when the topology hash differs.
      return r === false ? ['graph topology changed; reload the material to rebuild it'] : r
    },
    dispose: () => compiled.dispose(),
  }
}

/**
 * Builds a TSL node material for a preset, a custom module or a node graph. Preset builds never throw
 * (bad params and texture failures become warnings); module failures reject with `ShaderModuleError`
 * and graph failures (cycles, type mismatches) with `GraphError`.
 */
export async function createMaterial(spec: MaterialSpec, ctx: MaterialContext): Promise<MaterialBuild> {
  if ('module' in spec) return createModuleMaterial(spec, ctx)
  if (isGraphMaterial(spec)) return createGraphMaterial(spec.graph, ctx)
  const defs = PRESET_PARAMS[spec.preset]
  const resolved = resolveParams(defs, spec.params)
  const parts = await PRESET_BUILDERS[spec.preset](resolved.values, ctx)
  const shells = parts.shells ?? []
  // Hints for export (export/exportObject.ts maps presets to glTF PBR from these).
  parts.material.userData.zeePreset = spec.preset
  parts.material.userData.zeeParams = { ...resolved.values }
  return {
    key: materialKey(spec, ctx),
    material: parts.material,
    shells,
    warnings: [...resolved.warnings, ...(parts.warnings ?? [])],
    params: defs,
    uniforms: parts.uniforms,
    async update(params) {
      const next = resolveParams(defs, params)
      parts.material.userData.zeeParams = { ...next.values }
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
