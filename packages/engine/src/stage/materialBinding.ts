import { Color, type Material, Mesh, type Object3D, SkinnedMesh, type Texture } from 'three'
import type { NodeMaterial } from 'three/webgpu'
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
import type { LookUniforms } from '../shaders/lookUniforms.js'
import { PRESET_PARAMS, type ParamDef, resolveParams } from '../shaders/params.js'
import { buildIllustration } from '../shaders/presets/illustration.js'
import { buildPlush } from '../shaders/presets/plush.js'

/** Look styles that restyle a mesh's own materials (`materials: []`) from their base color. */
export type OwnStyle = 'illustration' | 'plush'

/**
 * Restyles the meshes' own materials (`materials: []`): the material for one slot of a mesh, or null to keep the
 * authored one. The Stage passes the active style runtime's (`stage/styleBinding.ts`); the restyler owns what it
 * returns (the binder never disposes those materials). A new restyler object reassigns every mesh.
 */
export interface OwnRestyle {
  materialFor(mesh: Mesh, material: Material, slot: number): Material | null
}

import { isZeeHelper, SHELL_NAME } from './zeeHelper.js'
export { isZeeHelper, SHELL_NAME, STYLE_EXTRA_NAME } from './zeeHelper.js'
/** Name of the child meshes that carry extra hull passes (toon outline): see `zeeHelper.ts`. */
export const EXTRA_MATERIALS_WARNING = 'only the first material is applied in this version'

const DEFAULT_SPEC: MaterialSpec = { id: 'default', preset: 'pbr', params: {} }

export interface MaterialBinderOptions {
  /** Absolute URL `builtin:` refs resolve against, ending with `/`. */
  builtinBaseUrl: string
  loadTexture?: (url: string) => Promise<Texture>
  /** Test seam; defaults to `createMaterial`. */
  create?: typeof createMaterial
  /** Shared look uniforms passed to every material build (the Stage's). */
  look?: LookUniforms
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
  /** True while `materials: []` is applied (meshes show their own materials, possibly restyled). */
  private onOwn = false
  private ownStyle: OwnStyle | null = null
  private restyle: OwnRestyle | null = null
  /** Restyled own materials by `style|color|side`, shared by meshes of the same color. */
  private readonly styled = new Map<string, NodeMaterial>()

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
    this.disposeStyled()
  }

  /**
   * Look style for the meshes' own materials: with `materials: []`, every mesh gets an illustration or
   * plush material built from its own material's base color (and side); `null` shows the originals.
   */
  setOwnStyle(style: OwnStyle | null): void {
    if (style === this.ownStyle) return
    this.ownStyle = style
    const stale = [...this.styled.values()]
    this.styled.clear()
    if (this.onOwn) this.assignOwn()
    for (const m of stale) m.dispose()
  }

  /**
   * Restyler for the meshes' own materials (takes precedence over `setOwnStyle`); `null` shows the originals (or the
   * legacy own style). Passing a new object reassigns every mesh, even when the previous one was equivalent.
   */
  setOwnRestyle(restyle: OwnRestyle | null): void {
    if (restyle === this.restyle) return
    this.restyle = restyle
    if (this.onOwn) this.assignOwn()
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
      this.onOwn = true
      this.assignOwn()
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
      ...(this.opts.look ? { look: this.opts.look } : {}),
    })
  }

  /** Own materials on every mesh: the originals, or their restyled versions when an own style is set. */
  private assignOwn(): void {
    const style = this.ownStyle
    const restyle = this.restyle
    for (const [mesh, material] of this.originals) {
      removeShells(mesh)
      if (restyle) {
        mesh.material = Array.isArray(material)
          ? material.map((m, i) => restyle.materialFor(mesh, m, i) ?? m)
          : (restyle.materialFor(mesh, material, 0) ?? material)
      } else mesh.material = style ? this.styledFor(style, Array.isArray(material) ? material[0] : material) : material
    }
    this.assignedTo = null
  }

  private styledFor(style: OwnStyle, source: Material | undefined): NodeMaterial | Material {
    if (!source) return source as unknown as Material
    const raw = (source as { color?: unknown }).color
    const hex = raw instanceof Color ? `#${raw.getHexString()}` : '#bfbfbf'
    const key = `${style}|${hex}|${source.side}`
    let m = this.styled.get(key)
    if (!m) {
      const values = resolveParams(PRESET_PARAMS[style], { color: hex }).values
      const ctx = this.context(this.moduleVersion)
      // Both builders are synchronous (no textures).
      const parts = (style === 'illustration' ? buildIllustration : buildPlush)(values, ctx) as { material: NodeMaterial }
      m = parts.material
      m.side = source.side
      m.name = source.name
      m.userData.zeePreset = style
      m.userData.zeeParams = { ...values }
      this.styled.set(key, m)
    }
    return m
  }

  private disposeStyled(): void {
    for (const m of this.styled.values()) m.dispose()
    this.styled.clear()
  }

  private swap(next: Current): void {
    this.onOwn = false
    const old = this.current
    this.current = next
    this.assign(next.build)
    if (old && old.build !== next.build) old.build.dispose()
  }

  private assign(build: MaterialBuild): void {
    const root = this.root
    if (!root) return
    this.onOwn = false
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
    if (node instanceof Mesh && !isZeeHelper(node)) out.push(node)
  })
  return out
}

function removeShells(mesh: Mesh): void {
  for (const child of [...mesh.children]) {
    if (child instanceof Mesh && child.name === SHELL_NAME) mesh.remove(child)
  }
}
