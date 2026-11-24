import { describe, expect, it } from 'vitest'
import {
  VIDEO_PRESETS,
  getVideoPreset,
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
