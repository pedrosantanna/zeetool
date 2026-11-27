// Node-safe: the surface ids, shared by the look schema and the surface catalog (no other imports, so no cycles).

/** Every surface of the catalog, in the order the UI lists them (physical first, then graphic). */
export const SURFACE_IDS = ['clay', 'plastic', 'wool', 'knit', 'cloth', 'mosaic', 'straw', 'glass', 'neon', 'flat', 'airbrush'] as const
export type SurfaceId = (typeof SURFACE_IDS)[number]

export const isSurfaceId = (v: unknown): v is SurfaceId => typeof v === 'string' && (SURFACE_IDS as readonly string[]).includes(v)

/**
 * Families: surfaces mix freely inside one. `physical` surfaces are lit by the stage's light rig; `graphic` surfaces
 * are unlit or key-lit flat tones.
 */
export const SURFACE_FAMILIES = ['physical', 'graphic'] as const
export type SurfaceFamily = (typeof SURFACE_FAMILIES)[number]
