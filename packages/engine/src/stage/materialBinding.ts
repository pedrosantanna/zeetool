import { type Material, Mesh, type Object3D, SkinnedMesh, type Texture } from 'three'
import { isGraphMaterial, type MaterialSpec } from '../schema/material.js'
import {
  createMaterial,
  createMaterialContext,
  GraphError,
  type MaterialBuild,
  type MaterialContext,
  type MaterialReport,
  materialKey,
  ShaderModuleError,
} from '../shaders/createMaterial.js'
import type { ParamDef } from '../shaders/params.js'

/** Name of the child meshes that carry extra hull passes (toon outline). */
export const SHELL_NAME = '__zee_shell'
export const EXTRA_MATERIALS_WARNING = 'only the first material is applied in this version'

const DEFAULT_SPEC: MaterialSpec = { id: 'default', preset: 'pbr', params: {} }

export interface MaterialBinderOptions {
  /** Absolute URL `builtin:` refs resolve against, ending with `/`. */
  builtinBaseUrl: string
  loadTexture?: (url: string) => Promise<Texture>
  /** Test seam; defaults to `createMaterial`. */
  create?: typeof createMaterial
}

interface Current {
  /** key plus the module version, so an edited module is rebuilt under the same key. */
  id: string
  build: MaterialBuild
  /** Set when `build` is the grey fallback shown because `id` failed. */
  error: string | null
  /** Graph node the error belongs to. */
  errorNodeId?: string
}

interface Pending {
  promise: Promise<MaterialBuild>
  /** Callers currently awaiting `promise`. */
  refs: number
  adopted: boolean
  /** Token of the call that started the build (its params are already applied). */
  startedBy: number
}

/**
 * Binds one `MaterialBuild` to every mesh of an object. Owns the swap rules the Stage exposes as
 * `applyMaterials`: same id → `update` in place; new id → build, swap, dispose the old; `[]` → original
 * materials; a later call supersedes an unfinished earlier one; concurrent calls for the same id share
 * one build.
 */
export class MaterialBinder {
  private root: Object3D | null = null
  private baseUrl = ''
  private readonly originals = new Map<Mesh, Material | Material[]>()
  private current: Current | null = null
  private assignedTo: Object3D | null = null
  private readonly pending = new Map<string, Pending>()
  private token = 0
  /** Last `moduleVersion` passed; reused when a call omits it (e.g. `setObject` after a mesh edit). */
  private moduleVersion = 0
  private disposed = false
  private readonly create: typeof createMaterial

  constructor(private readonly opts: MaterialBinderOptions) {
    this.create = opts.create ?? createMaterial
  }

  /** Starts managing `root`, remembering each mesh's own material. Detaches the previous root first. */
  attach(root: Object3D, baseUrl: string): void {
    this.detach()
    this.root = root
    this.baseUrl = baseUrl
    for (const mesh of meshesOf(root)) this.originals.set(mesh, mesh.material)
  }

  /**
   * Restores the original materials on the managed root and forgets it, keeping the current build so
   * the next object can reuse it. Call before disposing the root.
   */
  detach(): void {
    this.restoreOriginals()
    this.originals.clear()
    this.root = null
  }

  currentModuleParams(): ParamDef[] | null {
    const c = this.current
    if (!c || c.error !== null || !c.build.key.startsWith('module:')) return null
    return c.build.params
  }

  async apply(materials: MaterialSpec[], opts: { moduleVersion?: number } = {}): Promise<MaterialReport> {
    const token = ++this.token
    if (this.disposed) return { warnings: [], error: null }
    if (opts.moduleVersion !== undefined) this.moduleVersion = opts.moduleVersion
    const version = this.moduleVersion
    if (materials.length === 0) {
      this.restoreOriginals()
      this.disposeCurrent()
      return { warnings: [], error: null }
    }
    const warnings = materials.length > 1 ? [EXTRA_MATERIALS_WARNING] : []
    const spec = materials[0]!
    const ctx = this.context(version)
    const key = materialKey(spec, ctx)
    const id = 'module' in spec ? `${key}?v=${version}` : key

    const cur = this.current
    if (cur && cur.id === id) {
      if (this.assignedTo !== this.root) this.assign(cur.build)
      if (cur.error !== null) return failed(warnings, cur.error, cur.errorNodeId)
      const updateWarnings = await updateBuild(cur.build, spec)
      return { warnings: [...warnings, ...updateWarnings], error: null }
    }

    let entry = this.pending.get(id)
    if (!entry) {
      entry = { promise: this.create(spec, ctx), refs: 0, adopted: false, startedBy: token }
      this.pending.set(id, entry)
    }
    entry.refs++
    let build: MaterialBuild | null = null
    let failure: unknown = null
    try {
      build = await entry.promise
    } catch (err) {
      failure = err
    }
    entry.refs--
    if (entry.refs === 0 && this.pending.get(id) === entry) this.pending.delete(id)
    const latest = token === this.token && !this.disposed

    if (build) {
      if (!latest) {
        // Another waiter on the same promise may still adopt it; the last one out disposes it.
        if (entry.refs === 0 && !entry.adopted) build.dispose()
        return { warnings: [...warnings, ...build.warnings], error: null }
      }
      if (entry.adopted) {
        // An earlier waiter already adopted this build; only the params of this call remain to apply.
        const updateWarnings = await updateBuild(build, spec)
        return { warnings: [...warnings, ...updateWarnings], error: null }
      }
      entry.adopted = true
      this.swap({ id, build, error: null })
      if (entry.startedBy === token) return { warnings: [...warnings, ...build.warnings], error: null }
      // The build was started by an earlier (superseded) call with its params; apply this call's.
      const updateWarnings = await updateBuild(build, spec)
      return { warnings: [...warnings, ...updateWarnings], error: null }
    }

    const error =
      failure instanceof ShaderModuleError
        ? `Shader module failed: ${failure.message}`
        : failure instanceof GraphError
          ? `Graph failed: ${failure.message}`
          : `Material failed: ${failure instanceof Error ? failure.message : String(failure)}`
    const errorNodeId = failure instanceof GraphError && failure.nodeId !== null ? failure.nodeId : undefined
    if (!latest) return failed(warnings, error, errorNodeId)
    const fallback = await this.create(DEFAULT_SPEC, ctx)
    if (token !== this.token || this.disposed) {
      fallback.dispose()
      return failed(warnings, error, errorNodeId)
    }
    this.swap({ id, build: fallback, error, ...(errorNodeId === undefined ? {} : { errorNodeId }) })
    return failed(warnings, error, errorNodeId)
  }

  dispose(): void {
    this.disposed = true
    this.token++
    this.detach()
    this.disposeCurrent()
  }

  private context(moduleVersion: number): MaterialContext {
    return createMaterialContext({
      objectBaseUrl: this.baseUrl,
      builtinBaseUrl: this.opts.builtinBaseUrl,
      moduleVersion,
      ...(this.opts.loadTexture ? { loadTexture: this.opts.loadTexture } : {}),
    })
  }

  private swap(next: Current): void {
    const old = this.current
    this.current = next
    this.assign(next.build)
    if (old && old.build !== next.build) old.build.dispose()
  }

  private assign(build: MaterialBuild): void {
    const root = this.root
    if (!root) return
    for (const mesh of this.originals.keys()) {
      removeShells(mesh)
      mesh.material = build.material
      for (const shellMaterial of build.shells) {
        let shell: Mesh
        if (mesh instanceof SkinnedMesh) {
          // The hull follows the animation: same skeleton and bind pose as the source.
          const skinned = new SkinnedMesh(mesh.geometry, shellMaterial)
          skinned.bindMode = mesh.bindMode
          skinned.bind(mesh.skeleton, mesh.bindMatrix)
          shell = skinned
        } else {
          shell = new Mesh(mesh.geometry, shellMaterial)
        }
        shell.name = SHELL_NAME
        shell.castShadow = false
        shell.receiveShadow = false
        shell.raycast = () => {}
        mesh.add(shell)
      }
    }
    this.assignedTo = root
  }

  private restoreOriginals(): void {
    for (const [mesh, material] of this.originals) {
      removeShells(mesh)
      mesh.material = material
    }
    this.assignedTo = null
  }

  private disposeCurrent(): void {
    this.current?.build.dispose()
    this.current = null
  }
}

function failed(warnings: string[], error: string, errorNodeId: string | undefined): MaterialReport {
  return errorNodeId === undefined ? { warnings, error } : { warnings, error, errorNodeId }
}

/** Graph specs carry their values in the graph; the others in `params`. */
function updateBuild(build: MaterialBuild, spec: MaterialSpec): Promise<string[]> {
  if (isGraphMaterial(spec)) return build.updateGraph ? build.updateGraph(spec.graph) : Promise.resolve([])
  return build.update(spec.params)
}

function meshesOf(root: Object3D): Mesh[] {
  const out: Mesh[] = []
  root.traverse((node) => {
    if (node instanceof Mesh && node.name !== SHELL_NAME) out.push(node)
  })
  return out
}

function removeShells(mesh: Mesh): void {
  for (const child of [...mesh.children]) {
    if (child instanceof Mesh && child.name === SHELL_NAME) mesh.remove(child)
  }
}
