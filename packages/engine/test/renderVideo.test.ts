import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Vector2 } from 'three'
import { applyExportMode, getVideoPreset, turntableAngle, type VideoPreset } from '../src/render/videoPresets.js'

const frameTimeOf = (i: number, fps: number) => i / fps
import {
  CodecUnsupportedError,
  renderVideo,
  type FrameEncoder,
  type FrameSource,
  type VideoRenderOptions,
} from '../src/render/renderVideo.js'
import { gifFrameDelayMs, renderGif } from '../src/render/renderGif.js'

function preset(id: string): VideoPreset {
  const p = getVideoPreset(id)
  if (!p) throw new Error(`missing preset ${id}`)
  return p
}

/** A FrameSource whose renderer records the state it was rendered with; no GPU or DOM involved. */
function fakeSource(opts: { withRender?: boolean } = {}) {
  const log: string[] = []
  const times: number[] = []
  let currentTime = -1
  let size = { x: 300, y: 200 }
  let pixelRatio = 2
  const renders: { t: number; w: number; h: number; pr: number }[] = []
  const renderer = {
    domElement: { kind: 'webgl-canvas' },
    getSize: (v: Vector2) => v.set(size.x, size.y),
    getPixelRatio: () => pixelRatio,
    setPixelRatio: (p: number) => {
      pixelRatio = p
    },
    setSize: (w: number, h: number) => {
      size = { x: w, y: h }
    },
    render: () => renders.push({ t: currentTime, w: size.x, h: size.y, pr: pixelRatio }),
  }
  const customRenders: number[] = []
  const source = {
    renderer,
    scene: {},
    camera: {},
    pause: () => {
      log.push('pause')
      return () => log.push('resume')
    },
    setAspect: (a: number) => {
      log.push(`aspect ${a.toFixed(4)}`)
      return () => log.push('restore-aspect')
    },
    setTime: (t: number) => {
      currentTime = t
      times.push(t)
    },
    ...(opts.withRender ? { render: () => customRenders.push(currentTime) } : {}),
  } as unknown as FrameSource
  return {
    source,
    log,
    times,
    renders,
    customRenders,
    state: () => ({ size, pixelRatio }),
  }
}

/** 2D canvas stand-in: drawImage fills the frame with a colour derived from the draw count. */
function fakeCanvasFactory() {
  const draws: { w: number; h: number; dw: number; dh: number }[] = []
  const createCanvas = (width: number, height: number) => {
    const data = new Uint8ClampedArray(width * height * 4)
    const canvas = {
      width,
      height,
      getContext: () => ({
        drawImage: (_src: unknown, _x: number, _y: number, dw: number, dh: number) => {
          draws.push({ w: canvas.width, h: canvas.height, dw, dh })
          const n = draws.length
          for (let i = 0; i < data.length; i += 4) {
            data[i] = (n * 40) % 256
            data[i + 1] = i % 256
            data[i + 2] = 255 - ((n * 40) % 256)
            data[i + 3] = 255
          }
        },
        getImageData: (_x: number, _y: number, w: number, h: number) => ({ data, width: w, height: h }),
      }),
    }
    return canvas as unknown as HTMLCanvasElement
  }
  return { draws, createCanvas }
}

function stubEncoder() {
  const calls: string[] = []
  const frames: { index: number; t: number }[] = []
  const blob = new Blob(['fake'], { type: 'video/mp4' })
  const encoder: FrameEncoder & { cancel(): Promise<void> } = {
    start: async () => {
      calls.push('start')
    },
    addFrame: async (_canvas, index, t) => {
      frames.push({ index, t })
    },
    finish: async () => {
      calls.push('finish')
      return blob
    },
    cancel: async () => {
      calls.push('cancel')
    },
  }
  return { encoder, calls, frames, blob }
}

const supportedVideoEncoder = { isConfigSupported: async () => ({ supported: true }) }

describe('renderVideo frame scheduling', () => {
  beforeEach(() => {
    vi.stubGlobal('VideoEncoder', supportedVideoEncoder)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('renders round(duration × fps) frames at t = i / fps, independent of real time', async () => {
    const f = fakeSource()
    const c = fakeCanvasFactory()
    const e = stubEncoder()
    const progress: [number, number][] = []
    const result = await renderVideo(f.source, { duration: 4 }, preset('hd-30'), {
      encoder: e.encoder,
      createCanvas: c.createCanvas,
      onProgress: (done, total) => progress.push([done, total]),
    })

    const expected = Array.from({ length: 120 }, (_, i) => i / 30)
    expect(f.times).toEqual(expected)
    expect(e.frames).toEqual(expected.map((t, index) => ({ index, t })))
    // The frame handed to the encoder was rendered at the time the timeline was set to.
    expect(f.renders.map((r) => r.t)).toEqual(expected)
    expect(progress).toEqual(expected.map((_, i) => [i + 1, 120]))
    expect(e.calls).toEqual(['start', 'finish'])
    expect(result).toEqual({ blob: e.blob, frames: 120, width: 1920, height: 1080 })
  })

  it('renders at the preset backing size with pixel ratio 1 and draws onto a preset-sized canvas', async () => {
    const f = fakeSource()
    const c = fakeCanvasFactory()
    await renderVideo(f.source, { duration: 0.1 }, preset('x-video'), { encoder: stubEncoder().encoder, createCanvas: c.createCanvas })
    expect(f.renders).toHaveLength(3)
    for (const r of f.renders) expect(r).toMatchObject({ w: 1280, h: 720, pr: 1 })
    for (const d of c.draws) expect(d).toEqual({ w: 1280, h: 720, dw: 1280, dh: 720 })
    expect(f.log).toEqual(['pause', `aspect ${(1280 / 720).toFixed(4)}`, 'restore-aspect', 'resume'])
    expect(f.state()).toEqual({ size: { x: 300, y: 200 }, pixelRatio: 2 })
  })

  it('uses the source render hook when present', async () => {
    const f = fakeSource({ withRender: true })
    await renderVideo(f.source, { duration: 0.1 }, preset('hd-30'), {
      encoder: stubEncoder().encoder,
      createCanvas: fakeCanvasFactory().createCanvas,
    })
    expect(f.customRenders).toEqual([0, 1 / 30, 2 / 30])
    expect(f.renders).toHaveLength(0)
  })

  it('rounds the frame count and renders at least one frame', async () => {
    const count = async (duration: number, id: string) => {
      const e = stubEncoder()
      const r = await renderVideo(fakeSource().source, { duration }, preset(id), {
        encoder: e.encoder,
        createCanvas: fakeCanvasFactory().createCanvas,
      })
      expect(e.frames).toHaveLength(r.frames)
      return r.frames
    }
    expect(await count(1.01, 'hd-30')).toBe(30)
    expect(await count(1.02, 'hd-60')).toBe(61)
    expect(await count(0, 'hd-30')).toBe(1)
  })

  it('rejects a negative or non-finite duration before touching the source', async () => {
    const f = fakeSource()
    const opts: VideoRenderOptions = { encoder: stubEncoder().encoder, createCanvas: fakeCanvasFactory().createCanvas }
    await expect(renderVideo(f.source, { duration: -1 }, preset('hd-30'), opts)).rejects.toThrow(/duration/)
    await expect(renderVideo(f.source, { duration: Number.NaN }, preset('hd-30'), opts)).rejects.toThrow(/duration/)
    expect(f.log).toEqual([])
  })

  it('aborting after 3 frames throws AbortError and restores the source and renderer', async () => {
    const f = fakeSource()
    const e = stubEncoder()
    const ac = new AbortController()
    const run = renderVideo(f.source, { duration: 4 }, preset('hd-30'), {
      encoder: e.encoder,
      createCanvas: fakeCanvasFactory().createCanvas,
      signal: ac.signal,
      onProgress: (done) => {
        if (done === 3) ac.abort()
      },
    })
    await expect(run).rejects.toMatchObject({ name: 'AbortError' })
    expect(f.times).toEqual([0, 1 / 30, 2 / 30])
    expect(e.frames).toHaveLength(3)
    expect(e.calls).toEqual(['start', 'cancel'])
    expect(f.log).toEqual(['pause', `aspect ${(1920 / 1080).toFixed(4)}`, 'restore-aspect', 'resume'])
    expect(f.state()).toEqual({ size: { x: 300, y: 200 }, pixelRatio: 2 })
  })

  it('an already-aborted signal renders nothing', async () => {
    const f = fakeSource()
    const ac = new AbortController()
    ac.abort()
    await expect(
      renderVideo(f.source, { duration: 1 }, preset('hd-30'), {
        encoder: stubEncoder().encoder,
        createCanvas: fakeCanvasFactory().createCanvas,
        signal: ac.signal,
      }),
    ).rejects.toMatchObject({ name: 'AbortError' })
    expect(f.times).toEqual([])
    expect(f.log).toEqual([])
  })

  it('an encoder failure cancels the encoder, restores and rethrows', async () => {
    const f = fakeSource()
    const e = stubEncoder()
    e.encoder.addFrame = async (_c, index) => {
      if (index === 1) throw new Error('encoder exploded')
    }
    await expect(
      renderVideo(f.source, { duration: 1 }, preset('hd-30'), { encoder: e.encoder, createCanvas: fakeCanvasFactory().createCanvas }),
    ).rejects.toThrow('encoder exploded')
    expect(e.calls).toEqual(['start', 'cancel'])
    expect(f.log.at(-1)).toBe('resume')
    expect(f.state()).toEqual({ size: { x: 300, y: 200 }, pixelRatio: 2 })
  })

  it('refuses a GIF preset', async () => {
    await expect(
      renderVideo(fakeSource().source, { duration: 1 }, preset('gif-square'), { encoder: stubEncoder().encoder }),
    ).rejects.toThrow(/renderGif/)
  })
})

describe('renderVideo codec check', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('without WebCodecs fails with the exact H.264 message before rendering any frame', async () => {
    expect(typeof (globalThis as { VideoEncoder?: unknown }).VideoEncoder).toBe('undefined')
    const f = fakeSource()
    const e = stubEncoder()
    const err = await renderVideo(f.source, { duration: 1 }, preset('reel'), { encoder: e.encoder }).catch((x: unknown) => x)
    expect(err).toBeInstanceOf(CodecUnsupportedError)
    expect(err).toMatchObject({
      name: 'CodecUnsupportedError',
      codec: 'avc',
      message: 'This browser cannot encode H.264; use a WebM preset or Google Chrome',
    })
    expect(f.log).toEqual([])
    expect(e.calls).toEqual([])
  })

  it('an unsupported VideoEncoder config fails with the exact VP9 message', async () => {
    const isConfigSupported = vi.fn(async () => ({ supported: false }))
    vi.stubGlobal('VideoEncoder', { isConfigSupported })
    const f = fakeSource()
    const e = stubEncoder()
    const err = await renderVideo(f.source, { duration: 1 }, preset('webm-hd'), { encoder: e.encoder }).catch((x: unknown) => x)
    expect(err).toBeInstanceOf(CodecUnsupportedError)
    expect(err).toMatchObject({ codec: 'vp9', message: 'This browser cannot encode VP9; use a WebM preset or Google Chrome' })
    expect(isConfigSupported).toHaveBeenCalled()
    expect(f.times).toEqual([])
    expect(e.calls).toEqual([])
  })

  it('an unsupported H.264 config fails with the exact H.264 message', async () => {
    vi.stubGlobal('VideoEncoder', { isConfigSupported: async () => ({ supported: false }) })
    const err = await renderVideo(fakeSource().source, { duration: 1 }, preset('square-video'), {
      encoder: stubEncoder().encoder,
    }).catch((x: unknown) => x)
    expect(err).toBeInstanceOf(CodecUnsupportedError)
    expect((err as Error).message).toBe('This browser cannot encode H.264; use a WebM preset or Google Chrome')
  })
})

/** Walks GIF blocks; returns the number of image descriptors, per-frame delays (ms) and the NETSCAPE loop count. */
function parseGif(bytes: Uint8Array) {
  expect(String.fromCharCode(...bytes.subarray(0, 6))).toBe('GIF89a')
  let p = 6
  const width = bytes[p]! | (bytes[p + 1]! << 8)
  const height = bytes[p + 2]! | (bytes[p + 3]! << 8)
  const flags = bytes[p + 4]!
  p += 7
  if (flags & 0x80) p += 3 * (1 << ((flags & 7) + 1))
  const skipSubBlocks = () => {
    while (bytes[p] !== 0) p += bytes[p]! + 1
    p += 1
  }
  let images = 0
  const delays: number[] = []
  let loop: number | null = null
  for (;;) {
    const b = bytes[p++]
    if (b === 0x3b) break
    if (b === 0x21) {
      const label = bytes[p++]
      if (label === 0xf9) delays.push((bytes[p + 2]! | (bytes[p + 3]! << 8)) * 10)
      if (label === 0xff && String.fromCharCode(...bytes.subarray(p + 1, p + 12)) === 'NETSCAPE2.0') {
        loop = bytes[p + 14]! | (bytes[p + 15]! << 8)
      }
      skipSubBlocks()
    } else if (b === 0x2c) {
      images++
      const f = bytes[p + 8]!
      p += 9
      if (f & 0x80) p += 3 * (1 << ((f & 7) + 1))
      p += 1 // LZW minimum code size
      skipSubBlocks()
    } else {
      throw new Error(`unexpected GIF block 0x${b?.toString(16)} at ${p - 1}`)
    }
  }
  return { width, height, images, delays, loop }
}

describe('renderGif', () => {
  it('schedules round(duration × fps) frames at t = i / fps without a codec check', async () => {
    const f = fakeSource()
    const e = stubEncoder()
    const r = await renderGif(f.source, { duration: 1 }, preset('gif-square'), {
      encoder: e.encoder,
      createCanvas: fakeCanvasFactory().createCanvas,
    })
    const expected = Array.from({ length: 15 }, (_, i) => i / 15)
    expect(f.times).toEqual(expected)
    expect(e.frames.map((x) => x.t)).toEqual(expected)
    expect(r).toMatchObject({ frames: 15, width: 600, height: 600 })
    expect(f.renders.every((x) => x.w === 600 && x.h === 600 && x.pr === 1)).toBe(true)
  })

  it('encodes a looping GIF with gifenc: one image per frame, delays summing to the duration', async () => {
    const small: VideoPreset = { ...preset('gif-square'), width: 16, height: 12 }
    const r = await renderGif(fakeSource().source, { duration: 1 }, small, { createCanvas: fakeCanvasFactory().createCanvas })
    expect(r.blob.type).toBe('image/gif')
    const gif = parseGif(new Uint8Array(await r.blob.arrayBuffer()))
    expect(gif).toMatchObject({ width: 16, height: 12, images: 15, loop: 0 })
    expect(gif.delays).toHaveLength(15)
    expect(gif.delays.reduce((a, b) => a + b, 0)).toBe(1000)
  })

  it('spreads the 10 ms GIF delay rounding so every whole second stays exact', () => {
    // 60 fps is left out on purpose: GIF delays below 20 ms are clamped by browsers, so GIF presets stay at 12–30 fps.
    for (const fps of [12, 15, 24, 30] as const) {
      const delays = Array.from({ length: fps }, (_, i) => gifFrameDelayMs(i, fps))
      expect(delays.reduce((a, b) => a + b, 0)).toBe(1000)
      for (const d of delays) {
        expect(d % 10).toBe(0)
        expect(Math.abs(d - 1000 / fps)).toBeLessThan(10)
      }
    }
  })

  it('refuses a video preset', async () => {
    await expect(renderGif(fakeSource().source, { duration: 1 }, preset('webm-hd'), {})).rejects.toThrow(/renderVideo/)
  })
})

describe('export modes in the frame loop', () => {
  beforeEach(() => {
    vi.stubGlobal('VideoEncoder', supportedVideoEncoder)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  const opts = () => ({ encoder: stubEncoder().encoder, createCanvas: fakeCanvasFactory().createCanvas })

  it("uses the preset's duration over the timeline's", async () => {
    const f = fakeSource()
    const r = await renderGif(f.source, { duration: 9 }, applyExportMode(preset('gif-square'), { duration: 3, fps: 30 }), opts())
    expect(r.frames).toBe(90)
    expect(f.times.at(-1)).toBeCloseTo(89 / 30, 12)
  })

  it('turntable: the first frame equals the last + 360° (one step later): a seamless 360° orbit', async () => {
    const f = fakeSource()
    const angles: number[] = []
    let restored = 0
    ;(f.source as { turntable?: unknown }).turntable = () => ({
      set: (d: number) => angles.push(d),
      restore: () => restored++,
    })
    const p = applyExportMode(preset('gif-square'), { duration: 3, fps: 30, camera: 'turntable' })
    await renderGif(f.source, { duration: 1 }, p, opts())
    expect(angles).toHaveLength(90)
    expect(angles[0]).toBe(0)
    const step = 360 / 90
    // The frame after the last would be at 360°: the first frame again, so the loop is seamless.
    expect(angles.at(-1)! + step).toBeCloseTo(360, 9)
    expect(turntableAngle(frameTimeOf(90, 30), 3)).toBeCloseTo(angles[0]! + 360, 9)
    expect(restored).toBe(1)
  })

  it('turntable without a source hook fails before rendering', async () => {
    const f = fakeSource()
    const p = applyExportMode(preset('gif-square'), { camera: 'turntable' })
    await expect(renderGif(f.source, { duration: 1 }, p, opts())).rejects.toThrow(/turntable/)
    expect(f.log).toEqual([])
  })

  it('quality supersamples the backing size, tells the source, and downscales to the preset size', async () => {
    const f = fakeSource()
    const c = fakeCanvasFactory()
    const ss: number[] = []
    ;(f.source as { setSupersample?: unknown }).setSupersample = (s: number) => {
      ss.push(s)
      return () => ss.push(-s)
    }
    const p = applyExportMode(preset('x-video'), { quality: 'max' })
    await renderVideo(f.source, { duration: 0.1 }, p, { encoder: stubEncoder().encoder, createCanvas: c.createCanvas })
    for (const r of f.renders) expect(r).toMatchObject({ w: 1280 * 4, h: 720 * 4, pr: 1 })
    for (const d of c.draws) expect(d).toEqual({ w: 1280, h: 720, dw: 1280, dh: 720 })
    expect(ss).toEqual([4, -4])
    expect(f.state()).toEqual({ size: { x: 300, y: 200 }, pixelRatio: 2 })
  })

  it('transparent: clears to alpha 0 without a background, then restores both', async () => {
    const f = fakeSource()
    const scene = f.source.scene as unknown as { background: unknown }
    scene.background = 'bg'
    const clears: [string, number][] = []
    const renderer = f.source.renderer as unknown as Record<string, unknown>
    let alpha = 1
    renderer.getClearColor = (c: { set(v: string): unknown }) => c
    renderer.getClearAlpha = () => alpha
    renderer.setClearColor = (_c: unknown, a: number) => {
      alpha = a
      clears.push(['set', a])
    }
    const seen: unknown[] = []
    ;(f.source as { render?: unknown }).render = () => seen.push(scene.background)
    const p = applyExportMode(preset('gif-square'), { transparent: true })
    await renderGif(f.source, { duration: 0.1 }, p, opts())
    expect(seen.every((b) => b === null)).toBe(true)
    expect(clears).toEqual([
      ['set', 0],
      ['set', 1],
    ])
    expect(scene.background).toBe('bg')
  })
})

describe('transparent GIF encoding', () => {
  it('writes 1-bit transparency and restore-to-background disposal', async () => {
    const { createGifEncoder } = await import('../src/render/renderGif.js')
    const w = 8
    const h = 8
    const data = new Uint8ClampedArray(w * h * 4)
    for (let i = 0; i < w * h; i++) {
      const solid = i % w < w / 2
      data.set(solid ? [200, 40, 40, 255] : [0, 0, 0, 0], i * 4)
    }
    const canvas = { width: w, height: h, getContext: () => ({ getImageData: () => ({ data }) }) }
    const enc = createGifEncoder(applyExportMode(preset('gif-square'), { transparent: true }))
    await enc.start()
    await enc.addFrame(canvas as unknown as HTMLCanvasElement, 0, 0)
    await enc.addFrame(canvas as unknown as HTMLCanvasElement, 1, 1 / 15)
    const bytes = new Uint8Array(await (await enc.finish()).arrayBuffer())
    const gce: number[] = []
    for (let i = 0; i + 3 < bytes.length; i++) if (bytes[i] === 0x21 && bytes[i + 1] === 0xf9 && bytes[i + 2] === 4) gce.push(bytes[i + 3]!)
    expect(gce.length).toBeGreaterThanOrEqual(2)
    for (const packed of gce) {
      expect(packed & 1).toBe(1) // transparent colour flag
      expect((packed >> 2) & 7).toBe(2) // restore to background
    }
  })
})
