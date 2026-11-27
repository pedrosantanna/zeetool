// Node-safe: what a surface is in the catalog. A surface turns one material slot of one mesh into a styled material;
// a look gives one surface to each kind of part (see ../parts.ts). Its runtime is in surfaces/runtime/.
import type { StyleParamDef, StylePreset } from '../params.js'
import type { SurfaceFamily, SurfaceId } from './ids.js'

export interface SurfaceDef {
  id: SurfaceId
  label: string
  /** One line for the surface picker. */
  description: string
  /** Surfaces mix freely inside a family: a physical surface needs a physical stage, a graphic one a graphic stage. */
  family: SurfaceFamily
  /**
   * Every adjustable parameter, all in the group `material` (so ids read `material.<key>`, the same ids a style
   * uses for its own material). Empty for a stub without a runtime yet.
   */
  params: readonly StyleParamDef[]
  /** Named parameter sets (`wool` → `flock`). */
  presets?: readonly StylePreset[]
}
