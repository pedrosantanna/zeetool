// Browser-only: routes each material slot of the content to the surface the look gives its part, and owns the
// surface runtimes. `stage/styleBinding.ts` asks it first; `undefined` means "no assignment: the stage's own material".
import type { Material, Mesh, Object3D } from 'three'
import type { ParamValue } from '../../../schema/material.js'
import type { LookUniforms } from '../../../shaders/lookUniforms.js'
import { PART_TAGS, partTag, surfaceEntriesFor, type PartRef } from '../../parts.js'
import type { StyleBackend, StyleContent, StyleEnv, StyleFrame, StyleFrameUniforms, StyleQuality, StyleSource } from '../../runtime/types.js'
import { getSurfaceDef, resolveSurfaceParams } from '../catalog.js'
import type { SurfaceFamily, SurfaceId } from '../ids.js'
import { getSurfaceFactory } from './registry.js'
import type { SurfaceRuntime } from './types.js'

/** One entry of `look.surfaces`. */
export interface SurfaceEntry {
  /** The surface for the part; absent keeps the surface a more general entry (or the stage) names. */
  surface?: SurfaceId
  /** Surface parameters keyed `material.<key>`; only values that differ from the surface defaults. */
  params?: Readonly<Record<string, ParamValue>>
}

export type SurfaceRecord = Readonly<Record<string, SurfaceEntry>>

/** What the router needs to know about the stage (the applied style). */
export interface SurfaceStage {
  /** Style id, for report lines. */
  id: string
  /** The stage's family; `own` stages keep every slot (their post depends on their own material). */
  family: SurfaceFamily | 'own'
  /** The stage's default surface when it is also registered on its own (parameter overrides per part need it). */
  surface?: SurfaceId
}

export interface SurfaceRouterHost {
  uniforms: LookUniforms
  frame: StyleFrameUniforms
  backend: StyleBackend
  /** Swap every mesh's material again. */
  invalidateMaterials(): void
}

interface Instance {
  surface: SurfaceId
  /** The `look.surfaces` keys this instance merges, most general first. */
  keys: string[]
  runtime: SurfaceRuntime
  meshes: Set<Mesh>
  time: number
}

/** The entries for a part merged most general first: the last `surface` wins, `params` merge per key. */
export function mergeSurfaceEntries(entries: readonly SurfaceEntry[]): SurfaceEntry {
  const out: { surface?: SurfaceId; params?: Record<string, ParamValue> } = {}
  for (const e of entries) {
    // A different surface drops the parameters of the more general entry: they belong to another surface.
    if (e.surface !== undefined && e.surface !== out.surface) {
      out.surface = e.surface
      delete out.params
    }
    if (e.params) out.params = { ...out.params, ...e.params }
  }
  return out
}

/** The `look.surfaces` keys that apply to a part, most general first (the same order as `surfaceEntriesFor`). */
export function surfaceKeysFor(surfaces: SurfaceRecord, part: PartRef): string[] {
  const keys: string[] = []
  if (Object.hasOwn(surfaces, 'default')) keys.push('default')
  if (part.tag && Object.hasOwn(surfaces, part.tag)) keys.push(part.tag)
  if (part.key && part.key !== part.tag && partTag(part.key) && Object.hasOwn(surfaces, part.key)) keys.push(part.key)
  return keys
}

/** Structure of a record: its keys and surface ids, without parameters. A change means slots may move. */
function structureOf(surfaces: SurfaceRecord | null, stage: SurfaceStage | null): string {
  if (!surfaces || !stage) return ''
  const keys = Object.keys(surfaces).sort()
  return `${stage.id}|${stage.family}|${stage.surface ?? ''}|${keys.map((k) => `${k}=${surfaces[k]!.surface ?? ''}`).join(',')}`
}

/**
 * Applies `look.surfaces`: a surface runtime per assignment (the set of record keys a part merges, and the surface
 * they name), created on first use and disposed when the record no longer names it. Parameter edits reach the
 * running runtimes through `update`; structural edits ask the binding to assign materials again.
 */
export class SurfaceRouter {
  private surfaces: SurfaceRecord | null = null
  private stage: SurfaceStage | null = null
  private env: StyleEnv | null = null
  private quality: StyleQuality = 'normal'
  private time = 0
  private content: StyleContent | null = null
  private readonly instances = new Map<string, Instance>()
  private structure = ''
  private readonly reported = new Set<string>()
  private lines: string[] = []

  constructor(private readonly host: SurfaceRouterHost) {}

  /** Report lines: refused surfaces, missing runtimes, invalid parameters. */
  get warnings(): string[] {
    return [...this.lines]
  }

  /** Surface runtimes alive (test seam: zero after `dispose` or once no part is routed). */
  get count(): number {
    return this.instances.size
  }

  /** Extra objects of every surface runtime in use. */
  get extras(): Object3D[] {
    const out: Object3D[] = []
    for (const i of this.instances.values()) if (i.runtime.extras) out.push(...i.runtime.extras)
    return out
  }

  /**
   * Sets the look's surfaces for a stage. Returns true when the binding must assign materials again (the set of
   * assignments changed); parameter-only changes update the running runtimes in place.
   */
  configure(surfaces: SurfaceRecord | null | undefined, stage: SurfaceStage, env: StyleEnv): boolean {
    const record = surfaces && Object.keys(surfaces).length > 0 ? surfaces : null
    const structure = structureOf(record, stage)
    const changed = structure !== this.structure
    this.surfaces = record
    this.stage = stage
    this.env = env
    this.structure = structure
    this.lines = []
    this.reported.clear()
    if (record && stage.family === 'own') this.report('own', `Style "${stage.id}" shades with its own material: look.surfaces is ignored`)
    // Runtimes whose keys still name their surface take the new parameters in place.
    for (const i of this.instances.values()) {
      const merged = mergeSurfaceEntries(i.keys.map((k) => record?.[k]).filter((e): e is SurfaceEntry => e !== undefined))
      const def = getSurfaceDef(i.surface)
      if (!def || (merged.surface ?? stage.surface) !== i.surface) continue
      const resolved = resolveSurfaceParams(def, merged.params)
      for (const w of resolved.warnings) this.report(`${i.surface}|${w}`, w)
      i.runtime.update(resolved.values, env)
    }
    // A structural change routes every slot again; runtimes nobody asks for after that are dropped in `collect`.
    if (changed) for (const i of this.instances.values()) i.meshes.clear()
    return changed
  }

  /** Material of a slot: a surface's material, or undefined when the look routes the slot to no surface. */
  materialFor(source: StyleSource): Material | null | undefined {
    const { surfaces, stage, env } = this
    if (!surfaces || !stage || !env || stage.family === 'own') return undefined
    const part: PartRef = { key: source.part, tag: source.tag }
    const keys = surfaceKeysFor(surfaces, part)
    if (keys.length === 0) return undefined
    const merged = mergeSurfaceEntries(surfaceEntriesFor(surfaces, part))
    const hasParams = merged.params !== undefined && Object.keys(merged.params).length > 0
    let id = merged.surface
    if (id === undefined) {
      if (!hasParams) return undefined
      if (stage.surface === undefined) {
        this.report(`noown|${keys.join('+')}`, `look.surfaces.${keys[keys.length - 1]}: style "${stage.id}" has no surface of its own to take these parameters; name a surface`)
        return undefined
      }
      id = stage.surface
    }
    const def = getSurfaceDef(id)
    if (!def) return undefined
    if (def.family !== stage.family) {
      this.report(`family|${id}`, `Surface "${id}" is ${def.family} and style "${stage.id}" is ${stage.family}: the part keeps the style's own material`)
      return undefined
    }
    const signature = `${id}@${keys.join('+')}`
    let instance = this.instances.get(signature)
    if (!instance) {
      const factory = getSurfaceFactory(id)
      if (!factory) {
        this.report(`runtime|${id}`, `Surface "${id}" has no runtime yet; the part keeps the style's own material`)
        return undefined
      }
      const resolved = resolveSurfaceParams(def, merged.params)
      for (const w of resolved.warnings) this.report(`${id}|${w}`, w)
      let runtime: SurfaceRuntime
      try {
        runtime = factory({
          id,
          def,
          params: resolved.values,
          env,
          uniforms: this.host.uniforms,
          frame: this.host.frame,
          quality: this.quality,
          backend: this.host.backend,
          invalidateMaterials: () => this.host.invalidateMaterials(),
          warn: (message) => this.report(`${id}|${message}`, message),
        })
      } catch (err) {
        this.report(`failed|${id}`, `Surface "${id}" failed: ${err instanceof Error ? err.message : String(err)}; the part keeps the style's own material`)
        return undefined
      }
      runtime.setTime(this.time)
      instance = { surface: id, keys, runtime, meshes: new Set(), time: this.time }
      this.instances.set(signature, instance)
    }
    instance.meshes.add(source.mesh)
    return instance.runtime.materialFor(source)
  }

  /**
   * After the binding assigned materials: drops the runtimes no slot was routed to and hands every other one its
   * meshes (`attach`). Call it after each assignment pass and when the content changes.
   */
  collect(content: StyleContent | null = this.content): void {
    this.content = content
    const inContent = (mesh: Mesh): boolean => {
      if (!content) return false
      for (let n: Object3D | null = mesh; n; n = n.parent) if (content.roots.includes(n)) return true
      return false
    }
    for (const [signature, i] of this.instances) {
      for (const m of i.meshes) if (!inContent(m)) i.meshes.delete(m)
      if (i.meshes.size === 0) {
        i.runtime.dispose()
        this.instances.delete(signature)
      } else if (content) i.runtime.attach?.(content, [...i.meshes])
    }
  }

  frame(f: StyleFrame): void {
    for (const i of this.instances.values()) i.runtime.frame?.(f)
  }

  setTime(t: number): void {
    this.time = t
    for (const i of this.instances.values()) i.runtime.setTime(t)
  }

  setQuality(q: StyleQuality): void {
    this.quality = q
    for (const i of this.instances.values()) i.runtime.setQuality(q)
  }

  dispose(): void {
    for (const i of this.instances.values()) i.runtime.dispose()
    this.instances.clear()
    this.surfaces = null
    this.stage = null
    this.structure = ''
    this.lines = []
    this.reported.clear()
  }

  private report(key: string, line: string): void {
    if (this.reported.has(key)) return
    this.reported.add(key)
    this.lines.push(line)
  }
}

/** Keys a `look.surfaces` record may use besides named parts (for docs and the UI). */
export const SURFACE_RECORD_KEYS = ['default', ...PART_TAGS] as const
