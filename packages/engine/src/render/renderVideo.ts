import { Color, Vector2 } from 'three'
import type { BufferTarget, CanvasSource, Output } from 'mediabunny'
import type { RenderHooks } from './renderImage.js'
import { turntableAngle, videoMimeType, videoSupersample, type VideoCodec, type VideoPreset } from './videoPresets.js'

/** Orbit of the export camera around its target, about world +Y. */
export interface TurntableControl {
  /** Puts the camera `degrees` around the target from where it was when the turntable began. */
  set(degrees: number): void
  restore(): void
}

/** RenderHooks plus a way to put the scene at an absolute timeline time (seconds). */
export interface FrameSource extends RenderHooks {
  setTime(t: number): void
  /** Needed by `camera: 'turntable'` presets. */
  turntable?(): TurntableControl
}

export interface VideoResult {
  blob: Blob
  frames: number
  width: number
  height: number
}

export type FrameCanvas = HTMLCanvasElement | OffscreenCanvas

/**
 * Receives each rendered frame on a `width × height` 2D canvas. The default encoders use mediabunny (MP4/WebM)
 * and gifenc (GIF); tests inject a stub through `VideoRenderOptions.encoder`.
 */
export interface FrameEncoder {
  start(): Promise<void>
  addFrame(canvas: FrameCanvas, index: number, t: number): Promise<void>
  finish(): Promise<Blob>
  /** Optional: releases resources after a failure or abort. Never called after a successful `finish()`. */
  cancel?(): Promise<void>
}

export interface VideoRenderOptions {
  onProgress?(done: number, total: number): void
  signal?: AbortSignal
  /** Replaces the default encoder (test seam). */
  encoder?: FrameEncoder
  /** Creates the `width × height` 2D canvas each frame is copied to. Defaults to a DOM canvas or an OffscreenCanvas. */
  createCanvas?(width: number, height: number): FrameCanvas
}

const CODEC_NAMES: Record<VideoCodec, string> = { avc: 'H.264', vp9: 'VP9' }

export class CodecUnsupportedError extends Error {
  readonly codec: VideoCodec
  constructor(codec: VideoCodec) {
    super(`This browser cannot encode ${CODEC_NAMES[codec]}; use a WebM preset or Google Chrome`)
    this.name = 'CodecUnsupportedError'
    this.codec = codec
  }
}

// same rule as anim/timeline.ts frameCount/frameTime
function frameCount(duration: number, fps: number): number {
  return Math.max(1, Math.round(duration * fps))
}

// same rule as anim/timeline.ts frameCount/frameTime
function frameTime(i: number, fps: number): number {
  return i / fps
}

function abortError(): DOMException {
  return new DOMException('The video render was aborted', 'AbortError')
}

type VideoPresetWithCodec = VideoPreset & { codec: VideoCodec; bitrateMbps: number }

function bitrateOf(preset: VideoPresetWithCodec): number {
  return Math.round(preset.bitrateMbps * 1e6)
}

/**
 * Throws CodecUnsupportedError when WebCodecs is missing or the preset's codec/size/bitrate/fps is not encodable.
 * Uses mediabunny's `canEncodeVideo`, which builds the same encoder config (codec string, level) that encoding will use.
 */
export async function assertCanEncodeVideo(preset: VideoPresetWithCodec): Promise<void> {
  if (typeof VideoEncoder === 'undefined') throw new CodecUnsupportedError(preset.codec)
  const { canEncodeVideo, Quality } = await import('mediabunny')
  let ok = false
  try {
    ok = await canEncodeVideo(preset.codec, {
      width: preset.width,
      height: preset.height,
      quality: new Quality({ bitrate: bitrateOf(preset) }),
      frameRate: preset.fps,
    })
  } catch {
    ok = false
  }
  if (!ok) throw new CodecUnsupportedError(preset.codec)
}

/** MP4 (H.264) or WebM (VP9) via mediabunny on WebCodecs, held in memory. */
export function createMediabunnyEncoder(preset: VideoPresetWithCodec): FrameEncoder {
  let mb: typeof import('mediabunny') | undefined
  let target: BufferTarget | undefined
  let output: Output | undefined
  let source: CanvasSource | undefined
  let boundCanvas: FrameCanvas | undefined
  const frameDuration = 1 / preset.fps

  return {
    async start() {
      mb = await import('mediabunny')
      target = new mb.BufferTarget()
      const format = preset.container === 'mp4' ? new mb.Mp4OutputFormat({ fastStart: 'in-memory' }) : new mb.WebMOutputFormat()
      output = new mb.Output({ format, target })
    },
    async addFrame(canvas, _index, t) {
      if (!mb || !output) throw new Error('Encoder not started')
      if (!source) {
        // CanvasSource reads a fixed canvas, so the track is created on the first frame.
        source = new mb.CanvasSource(canvas, {
          codec: preset.codec,
          quality: new mb.Quality({ bitrate: bitrateOf(preset) }),
          ...(preset.transparent ? { alpha: 'keep' as const } : {}),
        })
        output.addVideoTrack(source, { frameRate: preset.fps })
        boundCanvas = canvas
        await output.start()
      } else if (canvas !== boundCanvas) {
        throw new Error('All frames must be drawn on the same canvas')
      }
      await source.add(t, frameDuration)
    },
    async finish() {
      if (!output || !target || !source) throw new Error('No frames were encoded')
      await output.finalize()
      if (!target.buffer) throw new Error('Video encoding produced no data')
      return new Blob([target.buffer], { type: videoMimeType(preset.container) })
    },
    async cancel() {
      if (output && (output.state === 'pending' || output.state === 'started')) await output.cancel()
    },
  }
}

function defaultCreateCanvas(width: number, height: number): FrameCanvas {
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas')
    c.width = width
    c.height = height
    return c
  }
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(width, height)
  throw new Error('No canvas implementation is available')
}

type Canvas2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

/** Seconds a preset renders: its own `duration` when set, else the timeline's. */
export function videoDuration(preset: Pick<VideoPreset, 'duration'>, timeline: { duration: number }): number {
  return preset.duration ?? timeline.duration
}

/**
 * Shared frame loop for video and GIF: renders frame `i` at `t = i / fps` on the existing renderer at
 * `width × height × supersample` (pixel ratio 1), downscales it onto a `width × height` 2D canvas in the same task
 * and hands it to the encoder. The duration is the preset's `duration` or the timeline's. `camera: 'turntable'`
 * orbits the camera `turntableAngle(t)`; `transparent` clears to alpha 0 without a background. Frame times never
 * depend on wall-clock time. Renderer size, pixel ratio, clear colour, background, camera and the render loop are
 * restored afterwards, also on abort or failure.
 */
export async function renderFrames(
  source: FrameSource,
  timeline: { duration: number },
  preset: VideoPreset,
  encoder: FrameEncoder,
  opts: VideoRenderOptions = {},
): Promise<VideoResult> {
  const duration = videoDuration(preset, timeline)
  if (!Number.isFinite(duration) || duration < 0) throw new Error(`Invalid timeline duration: ${duration}`)
  const { width, height, fps } = preset
  const frames = frameCount(duration, fps)
  const supersample = videoSupersample(preset)
  const { signal, onProgress } = opts
  if (signal?.aborted) throw abortError()
  if (preset.camera === 'turntable' && !source.turntable) throw new Error('This source cannot orbit the camera (turntable)')

  const { renderer, scene, camera } = source
  const resume = source.pause()
  const prevSize = renderer.getSize(new Vector2())
  const prevPixelRatio = renderer.getPixelRatio()
  const transparent = preset.transparent === true
  const prevClearColor = transparent ? renderer.getClearColor(new Color()) : null
  const prevClearAlpha = transparent ? renderer.getClearAlpha() : 1
  const prevBackground = (scene as { background?: unknown }).background
  let restoreAspect: (() => void) | undefined
  let restoreSupersample: (() => void) | undefined
  let turntable: TurntableControl | undefined
  let done = false

  try {
    renderer.setPixelRatio(1)
    renderer.setSize(width * supersample, height * supersample, false)
    restoreAspect = source.setAspect(width / height)
    restoreSupersample = source.setSupersample?.(supersample)
    if (transparent && prevClearColor) {
      ;(scene as { background: unknown }).background = null
      renderer.setClearColor(prevClearColor, 0)
    }
    if (preset.camera === 'turntable') turntable = source.turntable!()

    const canvas = (opts.createCanvas ?? defaultCreateCanvas)(width, height)
    // GIF frames are read back with getImageData; video frames go to the GPU encoder, so keep those GPU-backed.
    const ctx = (canvas as HTMLCanvasElement).getContext('2d', {
      willReadFrequently: preset.container === 'gif',
    }) as Canvas2D | null
    if (!ctx) throw new Error('2D canvas is unavailable')
    // 'copy' replaces the previous frame entirely, also where the render is transparent.
    ctx.globalCompositeOperation = 'copy'
    if (supersample > 1) {
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
    }

    await encoder.start()
    for (let i = 0; i < frames; i++) {
      const t = frameTime(i, fps)
      source.setTime(t)
      turntable?.set(turntableAngle(t, duration))
      if (source.render) source.render()
      else renderer.render(scene, camera)
      // Same task as the render: the drawing buffer is still valid for drawImage.
      ctx.drawImage(renderer.domElement, 0, 0, width, height)
      await encoder.addFrame(canvas, i, t)
      onProgress?.(i + 1, frames)
      if (signal?.aborted) throw abortError()
    }
    const blob = await encoder.finish()
    done = true
    return { blob, frames, width, height }
  } finally {
    turntable?.restore()
    renderer.setSize(prevSize.x, prevSize.y, false)
    renderer.setPixelRatio(prevPixelRatio)
    if (transparent && prevClearColor) {
      renderer.setClearColor(prevClearColor, prevClearAlpha)
      ;(scene as { background: unknown }).background = prevBackground
    }
    restoreAspect?.()
    restoreSupersample?.()
    resume()
    if (!done) await encoder.cancel?.().catch(() => undefined)
  }
}

/** Renders the preset's `duration` (default `timeline.duration`) seconds of `source` to MP4 (H.264) or WebM (VP9). */
export async function renderVideo(
  source: FrameSource,
  timeline: { duration: number },
  preset: VideoPreset,
  opts: VideoRenderOptions = {},
): Promise<VideoResult> {
  if (preset.container === 'gif' || preset.codec === null || preset.bitrateMbps === null) {
    throw new Error(`Preset ${preset.id} is a GIF preset; use renderGif`)
  }
  const withCodec = preset as VideoPresetWithCodec
  // Before rendering any frame, so an unsupported browser fails fast and leaves the scene untouched.
  await assertCanEncodeVideo(withCodec)
  return renderFrames(source, timeline, preset, opts.encoder ?? createMediabunnyEncoder(withCodec), opts)
}
