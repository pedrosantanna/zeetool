// Imports every surface runtime so each registers itself (`registerSurface`). Each surface task edits only its own
// runtime file; this list already names every catalog id.
import './clay.js'
import './plastic.js'
import './wool.js'
import './knit.js'
import './cloth.js'
import './mosaic.js'
import './straw.js'
import './glass.js'
import './neon.js'
import './flat.js'
import './airbrush.js'

export { registerSurface, unregisterSurface, getSurfaceFactory, registeredSurfaces } from './registry.js'
export type * from './types.js'
