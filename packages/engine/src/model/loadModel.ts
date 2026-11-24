// Evaluates a code-modeled object (`*.model.js`) and builds its three.js group. Node-safe (`three` core):
// the CLI validates models with it, the Stage's loadMesh builds them in the browser, tests build them in Node.
//
// A model module is a plain ES module with no imports:
//   export default function build(kit, params) { ...; return group }
// `kit` is `createKit()` (kit.ts); `params` are the object file's `mesh.params` (frozen, `{}` when absent).
import { Mesh, Object3D } from 'three'
import type { ParamValue } from '../schema/material.js'
import { createKit } from './kit.js'
import { hasModuleImports } from './moduleSource.js'

/** A model module failed to import, has imports, declared an invalid export, or its build failed. */
export class ModelModuleError extends Error {
  override readonly name = 'ModelModuleError'
  /** The module path as written in the object file. */
  readonly module: string

  constructor(module: string, cause: unknown) {
    super(`${module}: ${cause instanceof Error ? cause.message : String(cause)}`, { cause })
    this.module = module
  }
}

export const MODEL_IMPORT_MESSAGE = 'model modules must not import other modules; use the kit (kit.THREE for three.js)'
export const MODEL_EMPTY_WARNING = 'model has no meshes'

export type ModelParams = Record<string, ParamValue>

/** Data URL that imports `source` as an ES module, in Node and in browsers. */
export function moduleDataUrl(source: string): string {
  return `data:text/javascript;charset=utf-8,${encodeURIComponent(source)}`
}

/**
 * Calls the module's default export with a fresh kit and `params`. The result must be an Object3D (a Group);
 * the returned root is named `model`, and `userData.zeeWarnings` gets `MODEL_EMPTY_WARNING` when it has no mesh.
 */
export function buildModel(namespace: Record<string, unknown>, params: ModelParams = {}, module = 'model'): Object3D {
  const build = namespace.default
  if (typeof build !== 'function') throw new ModelModuleError(module, 'default export must be a function build(kit, params)')
  let root: unknown
  try {
    root = build(createKit(), Object.freeze({ ...params }))
  } catch (err) {
    throw new ModelModuleError(module, err)
  }
  if (!(root instanceof Object3D) && (root as { isObject3D?: unknown } | null)?.isObject3D !== true) {
    throw new ModelModuleError(module, 'build(kit, params) must return a THREE.Group')
  }
  const obj = root as Object3D
  if (!obj.name) obj.name = 'model'
  let meshes = 0
  obj.traverse((o) => {
    if ((o as Mesh).isMesh) meshes++
  })
  if (meshes === 0) obj.userData.zeeWarnings = [MODEL_EMPTY_WARNING]
  return obj
}

/** Rejects sources with imports, imports the rest through a data URL and returns the module namespace. */
export async function importModelSource(source: string, module = 'model'): Promise<Record<string, unknown>> {
  if (hasModuleImports(source)) throw new ModelModuleError(module, MODEL_IMPORT_MESSAGE)
  try {
    return (await import(/* @vite-ignore */ moduleDataUrl(source))) as Record<string, unknown>
  } catch (err) {
    throw new ModelModuleError(module, err)
  }
}

/** `importModelSource` then `buildModel`. Every failure is a `ModelModuleError`. */
export async function loadModelFromSource(source: string, opts: { module?: string; params?: ModelParams } = {}): Promise<Object3D> {
  const module = opts.module ?? 'model'
  return buildModel(await importModelSource(source, module), opts.params ?? {}, module)
}
