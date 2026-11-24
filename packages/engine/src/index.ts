// Public API of @zee-tool/engine. Each line is enabled by the task that creates the module.
export * from './schema/object.js'
export * from './schema/errors.js'
export * from './workspace/protocol.js'
export * from './schema/material.js'
export * from './schema/meshOps.js'
export * from './shaders/params.js'
export * from './render/presets.js'
export * from './schema/scene.js'
// export * from './anim/timeline.js'        // Task 2.2
// export * from './lighting/presets.js'     // Task 2.3
// export * from './render/videoPresets.js'  // Task 2.4
// Browser-only Stage API lives at '@zee-tool/engine/stage' (see src/stage/index.ts); it is not re-exported here so Node consumers never load three/webgpu.
export const ENGINE_VERSION = '0.0.0'
