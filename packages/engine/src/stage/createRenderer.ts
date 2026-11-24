import { WebGPURenderer } from 'three/webgpu'

export type Backend = 'webgpu' | 'webgl2'

/**
 * Creates a WebGPURenderer and reports the backend it actually initialised. `forceWebGL` is set when
 * `navigator.gpu` is absent; when it is present but has no usable adapter, three itself falls back to
 * WebGL2 during `init()`, so the backend is read from the renderer rather than from the flag.
 */
export async function createRenderer(
  canvas: HTMLCanvasElement,
): Promise<{ renderer: WebGPURenderer; backend: Backend }> {
  const forceWebGL = !('gpu' in globalThis.navigator)
  const renderer = new WebGPURenderer({ canvas, antialias: true, forceWebGL })
  await renderer.init()
  const active = renderer.backend as { isWebGPUBackend?: boolean }
  return { renderer, backend: active.isWebGPUBackend === true ? 'webgpu' : 'webgl2' }
}
