import type { DataTexture } from 'three'
import * as tsl from 'three/tsl'
import {
  MeshBasicNodeMaterial,
  MeshPhysicalNodeMaterial,
  MeshStandardNodeMaterial,
  MeshToonNodeMaterial,
  type Node,
  type NodeMaterial,
} from 'three/webgpu'
import type { MaterialSpec } from '../schema/material.js'
import type { MaterialBuild, MaterialContext } from './createMaterial.js'
import { type ParamDef, resolveParams, validateParamDefs } from './params.js'
import { TextureSlot, whiteTexture } from './textures.js'
import { createParamUniforms } from './uniforms.js'

/** A custom shader module failed to import, declared invalid exports, or its factory failed. */
export class ShaderModuleError extends Error {
  override readonly name = 'ShaderModuleError'
  /** The module path as written in the object file. */
  readonly module: string

  constructor(module: string, cause: unknown) {
    super(cause instanceof Error ? cause.message : String(cause), { cause })
    this.module = module
  }
}

export const MODULE_BASES = ['standard', 'physical', 'toon', 'basic'] as const
export type ModuleBase = (typeof MODULE_BASES)[number]

/** Material slots a module factory may return. */
export const MODULE_NODE_KEYS = [
  'colorNode',
  'normalNode',
  'roughnessNode',
  'metalnessNode',
  'emissiveNode',
  'opacityNode',
  'positionNode',
] as const
type ModuleNodeKey = (typeof MODULE_NODE_KEYS)[number]

const BASE_CLASSES: Record<ModuleBase, new () => NodeMaterial> = {
  standard: MeshStandardNodeMaterial,
  physical: MeshPhysicalNodeMaterial,
  toon: MeshToonNodeMaterial,
  basic: MeshBasicNodeMaterial,
}

type Uniforms = Record<string, Node & { value: unknown }>

interface ModuleShape {
  create: (args: { tsl: typeof tsl; uniforms: Uniforms }) => unknown
  params: ParamDef[]
  base: ModuleBase
}

function fail(message: string): never {
  throw new Error(message)
}

function validateNamespace(ns: Record<string, unknown>): ModuleShape {
  if (typeof ns.default !== 'function') fail('default export must be a function')
  let params: ParamDef[] = []
  if (ns.params !== undefined) {
    try {
      params = validateParamDefs(ns.params)
    } catch (err) {
      fail(`params.${err instanceof Error ? err.message.replace(/^params: /, '') : String(err)}`)
    }
  }
  const base = ns.base ?? 'standard'
  if (!MODULE_BASES.includes(base as ModuleBase)) fail(`base must be one of ${MODULE_BASES.join(', ')}`)
  return { create: ns.default as ModuleShape['create'], params, base: base as ModuleBase }
}

function validateNodes(result: unknown): Partial<Record<ModuleNodeKey, Node>> {
  if (typeof result !== 'object' || result === null || Array.isArray(result)) {
    fail('the default export must return an object of nodes')
  }
  const out: Partial<Record<ModuleNodeKey, Node>> = {}
  for (const [key, value] of Object.entries(result)) {
    if (!MODULE_NODE_KEYS.includes(key as ModuleNodeKey)) {
      fail(`returned key "${key}" is not one of ${MODULE_NODE_KEYS.join(', ')}`)
    }
    if (typeof value !== 'object' || value === null || (value as { isNode?: unknown }).isNode !== true) {
      fail(`${key}: expected a TSL node`)
    }
    out[key as ModuleNodeKey] = value as Node
  }
  return out
}

/**
 * Imports a `*.tsl.js` module, validates `default` / `params` / `base`, and calls the factory with the
 * full `three/tsl` namespace and one uniform (or texture node) per param. Every failure is a
 * `ShaderModuleError` whose message is the underlying message.
 */
export async function createModuleMaterial(
  spec: Extract<MaterialSpec, { module: string }>,
  ctx: MaterialContext,
): Promise<MaterialBuild> {
  const resolved = ctx.resolveModule(spec.module)
  const url = `${resolved}?v=${ctx.moduleVersion ?? 0}`
  const slots: TextureSlot[] = []
  const owned: { white: DataTexture | null } = { white: null }
  const placeholder = (): DataTexture => (owned.white ??= whiteTexture())
  try {
    const ns = (await import(/* @vite-ignore */ url)) as Record<string, unknown>
    const { create, params: defs, base } = validateNamespace(ns)
    const first = resolveParams(defs, spec.params)
    const warnings = [...first.warnings]

    const u = createParamUniforms(defs, first.values)
    const uniforms: Uniforms = { ...u.color, ...u.num }
    const textures = new Map<string, { slot: TextureSlot; node: ReturnType<typeof tsl.texture> }>()
    for (const def of defs) {
      if (def.type !== 'texture') continue
      const slot = new TextureSlot(def.key, ctx, true)
      slots.push(slot)
      warnings.push(...(await slot.set(first.values[def.key] as string)).warnings)
      const node = tsl.texture(slot.texture ?? placeholder())
      textures.set(def.key, { slot, node })
      uniforms[def.key] = node as Node & { value: unknown }
    }

    const nodes = validateNodes(create({ tsl, uniforms }))
    const material = new BASE_CLASSES[base]()
    const slotsByMaterial = material as unknown as Record<ModuleNodeKey, Node | null>
    for (const [key, node] of Object.entries(nodes)) slotsByMaterial[key as ModuleNodeKey] = node
    if (nodes.opacityNode) material.transparent = true

    let disposed = false
    return {
      key: `module:${resolved}`,
      material,
      shells: [],
      warnings,
      params: defs,
      uniforms,
      async update(params) {
        const next = resolveParams(defs, params)
        u.write(next.values)
        const out = [...next.warnings]
        for (const [key, { slot, node }] of textures) {
          const r = await slot.set(next.values[key] as string)
          out.push(...r.warnings)
          if (r.changed && !disposed) node.value = slot.texture ?? placeholder()
        }
        return out
      },
      dispose() {
        disposed = true
        material.dispose()
        for (const s of slots) s.dispose()
        owned.white?.dispose()
      },
    }
  } catch (err) {
    for (const s of slots) s.dispose()
    owned.white?.dispose()
    throw new ShaderModuleError(spec.module, err)
  }
}
