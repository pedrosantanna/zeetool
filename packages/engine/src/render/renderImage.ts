import type { Camera, Scene } from 'three'
import { Color, Vector2 } from 'three'
import type { WebGPURenderer } from 'three/webgpu'
import { effectiveSupersample, imageMimeType, type RenderPreset } from './presets.js'

export interface RenderResult {
  blob: Blob
  width: number
  height: number
  supersample: 1 | 2 | 4
}

export interface RenderHooks {
  renderer: WebGPURenderer
  scene: Scene
  camera: Camera
  /** Stops the render loop; the returned function restarts it if it was running. */
  pause(): () => void
  /** Applies `aspect` to the active camera (perspective aspect or ortho frustum) and returns a restore function. */
  setAspect(aspect: number): () => void
  /** Optional: tells the scene the render supersample (screen-space widths such as outlines scale with it); returns a restore function. */
  setSupersample?(supersample: 1 | 2 | 4): () => void
  /**
   * Optional: draws one frame into `renderer.domElement` synchronously (e.g. through the post pipeline).
   * When absent, `renderer.render(scene, camera)` is used.
   */
  render?(): void
}

/** Size of the GPU render target for a preset, before the downscale to the final image. */
export function renderBackingSize(preset: RenderPreset): { width: number; height: number; supersample: 1 | 2 | 4 } {
  const supersample = effectiveSupersample(preset)
  return { width: preset.width * supersample, height: preset.height * supersample, supersample }
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number | undefined): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Image encoding failed'))),
      type,
      quality,
    )
  })
}

/**
 * Renders the scene once at `preset` size on the existing renderer (no second GPU context),
 * downsamples the supersampled canvas to the final size and encodes it. All renderer and
 * scene state is restored afterwards, even on failure.
 */
export async function renderImage(hooks: RenderHooks, preset: RenderPreset): Promise<RenderResult> {
  const { renderer, scene, camera } = hooks
  const { width: backingW, height: backingH, supersample } = renderBackingSize(preset)

  const resume = hooks.pause()
  const prevSize = renderer.getSize(new Vector2())
  const prevPixelRatio = renderer.getPixelRatio()
  const prevClearColor = renderer.getClearColor(new Color())
  const prevClearAlpha = renderer.getClearAlpha()
  const prevBackground = scene.background
  let restoreAspect: (() => void) | undefined
  let restoreSupersample: (() => void) | undefined

  try {
    renderer.setPixelRatio(1)
    renderer.setSize(backingW, backingH, false)
    restoreAspect = hooks.setAspect(preset.width / preset.height)
    restoreSupersample = hooks.setSupersample?.(supersample)
    if (preset.transparent) {
      scene.background = null
      renderer.setClearColor(prevClearColor, 0)
    }

    // renderAsync is deprecated in three 0.187; the renderer is already initialised, so a synchronous render
    // also keeps the draw and the drawImage below in the same task.
    if (hooks.render) hooks.render()
    else renderer.render(scene, camera)

    // Same task as the render: the drawing buffer is still valid for drawImage.
    const out = document.createElement('canvas')
    out.width = preset.width
    out.height = preset.height
    const ctx = out.getContext('2d')
    if (!ctx) throw new Error('2D canvas is unavailable')
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(renderer.domElement, 0, 0, preset.width, preset.height)

    const quality = preset.format === 'png' ? undefined : (preset.quality ?? 0.92)
    const blob = await canvasToBlob(out, imageMimeType(preset.format), quality)
    return { blob, width: preset.width, height: preset.height, supersample }
  } finally {
    renderer.setSize(prevSize.x, prevSize.y, false)
    renderer.setPixelRatio(prevPixelRatio)
    renderer.setClearColor(prevClearColor, prevClearAlpha)
    scene.background = prevBackground
    restoreAspect?.()
    restoreSupersample?.()
    resume()
  }
}
