// Browser-only registry of surface runtimes. Each `surfaces/runtime/<id>.ts` calls `registerSurface(id, factory)` at
// import; `surfaces/runtime/index.ts` imports every runtime file.
import type { SurfaceId } from '../ids.js'
import type { SurfaceFactory } from './types.js'

const factories = new Map<SurfaceId, SurfaceFactory>()

/** Registers the runtime of a catalog surface (a later call for the same id replaces it, e.g. in tests). */
export function registerSurface(id: SurfaceId, factory: SurfaceFactory): void {
  factories.set(id, factory)
}

/** The registered factory, or undefined when the surface has no runtime yet. */
export function getSurfaceFactory(id: SurfaceId): SurfaceFactory | undefined {
  return factories.get(id)
}

/** Ids with a registered runtime, in registration order. */
export function registeredSurfaces(): SurfaceId[] {
  return [...factories.keys()]
}

/** Removes a registration (test seam). */
export function unregisterSurface(id: SurfaceId): void {
  factories.delete(id)
}
