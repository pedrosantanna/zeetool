import { useEffect, useState } from 'react'
import { PRESET_PARAMS, defaultObjectFile, resolveLook, type ObjectFile, type RenderPreset, type ShaderPreset } from '@zee-tool/engine'
import type { Stage } from '@zee-tool/engine/stage'
import type { StyleId } from './lookModel'

/** Preview tiles are 96 CSS px; rendered at 2x for sharp edges on retina screens. */
export const PREVIEW_SIZE = 96

const PREVIEW_PRESET: RenderPreset = {
  id: 'style-preview',
  label: 'Style preview',
  group: 'icon',
  width: PREVIEW_SIZE * 2,
  height: PREVIEW_SIZE * 2,
  format: 'png',
  transparent: true,
  supersample: 1,
}

/** Default colour of a style's preset (what "Automatic" shows). */
export function styleDefaultColor(style: StyleId): string {
  if (style === 'source') return '#bfbfbf'
  const color = PRESET_PARAMS[style as ShaderPreset].find((d) => d.key === 'color')?.default
  return typeof color === 'string' ? color : '#bfbfbf'
}

/** The sphere object a preview renders: the style's preset in `color`, with the look for illustration and plush. */
export function previewObject(style: StyleId, color: string): ObjectFile {
  const base = defaultObjectFile('style-preview', 'Style preview', { kind: 'primitive', primitive: 'sphere' })
  if (style === 'source') return base
  if (style === 'glass') {
    // Glass needs something behind it to refract: a light ground instead of transparency.
    return { ...base, materials: [{ id: 'main', preset: style, params: { color } }], look: resolveLook({ background: { color: '#e4e4e7', dark: '#3f3f46' }, outline: { enabled: false }, shadow: 'none' }) }
  }
  const file: ObjectFile = { ...base, materials: [{ id: 'main', preset: style, params: { color } }] }
  if (style === 'illustration' || style === 'plush') {
    file.look = resolveLook({ style, shadow: 'none', outline: { enabled: style === 'illustration', width: 1.5 } })
  }
  return file
}

type Listener = () => void

/**
 * ONE hidden Stage (a detached canvas) that renders a small sphere per style and colour, in order, and keeps
 * the PNGs as object URLs for the session. Where no renderer can be created (unit tests, no WebGL), it stays
 * unavailable and the tiles keep their drawn fallback.
 */
class PreviewRenderer {
  private stage: Promise<Stage | null> | null = null
  private readonly urls = new Map<string, string>()
  private readonly pending = new Set<string>()
  private readonly listeners = new Set<Listener>()
  private chain: Promise<void> = Promise.resolve()

  get(key: string): string | null {
    return this.urls.get(key) ?? null
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  private getStage(): Promise<Stage | null> {
    this.stage ??= (async () => {
      try {
        if (typeof document === 'undefined' || typeof navigator === 'undefined' || /jsdom/i.test(navigator.userAgent)) return null
        const { Stage } = await import('@zee-tool/engine/stage')
        const canvas = document.createElement('canvas')
        canvas.width = PREVIEW_PRESET.width
        canvas.height = PREVIEW_PRESET.height
        const stage = await Stage.create({ canvas })
        stage.resize(PREVIEW_PRESET.width, PREVIEW_PRESET.height)
        return stage
      } catch {
        return null
      }
    })()
    return this.stage
  }

  request(style: StyleId, color: string): void {
    const key = `${style}|${color}`
    if (this.urls.has(key) || this.pending.has(key)) return
    this.pending.add(key)
    this.chain = this.chain.then(async () => {
      try {
        const stage = await this.getStage()
        if (!stage) return
        await stage.setObject(previewObject(style, color), '/')
        const { blob } = await stage.renderImage(style === 'glass' ? { ...PREVIEW_PRESET, transparent: false } : PREVIEW_PRESET)
        this.urls.set(key, URL.createObjectURL(blob))
        for (const fn of this.listeners) fn()
      } catch {
        // A failed preview keeps the drawn fallback.
      } finally {
        this.pending.delete(key)
      }
    })
  }
}

let shared: PreviewRenderer | null = null
const renderer = () => (shared ??= new PreviewRenderer())

/** Rendered preview of `style` in `color` (`'auto'` = the style's default); null until ready or when unavailable. */
export function usePresetPreview(style: StyleId, color: string): string | null {
  const c = color === 'auto' ? styleDefaultColor(style) : color
  const key = `${style}|${c}`
  const [url, setUrl] = useState(() => renderer().get(key))
  useEffect(() => {
    const r = renderer()
    setUrl(r.get(key))
    const off = r.subscribe(() => setUrl(r.get(key)))
    r.request(style, c)
    return () => void off()
  }, [key, style, c])
  return url
}

/** Drawn sphere per style (shown until the rendered one is ready, and where there is no renderer). */
function fallbackBackground(style: StyleId, color: string): string {
  switch (style) {
    case 'toon':
    case 'illustration':
      return `radial-gradient(circle at 35% 30%, color-mix(in srgb, ${color} 70%, white) 0 40%, ${color} 40% 68%, color-mix(in srgb, ${color} 55%, black) 68%)`
    case 'glass':
      return `radial-gradient(circle at 35% 30%, rgb(255 255 255 / 0.95), color-mix(in srgb, ${color} 35%, transparent) 45%, color-mix(in srgb, ${color} 55%, rgb(20 30 60)) 100%)`
    case 'pixel':
      return `conic-gradient(from 45deg, ${color} 0 25%, color-mix(in srgb, ${color} 60%, black) 0 50%, ${color} 0 75%, color-mix(in srgb, ${color} 75%, white) 0)`
    case 'plush':
      return `radial-gradient(circle at 40% 35%, color-mix(in srgb, ${color} 80%, white), ${color} 60%, color-mix(in srgb, ${color} 80%, black) 100%)`
    default:
      return `radial-gradient(circle at 35% 30%, color-mix(in srgb, ${color} 40%, white), ${color} 45%, color-mix(in srgb, ${color} 45%, black) 100%)`
  }
}

/** A style tile's preview: the rendered sphere, or the drawn one meanwhile. */
export function PresetPreview({ style, color }: { style: StyleId; color: string }) {
  const url = usePresetPreview(style, color)
  const c = color === 'auto' ? styleDefaultColor(style) : color
  if (url) return <img src={url} alt="" draggable={false} data-preview="rendered" className="size-full object-contain" />
  return (
    <span
      aria-hidden
      data-preview="drawn"
      className="size-[60%] rounded-pill shadow-[0_6px_10px_-4px_rgb(0_0_0/0.35)]"
      style={{ background: fallbackBackground(style, c), ...(style === 'pixel' ? { borderRadius: 4, backgroundSize: '50% 50%' } : {}) }}
    />
  )
}
