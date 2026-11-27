import { Box3, type Material, Mesh, type Object3D, type Scene, type Texture } from 'three'
import type { PostPipeline } from '../post/pipeline.js'
import type { Look } from '../schema/look.js'
import type { LookUniforms } from '../shaders/lookUniforms.js'
import { resolveLookStyle } from '../styles/catalog.js'
import { normalizeStyleId, type StyleId } from '../styles/ids.js'
import '../styles/runtime/index.js'
import { getStyleFactory } from '../styles/runtime/registry.js'
import { styleSource } from '../styles/runtime/shared/material.js'
import '../styles/surfaces/runtime/index.js'
import { SurfaceRouter, type SurfaceRecord } from '../styles/surfaces/runtime/router.js'
import type {
  StyleBackend,
  StyleContent,
  StyleContext,
  StyleEnv,
  StyleFrame,
  StyleQuality,
  StyleRuntime,
} from '../styles/runtime/types.js'
import type { StyleDef } from '../styles/params.js'
import type { MaterialBinder, OwnRestyle } from './materialBinding.js'
import { isZeeHelper } from './zeeHelper.js'

export interface StyleBindingHost {
  scene: Scene
  post: PostPipeline
  lookUniforms: LookUniforms
  backend: StyleBackend
  /** Every material binder whose meshes the style restyles (the object's, every scene instance's). */
  binders(): MaterialBinder[]
}

/** What the binding added to the stage (test seam for "switching leaves nothing behind"). */
export interface StyleBindingState {
  /** Style requested by the look (aliases resolved); null without a look. */
  requested: StyleId | null
  /** Style whose runtime runs (`source` when `requested` has none). */
  active: StyleId | null
  lights: number
  ground: boolean
  extras: number
  background: boolean
  post: boolean
  /** Surface runtimes alive (`look.surfaces`). */
  surfaces: number
}

const emptyContent = (): StyleContent => ({ roots: [], groundY: 0, bounds: new Box3(), mode: 'object' })

/** What the surface router needs to know about the applied style. */
const stageOf = (def: StyleDef, active: StyleId | null) => ({
  id: active ?? def.id,
  // A style running as `source` (no runtime of its own) keeps every slot.
  family: active === def.id ? (def.family ?? ('own' as const)) : ('own' as const),
  ...(active === def.id && def.surface ? { surface: def.surface } : {}),
})

/**
 * Applies a style runtime to the stage: per-mesh material swap of the meshes' own materials (through every binder's
 * restyler; the binders restore the authored materials), the light rig, the ground, the background node, the post
 * stage and the extras. A different style disposes the previous runtime after the new one is in place; the same
 * style only gets `update` (parameters are uniforms). `null` removes everything.
 */
export class StyleBinding {
  private runtime: StyleRuntime | null = null
  private requested: StyleId | null = null
  private activeId: StyleId | null = null
  private restyler: OwnRestyle | null = null
  private content: StyleContent = emptyContent()
  private quality: StyleQuality = 'normal'
  private time = 0
  private added: Object3D[] = []
  private extras: Object3D[] = []
  private runtimeWarnings: string[] = []
  private paramWarnings: string[] = []
  private disposed = false
  /** The scene's own environment texture (scene file / HDRI); the style may override what `scene.environment` shows. */
  private sceneEnvironment: Texture | null = null

  private readonly router: SurfaceRouter

  constructor(private readonly host: StyleBindingHost) {
    this.router = new SurfaceRouter({
      uniforms: host.lookUniforms,
      frame: host.post.styleFrame,
      backend: host.backend,
      invalidateMaterials: () => this.syncMaterials(),
    })
  }

  /** The runtime in use (test seam). */
  get current(): StyleRuntime | null {
    return this.runtime
  }

  /** Material report lines: missing runtime (fallback to source), invalid parameters, runtime warnings. */
  get warnings(): string[] {
    return [...this.runtimeWarnings, ...this.paramWarnings, ...this.router.warnings]
  }

  /** The restyler every binder should use (null without a look). */
  get ownRestyle(): OwnRestyle | null {
    return this.restyler
  }

  /** The runtime's lights replace the stage's default lights and the scene's lighting rig. */
  get replacesSceneLights(): boolean {
    const rt = this.runtime
    return rt !== null && rt.lights.length > 0 && rt.keepSceneLights !== true
  }

  /** Some light of the runtime casts a shadow-map shadow (the renderer's shadow map must be on). */
  get castsShadow(): boolean {
    let casts = false
    for (const l of this.runtime?.lights ?? []) l.traverse((n) => (casts ||= n.visible && (n as { castShadow?: boolean }).castShadow === true && 'shadow' in n))
    return casts
  }

  /**
   * Sets the scene's own environment (null: none). `scene.environment` shows it unless the active style overrides it
   * (`StyleRuntime.environment`); the Stage routes every environment change through here.
   */
  setSceneEnvironment(texture: Texture | null): void {
    this.sceneEnvironment = texture
    this.syncEnvironment()
  }

  /** `scene.environment` = the style's environment when it has an opinion, else the scene's. */
  private syncEnvironment(): void {
    const own = this.runtime?.environment?.()
    const next = own === undefined ? this.sceneEnvironment : own
    if (this.host.scene.environment !== next) this.host.scene.environment = next
  }

  /** The runtime draws its own background (the Stage then treats the background as explicit). */
  get hasBackground(): boolean {
    return this.runtime?.backgroundNode != null
  }

  get state(): StyleBindingState {
    const rt = this.runtime
    return {
      requested: this.requested,
      active: this.activeId,
      lights: rt?.lights.length ?? 0,
      ground: rt?.ground !== undefined && rt.ground.parent !== null,
      extras: this.extras.length,
      background: this.host.scene.backgroundNode != null,
      post: this.host.post.hasStylePost,
      surfaces: this.router.count,
    }
  }

  /**
   * Applies the look's style (null removes it). Returns the report lines. `env` carries the look in effect with the
   * automatic background resolved by the Stage.
   */
  apply(look: Look | null, env: StyleEnv | null): string[] {
    if (this.disposed) return []
    if (!look || !env) {
      this.unmountCurrent()
      this.requested = null
      this.activeId = null
      this.runtimeWarnings = []
      this.paramWarnings = []
      return []
    }
    const surfaces = (look as { surfaces?: SurfaceRecord }).surfaces
    const resolved = resolveLookStyle(look)
    this.paramWarnings = resolved.warnings
    const requested = normalizeStyleId(look.style) ?? 'source'
    if (this.runtime && requested === this.requested) {
      this.runtime.update(resolved.values, look, env)
      if (this.router.configure(surfaces, stageOf(resolved.def, this.activeId), env)) this.syncMaterials()
      this.syncEnvironment()
      return this.warnings
    }
    this.requested = requested
    this.runtimeWarnings = []
    let id = requested
    let factory = getStyleFactory(requested)
    if (!factory) {
      this.runtimeWarnings.push(`Style "${requested}" has no runtime yet; showing "source"`)
      id = 'source'
      factory = getStyleFactory('source')
    }
    const previous = this.runtime
    const previousAdded = this.added
    this.added = []
    let next: StyleRuntime | null = null
    let building = true
    if (factory) {
      const ctx: StyleContext = {
        id,
        def: resolved.def,
        params: resolved.values,
        look,
        env,
        uniforms: this.host.lookUniforms,
        frame: this.host.post.styleFrame,
        quality: this.quality,
        backend: this.host.backend,
        invalidatePost: () => {
          if (this.runtime === next) this.syncPost()
        },
        invalidateMaterials: () => {
          if (this.runtime === next) this.syncMaterials()
        },
        warn: (message) => {
          if (building || this.runtime === next) this.runtimeWarnings.push(message)
        },
      }
      try {
        next = factory(ctx)
      } catch (err) {
        this.runtimeWarnings.push(`Style "${id}" failed: ${err instanceof Error ? err.message : String(err)}; showing the authored materials`)
        next = null
      }
    }
    building = false
    this.runtime = next
    this.activeId = next ? id : null
    if (next) {
      next.setTime(this.time)
      this.mountStatic(next)
      next.attach?.(this.content)
    }
    this.router.configure(next ? surfaces : null, stageOf(resolved.def, next ? id : null), env)
    this.syncMaterials()
    this.syncPost()
    this.syncEnvironment()
    // Until the next frame decides about transparency, show the new style's background (or none).
    this.host.scene.backgroundNode = next?.backgroundNode ?? null
    // The new style is in place; release the previous one.
    if (previous) {
      for (const o of previousAdded) o.removeFromParent()
      previous.dispose()
    }
    return this.warnings
  }

  /** The content changed (load, reload, scene edit). Content meshes cast and receive shadow-map shadows. */
  setContent(content: StyleContent): void {
    this.content = content
    for (const root of content.roots) {
      root.traverse((n) => {
        if (n instanceof Mesh && !isZeeHelper(n) && n.userData.noShadow !== true) {
          n.castShadow = true
          n.receiveShadow = true
        }
      })
    }
    if (!this.runtime) return
    this.runtime.attach?.(content)
    this.router.collect(content)
    this.syncExtras()
    this.syncEnvironment()
  }

  /** Before each draw: the background (none for transparent frames) and the runtime's per-frame work. */
  frame(f: StyleFrame): void {
    const rt = this.runtime
    const f0 = this.host.post.styleFrame
    f0.transparent.value = f.transparent ? 1 : 0
    f0.time.value = f.time
    const bg = rt?.backgroundNode ?? null
    const want = f.transparent ? null : bg
    if (this.host.scene.backgroundNode !== want) this.host.scene.backgroundNode = want
    rt?.frame?.(f)
    this.router.frame(f)
  }

  setTime(t: number): void {
    this.time = t
    this.host.post.styleFrame.time.value = t
    this.runtime?.setTime(t)
    this.router.setTime(t)
  }

  setQuality(q: StyleQuality): void {
    if (q === this.quality) return
    this.quality = q
    this.runtime?.setQuality(q)
    this.router.setQuality(q)
  }

  get currentQuality(): StyleQuality {
    return this.quality
  }

  dispose(): void {
    this.unmountCurrent()
    this.disposed = true
  }

  private unmountCurrent(): void {
    const rt = this.runtime
    this.runtime = null
    this.activeId = null
    this.restyler = null
    for (const b of this.host.binders()) b.setOwnRestyle(null)
    for (const o of this.added) o.removeFromParent()
    for (const o of this.extras) o.removeFromParent()
    this.added = []
    this.extras = []
    if (this.host.scene.backgroundNode) this.host.scene.backgroundNode = null
    this.host.post.setStylePost(null)
    this.syncEnvironment()
    this.router.dispose()
    rt?.dispose()
  }

  private mountStatic(rt: StyleRuntime): void {
    const scene = this.host.scene
    for (const l of rt.lights) {
      if (!l.parent) scene.add(l)
      this.added.push(l)
    }
    if (rt.ground) {
      if (!rt.ground.parent) scene.add(rt.ground)
      this.added.push(rt.ground)
    }
  }

  /** Puts the runtime's and the surfaces' current `extras` in the scene and removes the ones they dropped. */
  private syncExtras(): void {
    const next = [...(this.runtime?.extras ?? []), ...this.router.extras]
    for (const o of this.extras) if (!next.includes(o)) o.removeFromParent()
    for (const o of next) if (!o.parent) this.host.scene.add(o)
    this.extras = [...next]
  }

  private syncMaterials(): void {
    const rt = this.runtime
    this.restyler = rt
      ? {
          materialFor: (mesh: Mesh, material: Material, slot: number) => {
            if (this.runtime !== rt) return null
            const source = styleSource(mesh, material, slot)
            // The look's surface for the slot's part first; a slot routed to no surface gets the style's own material.
            const routed = this.router.materialFor(source)
            return routed !== undefined ? routed : rt.materialFor(source)
          },
        }
      : null
    for (const b of this.host.binders()) b.setOwnRestyle(this.restyler)
    // Every slot has been routed: drop the surface runtimes nothing uses and hand the others their meshes.
    this.router.collect(this.content)
    this.syncExtras()
  }

  private syncPost(): void {
    const rt = this.runtime
    this.host.post.setStylePost(rt?.post ? (input) => rt.post!(input) : null)
  }
}
