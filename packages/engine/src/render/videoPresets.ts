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
  /** Seconds rendered; overrides the scene timeline duration (objects: default `DEFAULT_OBJECT_VIDEO_SECONDS`). */
  duration?: number
  /** `turntable` orbits the camera 360° around its target over the duration; default `static`. */
  camera?: ExportCamera
  /** Frames render at width × height × supersample and are downscaled; default 1. */
  supersample?: 1 | 2 | 4
  /** No background (WebM VP9 with alpha, GIF with 1-bit transparency); MP4 cannot be transparent. */
  transparent?: boolean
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

// -------------------------------------------------------------------------------------------
// Export modes: the choices of the Export tab and the `zee-tool render` flags, applied on top of a preset.
// -------------------------------------------------------------------------------------------

export const EXPORT_DURATIONS = [3, 5, 10] as const
export type ExportDuration = (typeof EXPORT_DURATIONS)[number]
export const EXPORT_CAMERAS = ['static', 'turntable'] as const
export type ExportCamera = (typeof EXPORT_CAMERAS)[number]
export const EXPORT_FPS = [30, 60] as const
export type ExportFps = (typeof EXPORT_FPS)[number]
export const EXPORT_QUALITIES = ['normal', 'high', 'max'] as const
export type ExportQuality = (typeof EXPORT_QUALITIES)[number]
/** Supersample of each quality. */
export const QUALITY_SUPERSAMPLE: Readonly<Record<ExportQuality, 1 | 2 | 4>> = Object.freeze({ normal: 1, high: 2, max: 4 })
export const STAGE_PROPORTIONS = ['1:1', '4:5', '9:16', '16:9'] as const
export type StageProportion = (typeof STAGE_PROPORTIONS)[number]

/** Seconds an object video lasts when neither the preset nor the mode sets a duration. */
export const DEFAULT_OBJECT_VIDEO_SECONDS = 5

/** Short side in pixels of the frames for a proportion: 1080 for video, 480 for GIF. */
export const PROPORTION_SHORT_SIDE: Readonly<Record<'video' | 'gif', number>> = Object.freeze({ video: 1080, gif: 480 })

/** Every field optional: what is left out keeps the preset's value. */
export interface ExportMode {
  duration?: ExportDuration
  camera?: ExportCamera
  fps?: ExportFps
  quality?: ExportQuality
  proportion?: StageProportion
  transparent?: boolean
}

export const isExportDuration = (v: unknown): v is ExportDuration => (EXPORT_DURATIONS as readonly unknown[]).includes(v)
export const isExportCamera = (v: unknown): v is ExportCamera => (EXPORT_CAMERAS as readonly unknown[]).includes(v)
export const isExportFps = (v: unknown): v is ExportFps => (EXPORT_FPS as readonly unknown[]).includes(v)
export const isExportQuality = (v: unknown): v is ExportQuality => (EXPORT_QUALITIES as readonly unknown[]).includes(v)
export const isStageProportion = (v: unknown): v is StageProportion => (STAGE_PROPORTIONS as readonly unknown[]).includes(v)

const even = (n: number) => 2 * Math.round(n / 2)

/** Frame size of a proportion (`w:h`) with the given short side; both sides even (video encoders need it). */
export function proportionSize(proportion: StageProportion, shortSide: number): { width: number; height: number } {
  const [w, h] = proportion.split(':').map(Number) as [number, number]
  return w <= h ? { width: even(shortSide), height: even((shortSide * h) / w) } : { width: even((shortSide * w) / h), height: even(shortSide) }
}

/** Problems with a mode for a preset; empty means `applyExportMode` gives a renderable preset. */
export function exportModeProblems(preset: VideoPreset, mode: ExportMode): string[] {
  const problems: string[] = []
  if (mode.duration !== undefined && !isExportDuration(mode.duration)) problems.push(`duration must be one of ${EXPORT_DURATIONS.join(', ')} seconds`)
  if (mode.camera !== undefined && !isExportCamera(mode.camera)) problems.push(`camera must be ${EXPORT_CAMERAS.join(' or ')}`)
  if (mode.fps !== undefined && !isExportFps(mode.fps)) problems.push(`fps must be ${EXPORT_FPS.join(' or ')}`)
  if (mode.quality !== undefined && !isExportQuality(mode.quality)) problems.push(`quality must be ${EXPORT_QUALITIES.join(', ')}`)
  if (mode.proportion !== undefined && !isStageProportion(mode.proportion)) problems.push(`proportion must be ${STAGE_PROPORTIONS.join(', ')}`)
  if ((mode.transparent ?? preset.transparent) === true && preset.container === 'mp4') {
    problems.push('MP4 (H.264) cannot be transparent; use a WebM or GIF preset')
  }
  return problems
}

/**
 * The preset with the mode applied: duration, camera, fps, supersample from the quality, frame size from the
 * proportion (short side 1080 for video, 480 for GIF), transparency. Throws on `exportModeProblems`.
 */
export function applyExportMode(preset: VideoPreset, mode: ExportMode): VideoPreset {
  const problems = exportModeProblems(preset, mode)
  if (problems.length > 0) throw new Error(problems.join('; '))
  const out: VideoPreset = { ...preset }
  if (mode.duration !== undefined) out.duration = mode.duration
  if (mode.camera !== undefined) out.camera = mode.camera
  if (mode.fps !== undefined) out.fps = mode.fps
  if (mode.quality !== undefined) out.supersample = QUALITY_SUPERSAMPLE[mode.quality]
  if (mode.transparent !== undefined) out.transparent = mode.transparent
  if (mode.proportion !== undefined) {
    const size = proportionSize(mode.proportion, PROPORTION_SHORT_SIDE[preset.container === 'gif' ? 'gif' : 'video'])
    out.width = size.width
    out.height = size.height
  }
  return out
}

/** Camera orbit in degrees at time `t` of a turntable lasting `duration` s: 0 at the start, 360 one frame after the last. */
export function turntableAngle(t: number, duration: number): number {
  return duration > 0 ? (360 * t) / duration : 0
}

/** Largest supersample not above `requested` that keeps the backing canvas within `maxDimension`. */
export function videoSupersample(preset: Pick<VideoPreset, 'width' | 'height' | 'supersample'>, maxDimension = 8192): 1 | 2 | 4 {
  const requested = preset.supersample ?? 1
  const longest = Math.max(preset.width, preset.height)
  for (const s of [4, 2, 1] as const) if (s <= requested && longest * s <= maxDimension) return s
  return 1
}

/** Query keys of an export mode on the headless render page (`?render=…&preset=…&duration=5&orbit=turntable…`). */
export const EXPORT_MODE_QUERY = {
  duration: 'duration',
  camera: 'orbit',
  fps: 'fps',
  quality: 'quality',
  proportion: 'proportion',
  transparent: 'transparent',
} as const satisfies Record<keyof ExportMode, string>

/** Query parameters for a mode (only the fields that are set). */
export function exportModeToQuery(mode: ExportMode): Record<string, string> {
  const out: Record<string, string> = {}
  for (const key of Object.keys(EXPORT_MODE_QUERY) as (keyof ExportMode)[]) {
    const v = mode[key]
    if (v !== undefined) out[EXPORT_MODE_QUERY[key]] = typeof v === 'boolean' ? (v ? '1' : '0') : String(v)
  }
  return out
}

/** Reads a mode back from query parameters; values are not validated here (see `exportModeProblems`). */
export function exportModeFromQuery(get: (key: string) => string | null): ExportMode {
  const mode: Record<string, unknown> = {}
  const num = (k: string) => {
    const v = get(k)
    return v === null ? undefined : Number(v)
  }
  const str = (k: string) => get(k) ?? undefined
  const duration = num(EXPORT_MODE_QUERY.duration)
  if (duration !== undefined) mode.duration = duration
  const camera = str(EXPORT_MODE_QUERY.camera)
  if (camera !== undefined) mode.camera = camera
  const fps = num(EXPORT_MODE_QUERY.fps)
  if (fps !== undefined) mode.fps = fps
  const quality = str(EXPORT_MODE_QUERY.quality)
  if (quality !== undefined) mode.quality = quality
  const proportion = str(EXPORT_MODE_QUERY.proportion)
  if (proportion !== undefined) mode.proportion = proportion
  const transparent = get(EXPORT_MODE_QUERY.transparent)
  if (transparent !== null) mode.transparent = transparent === '1' || transparent === 'true'
  return mode as ExportMode
}
