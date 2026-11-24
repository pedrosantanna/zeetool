// Node-safe video preset data (no runtime imports): shared by the app's render dialog and the CLI.

export type VideoContainer = 'mp4' | 'webm' | 'gif'
export type VideoCodec = 'avc' | 'vp9'
export type VideoPresetGroup = 'social' | 'screen' | 'master' | 'gif'
export type VideoFps = 12 | 15 | 24 | 30 | 60

export interface VideoPreset {
  id: string
  label: string
  group: VideoPresetGroup
  width: number
  height: number
  fps: VideoFps
  container: VideoContainer
  /** `null` for GIF. */
  codec: VideoCodec | null
  /** Target bitrate in megabits per second; `null` for GIF. */
  bitrateMbps: number | null
  /** GIF only: palette size per frame. */
  maxColors?: number
}

export const VIDEO_PRESETS: readonly VideoPreset[] = [
  { id: 'reel', label: 'Reel / Story', group: 'social', width: 1080, height: 1920, fps: 30, container: 'mp4', codec: 'avc', bitrateMbps: 12 },
  { id: 'square-video', label: 'Square video', group: 'social', width: 1080, height: 1080, fps: 30, container: 'mp4', codec: 'avc', bitrateMbps: 10 },
  { id: 'x-video', label: 'X video', group: 'social', width: 1280, height: 720, fps: 30, container: 'mp4', codec: 'avc', bitrateMbps: 8 },
  { id: 'hd-30', label: 'HD 1080p30', group: 'screen', width: 1920, height: 1080, fps: 30, container: 'mp4', codec: 'avc', bitrateMbps: 16 },
  { id: 'hd-60', label: 'HD 1080p60', group: 'screen', width: 1920, height: 1080, fps: 60, container: 'mp4', codec: 'avc', bitrateMbps: 24 },
  { id: 'uhd-30', label: 'UHD 4K30', group: 'screen', width: 3840, height: 2160, fps: 30, container: 'mp4', codec: 'avc', bitrateMbps: 45 },
  { id: 'master-60', label: 'Master 1080p60 (high bitrate)', group: 'master', width: 1920, height: 1080, fps: 60, container: 'mp4', codec: 'avc', bitrateMbps: 50 },
  { id: 'webm-hd', label: 'WebM 1080p30', group: 'screen', width: 1920, height: 1080, fps: 30, container: 'webm', codec: 'vp9', bitrateMbps: 12 },
  { id: 'gif-square', label: 'GIF square', group: 'gif', width: 600, height: 600, fps: 15, container: 'gif', codec: null, bitrateMbps: null, maxColors: 256 },
  { id: 'gif-wide', label: 'GIF wide', group: 'gif', width: 800, height: 450, fps: 15, container: 'gif', codec: null, bitrateMbps: null, maxColors: 256 },
]

/** Returns a fresh shallow copy so callers cannot mutate the built-in presets. */
export function getVideoPreset(id: string): VideoPreset | undefined {
  const found = VIDEO_PRESETS.find((p) => p.id === id)
  return found ? { ...found } : undefined
}

export function videoFileName(sceneId: string, presetId: string, container: VideoContainer): string {
  return `${sceneId}-${presetId}.${container}`
}

export function videoMimeType(container: VideoContainer): string {
  switch (container) {
    case 'mp4':
      return 'video/mp4'
    case 'webm':
      return 'video/webm'
    case 'gif':
      return 'image/gif'
  }
}
