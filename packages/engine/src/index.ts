// Public API of @zee-tool/engine. Each line is enabled by the task that creates the module.
export * from './schema/object.js'
export * from './schema/errors.js'
export * from './workspace/protocol.js'
export * from './schema/material.js'
export * from './schema/meshOps.js'
// export * from './shaders/params.js'    // Task 1.2
// export * from './render/presets.js'    // Task 1.5
// Browser-only Stage API lives at '@zee-tool/engine/stage' (see src/stage/index.ts); it is not re-exported here so Node consumers never load three/webgpu.
export const ENGINE_VERSION = '0.0.0'
