// Browser-only (three/webgpu): what a surface runtime is and what the stage hands it. One runtime per surface
// assignment of the applied look; `surfaces/runtime/router.ts` creates them and routes each material slot.
import type { Material, Mesh, Object3D } from 'three'
import type { LookUniforms } from '../../../shaders/lookUniforms.js'
import type { StyleParamValues } from '../../params.js'
import type { StyleBackend, StyleContent, StyleEnv, StyleFrame, StyleFrameUniforms, StyleQuality, StyleSource } from '../../runtime/types.js'
import type { SurfaceId } from '../ids.js'
import type { SurfaceDef } from '../types.js'

/** What a surface factory receives. */
export interface SurfaceContext {
  id: SurfaceId
  def: SurfaceDef
  /** Resolved values of every parameter of the surface, keyed `material.<key>`. */
  params: StyleParamValues
  /** The look in effect (background colours, key light, outline, shadow). */
  env: StyleEnv
  /** Shared look uniforms: key light direction, background hue and dark tone (linear), pixel size. */
  uniforms: LookUniforms
  /** Shared per-frame uniforms (resolution, pixel scale, time…). */
  frame: StyleFrameUniforms
  quality: StyleQuality
  backend: StyleBackend
  /** Swap the materials of this surface's meshes again (call when `materialFor` would now return different ones). */
  invalidateMaterials(): void
  /** Adds a line to the material report. */
  warn(message: string): void
}

/**
 * A surface applied to the slots a look routes to it. A surface brings no lights and no post of its own: the stage
 * lights it. Parameters are uniforms; `update` must not rebuild what uniforms can do.
 */
export interface SurfaceRuntime {
  /** Material for one slot; null keeps the stage's own material for it. */
  materialFor(source: StyleSource): Material | null
  /** Called on every parameter or look change. */
  update(params: StyleParamValues, env: StyleEnv): void
  setTime(t: number): void
  setQuality(q: StyleQuality): void
  /** The content changed: `meshes` are the ones with a slot routed to this surface (build shells under them). */
  attach?(content: StyleContent, meshes: Mesh[]): void
  /** Before each draw. */
  frame?(frame: StyleFrame): void
  /** Extra objects added to the scene while the surface is in use. */
  extras?: Object3D[]
  /** Releases every GPU resource and removes anything added under the content. */
  dispose(): void
}

export type SurfaceFactory = (ctx: SurfaceContext) => SurfaceRuntime
