import { describe, expect, it } from 'vitest'
import {
  EXPORT_CAMERAS,
  EXPORT_DURATIONS,
  EXPORT_FPS,
  EXPORT_QUALITIES,
  QUALITY_SUPERSAMPLE,
  STAGE_PROPORTIONS,
  VIDEO_PRESETS,
  applyExportMode,
  exportModeFromQuery,
  exportModeProblems,
  exportModeToQuery,
  getVideoPreset,
  turntableAngle,
  videoSupersample,
  videoFileName,
  videoMimeType,
  type VideoPreset,
} from '../src/render/videoPresets.js'

describe('VIDEO_PRESETS', () => {
  it('lists ten presets with unique ids in order', () => {
    expect(VIDEO_PRESETS.map((p) => p.id)).toEqual([
      'reel',
      'square-video',
      'x-video',
      'hd-30',
      'hd-60',
      'uhd-30',
      'master-60',
      'webm-hd',
      'gif-square',
      'gif-wide',
    ])
    expect(new Set(VIDEO_PRESETS.map((p) => p.id)).size).toBe(10)
  })

  it('matches the preset table', () => {
    const row = (p: VideoPreset) => [p.label, p.group, p.width, p.height, p.fps, p.container, p.codec, p.bitrateMbps]
    expect(VIDEO_PRESETS.map(row)).toEqual([
      ['Reel / Story', 'social', 1080, 1920, 30, 'mp4', 'avc', 12],
      ['Square video', 'social', 1080, 1080, 30, 'mp4', 'avc', 10],
      ['X video', 'social', 1280, 720, 30, 'mp4', 'avc', 8],
      ['HD 1080p30', 'screen', 1920, 1080, 30, 'mp4', 'avc', 16],
      ['HD 1080p60', 'screen', 1920, 1080, 60, 'mp4', 'avc', 24],
      ['UHD 4K30', 'screen', 3840, 2160, 30, 'mp4', 'avc', 45],
      ['Master 1080p60 (high bitrate)', 'master', 1920, 1080, 60, 'mp4', 'avc', 50],
      ['WebM 1080p30', 'screen', 1920, 1080, 30, 'webm', 'vp9', 12],
      ['GIF square', 'gif', 600, 600, 15, 'gif', null, null],
      ['GIF wide', 'gif', 800, 450, 15, 'gif', null, null],
    ])
  })

  it('pairs containers with codecs consistently', () => {
    for (const p of VIDEO_PRESETS) {
      if (p.container === 'mp4') expect(p.codec).toBe('avc')
      if (p.container === 'webm') expect(p.codec).toBe('vp9')
      if (p.container === 'gif') {
        expect(p.codec).toBeNull()
        expect(p.bitrateMbps).toBeNull()
        expect(p.maxColors).toBe(256)
      } else {
        expect(p.bitrateMbps).toBeGreaterThan(0)
        expect(p.maxColors).toBeUndefined()
      }
      // H.264 and VP9 encoders require even dimensions.
      expect(p.width % 2).toBe(0)
      expect(p.height % 2).toBe(0)
    }
  })
})

describe('getVideoPreset', () => {
  it('finds a preset by id', () => {
    expect(getVideoPreset('webm-hd')).toMatchObject({ id: 'webm-hd', container: 'webm', codec: 'vp9' })
  })
  it('returns undefined for unknown ids', () => {
    expect(getVideoPreset('nope')).toBeUndefined()
  })
  it('returns a copy that cannot mutate the built-in presets', () => {
    const p = getVideoPreset('hd-30')!
    p.width = 16
    expect(getVideoPreset('hd-30')!.width).toBe(1920)
  })
})

describe('videoFileName / videoMimeType', () => {
  it('names files <scene>-<preset>.<container>', () => {
    expect(videoFileName('intro', 'reel', 'mp4')).toBe('intro-reel.mp4')
    expect(videoFileName('intro', 'webm-hd', 'webm')).toBe('intro-webm-hd.webm')
    expect(videoFileName('intro', 'gif-square', 'gif')).toBe('intro-gif-square.gif')
  })
  it('maps containers to mime types', () => {
    expect(videoMimeType('mp4')).toBe('video/mp4')
    expect(videoMimeType('webm')).toBe('video/webm')
    expect(videoMimeType('gif')).toBe('image/gif')
  })
})

describe('export modes', () => {
  const base = () => getVideoPreset('gif-square')!
  const mp4 = () => getVideoPreset('square-video')!

  it('lists the choices of the Export tab', () => {
    expect(EXPORT_DURATIONS).toEqual([3, 5, 10])
    expect(EXPORT_CAMERAS).toEqual(['static', 'turntable'])
    expect(EXPORT_FPS).toEqual([30, 60])
    expect(EXPORT_QUALITIES).toEqual(['normal', 'high', 'max'])
    expect(QUALITY_SUPERSAMPLE).toEqual({ normal: 1, high: 2, max: 4 })
    expect(STAGE_PROPORTIONS).toEqual(['1:1', '4:5', '9:16', '16:9'])
  })

  it('sizes proportions from the short side (1080 video, 480 GIF), even sides', () => {
    const size = (p: VideoPreset) => [p.width, p.height]
    expect(size(applyExportMode(mp4(), { proportion: '1:1' }))).toEqual([1080, 1080])
    expect(size(applyExportMode(mp4(), { proportion: '4:5' }))).toEqual([1080, 1350])
    expect(size(applyExportMode(mp4(), { proportion: '9:16' }))).toEqual([1080, 1920])
    expect(size(applyExportMode(mp4(), { proportion: '16:9' }))).toEqual([1920, 1080])
    expect(size(applyExportMode(base(), { proportion: '16:9' }))).toEqual([854, 480])
    expect(size(applyExportMode(base(), { proportion: '4:5' }))).toEqual([480, 600])
  })

  it('applies duration, camera, fps, quality and transparency without touching the built-in preset', () => {
    const p = applyExportMode(base(), { duration: 10, camera: 'turntable', fps: 60, quality: 'high', transparent: true })
    expect(p).toMatchObject({ duration: 10, camera: 'turntable', fps: 60, supersample: 2, transparent: true, width: 600, height: 600 })
    expect(getVideoPreset('gif-square')).not.toHaveProperty('duration')
    expect(applyExportMode(base(), {})).toEqual(base())
  })

  it('reports bad values and a transparent MP4', () => {
    expect(exportModeProblems(base(), { duration: 7 as never })).toHaveLength(1)
    expect(exportModeProblems(base(), { camera: 'spin' as never, fps: 24 as never, quality: 'ultra' as never, proportion: '3:2' as never })).toHaveLength(4)
    expect(exportModeProblems(mp4(), { transparent: true })).toEqual(['MP4 (H.264) cannot be transparent; use a WebM or GIF preset'])
    expect(exportModeProblems(getVideoPreset('webm-hd')!, { transparent: true })).toEqual([])
    expect(() => applyExportMode(mp4(), { transparent: true })).toThrow(/cannot be transparent/)
  })

  it('round-trips through the render page query', () => {
    const mode = { duration: 5, camera: 'turntable', fps: 30, quality: 'max', proportion: '9:16', transparent: true } as const
    const q = new URLSearchParams(exportModeToQuery(mode))
    expect(q.get('orbit')).toBe('turntable')
    expect(exportModeFromQuery((k) => q.get(k))).toEqual(mode)
    expect(exportModeFromQuery(() => null)).toEqual({})
  })

  it('turntable angle: 0 at the start, 360 at the duration', () => {
    expect(turntableAngle(0, 5)).toBe(0)
    expect(turntableAngle(2.5, 5)).toBe(180)
    expect(turntableAngle(5, 5)).toBe(360)
  })

  it('caps the video supersample at the maximum render dimension', () => {
    expect(videoSupersample({ width: 1920, height: 1080, supersample: 4 })).toBe(4)
    expect(videoSupersample({ width: 3840, height: 2160, supersample: 4 })).toBe(2)
    expect(videoSupersample({ width: 1920, height: 1080 })).toBe(1)
  })
})
