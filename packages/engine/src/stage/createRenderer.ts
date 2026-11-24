import { WebGPURenderer } from 'three/webgpu'

export type Backend = 'webgpu' | 'webgl2'

/** Creates a WebGPURenderer, falling back to its WebGL2 backend when `navigator.gpu` is absent. */
export async function createRenderer(
  canvas: HTMLCanvasElement,
): Promise<{ renderer: WebGPURenderer; backend: Backend }> {
  const forceWebGL = !('gpu' in globalThis.navigator)
  const renderer = new WebGPURenderer({ canvas, antialias: true, forceWebGL })
  await renderer.init()
  return { renderer, backend: forceWebGL ? 'webgl2' : 'webgpu' }
}
