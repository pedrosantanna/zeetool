// Browser-only registry of style runtimes. Each `styles/runtime/<id>.ts` calls `registerStyle(id, factory)` at import;
// `styles/runtime/index.ts` imports every runtime file, so importing it (the Stage does) registers them all.
import type { StyleId } from '../ids.js'
import type { StyleFactory } from './types.js'

const factories = new Map<StyleId, StyleFactory>()

/** Registers the runtime of a catalog style (a later call for the same id replaces it, e.g. in tests). */
export function registerStyle(id: StyleId, factory: StyleFactory): void {
  factories.set(id, factory)
}

/** The registered factory, or undefined when the style has no runtime yet. */
export function getStyleFactory(id: StyleId): StyleFactory | undefined {
  return factories.get(id)
}

/** Ids with a registered runtime, in registration order. */
export function registeredStyles(): StyleId[] {
  return [...factories.keys()]
}

/** Removes a registration (test seam). */
export function unregisterStyle(id: StyleId): void {
  factories.delete(id)
}
