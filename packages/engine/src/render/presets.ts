export type ImageFormat = 'png' | 'webp' | 'jpg'
export type RenderPresetGroup = 'social' | 'screen' | 'icon'

export interface RenderPreset {
  id: string
  label: string
  group: RenderPresetGroup
  width: number
  height: number
  format: ImageFormat
  quality?: number
  transparent: boolean
  supersample: 1 | 2 | 4
}

export const MAX_RENDER_DIMENSION = 8192

const MIN_RENDER_DIMENSION = 16

export const RENDER_PRESETS: readonly RenderPreset[] = [
  { id: 'instagram-post', label: 'Instagram post', group: 'social', width: 1080, height: 1080, format: 'png', transparent: false, supersample: 2 },
  { id: 'instagram-portrait', label: 'Instagram portrait', group: 'social', width: 1080, height: 1350, format: 'png', transparent: false, supersample: 2 },
  { id: 'instagram-story', label: 'Instagram story', group: 'social', width: 1080, height: 1920, format: 'png', transparent: false, supersample: 2 },
  { id: 'x-post', label: 'X post', group: 'social', width: 1600, height: 900, format: 'png', transparent: false, supersample: 2 },
  { id: 'linkedin-post', label: 'LinkedIn post', group: 'social', width: 1200, height: 627, format: 'png', transparent: false, supersample: 2 },
  { id: 'hd', label: 'HD 1080p', group: 'screen', width: 1920, height: 1080, format: 'png', transparent: false, supersample: 2 },
  { id: 'uhd', label: 'UHD 4K', group: 'screen', width: 3840, height: 2160, format: 'png', transparent: false, supersample: 2 },
  { id: 'appstore-6.9', label: 'App Store 6.9″', group: 'screen', width: 1320, height: 2868, format: 'png', transparent: false, supersample: 2 },
  { id: 'app-icon', label: 'App icon', group: 'icon', width: 1024, height: 1024, format: 'png', transparent: true, supersample: 4 },
  { id: 'sticker', label: 'Sticker', group: 'icon', width: 512, height: 512, format: 'webp', quality: 0.92, transparent: true, supersample: 4 },
]

/** Returns a fresh shallow copy so callers cannot mutate the built-in presets. */
export function getRenderPreset(id: string): RenderPreset | undefined {
  const found = RENDER_PRESETS.find((p) => p.id === id)
  return found ? { ...found } : undefined
}

function isDimension(v: number): boolean {
  return Number.isInteger(v) && v >= MIN_RENDER_DIMENSION && v <= MAX_RENDER_DIMENSION
}

/** Returns human-readable problems; an empty array means the preset is valid. */
export function validateRenderPreset(p: RenderPreset): string[] {
  const problems: string[] = []
  if (!isDimension(p.width)) problems.push(`width must be an integer between ${MIN_RENDER_DIMENSION} and ${MAX_RENDER_DIMENSION}`)
  if (!isDimension(p.height)) problems.push(`height must be an integer between ${MIN_RENDER_DIMENSION} and ${MAX_RENDER_DIMENSION}`)
  if (p.format === 'jpg' && p.transparent) problems.push('jpg cannot be transparent')
  if (p.quality !== undefined && !(p.quality >= 0 && p.quality <= 1)) problems.push('quality must be between 0 and 1')
  if (p.supersample !== 1 && p.supersample !== 2 && p.supersample !== 4) problems.push('supersample must be 1, 2 or 4')
  return problems
}

/** Largest of 4, 2, 1 that does not exceed the preset's supersample and keeps the render within MAX_RENDER_DIMENSION. */
export function effectiveSupersample(p: Pick<RenderPreset, 'width' | 'height' | 'supersample'>): 1 | 2 | 4 {
  const longest = Math.max(p.width, p.height)
  for (const s of [4, 2, 1] as const) {
    if (s <= p.supersample && longest * s <= MAX_RENDER_DIMENSION) return s
  }
  return 1
}

export function renderFileName(objectId: string, presetId: string, format: ImageFormat): string {
  return `${objectId}-${presetId}.${format}`
}

export function imageMimeType(format: ImageFormat): string {
  switch (format) {
    case 'png':
      return 'image/png'
    case 'webp':
      return 'image/webp'
    case 'jpg':
      return 'image/jpeg'
  }
}
