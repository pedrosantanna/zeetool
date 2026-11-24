import type { GifEncoderStream } from 'gifenc'
import { renderFrames, type FrameCanvas, type FrameEncoder, type FrameSource, type VideoRenderOptions, type VideoResult } from './renderVideo.js'
import { videoMimeType, type VideoPreset } from './videoPresets.js'

type Gifenc = typeof import('gifenc')

async function loadGifenc(): Promise<Gifenc> {
  // Bundlers resolve gifenc's ESM build (named exports); Node loads its CommonJS build (exports under `default`).
  const mod = (await import('gifenc')) as Partial<Gifenc> & { default?: unknown }
  if (typeof mod.GIFEncoder === 'function') return mod as Gifenc
  const cjs = mod.default as Partial<Gifenc> | undefined
  if (cjs && typeof cjs.GIFEncoder === 'function') return cjs as Gifenc
  throw new Error('gifenc could not be loaded')
}

/**
 * Delay of frame `index` in milliseconds. GIF stores delays in 1/100 s, so `1000 / fps` is rounded per frame in a way
 * that keeps the running total exact (e.g. 15 fps → 70, 60, 70, 70, 60, …; 15 frames = 1000 ms).
 */
export function gifFrameDelayMs(index: number, fps: number): number {
  return 10 * (Math.round(((index + 1) * 100) / fps) - Math.round((index * 100) / fps))
}

type Canvas2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

/** GIF via gifenc: per-frame palette (`quantize` to `maxColors`, `applyPalette`), loops forever; `transparent` uses 1-bit alpha. */
export function createGifEncoder(preset: VideoPreset): FrameEncoder {
  let gifenc: Gifenc | undefined
  let gif: GifEncoderStream | undefined
  const maxColors = preset.maxColors ?? 256

  return {
    async start() {
      gifenc = await loadGifenc()
      gif = gifenc.GIFEncoder()
    },
    async addFrame(canvas: FrameCanvas, index: number) {
      if (!gifenc || !gif) throw new Error('Encoder not started')
      const ctx = (canvas as HTMLCanvasElement).getContext('2d') as Canvas2D | null
      if (!ctx) throw new Error('2D canvas is unavailable')
      const { width, height } = canvas
      const rgba = ctx.getImageData(0, 0, width, height).data
      const delay = gifFrameDelayMs(index, preset.fps)
      const repeat = index === 0 ? { repeat: 0 } : {}
      if (preset.transparent) {
        // 1-bit alpha: one palette entry is fully transparent; each frame clears to the background (dispose 2).
        const palette = gifenc.quantize(rgba, maxColors, { format: 'rgba4444', oneBitAlpha: true })
        const indexed = gifenc.applyPalette(rgba, palette, 'rgba4444')
        const transparentIndex = palette.findIndex((c) => c[3] === 0)
        gif.writeFrame(indexed, width, height, {
          palette,
          delay,
          dispose: 2,
          ...(transparentIndex >= 0 ? { transparent: true, transparentIndex } : {}),
          ...repeat,
        })
        return
      }
      const palette = gifenc.quantize(rgba, maxColors)
      const indexed = gifenc.applyPalette(rgba, palette)
      gif.writeFrame(indexed, width, height, { palette, delay, ...repeat })
    },
    async finish() {
      if (!gif) throw new Error('Encoder not started')
      gif.finish()
      return new Blob([gif.bytes()], { type: videoMimeType('gif') })
    },
    async cancel() {
      gif = undefined
    },
  }
}

/** Renders `timeline.duration` seconds of `source` to an animated GIF. No WebCodecs needed. */
export async function renderGif(
  source: FrameSource,
  timeline: { duration: number },
  preset: VideoPreset,
  opts: VideoRenderOptions = {},
): Promise<VideoResult> {
  if (preset.container !== 'gif') throw new Error(`Preset ${preset.id} is a video preset; use renderVideo`)
  return renderFrames(source, timeline, preset, opts.encoder ?? createGifEncoder(preset), opts)
}
