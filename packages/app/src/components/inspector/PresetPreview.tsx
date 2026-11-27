import { useCallback, useEffect, useRef, useState } from 'react'
import { PRESET_PARAMS, defaultObjectFile, resolveLook, type ObjectFile, type RenderPreset, type ShaderPreset, type StyleId as CatalogStyleId } from '@zee-tool/engine'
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
 * Resolves after the page has presented `count` frames (a requestAnimationFrame each), or after a short timeout
 * where frames do not come (a hidden tab).
 */
function afterFrames(count: number): Promise<void> {
  if (typeof requestAnimationFrame === 'undefined') return Promise.resolve()
  return new Promise((resolve) => {
    let left = count
    const timer = setTimeout(resolve, 100 * count)
    const tick = () => {
      if (--left <= 0) {
        clearTimeout(timer)
        resolve()
      } else requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
}

/**
 * ONE hidden Stage (a detached canvas) that renders a small sphere per style and colour, in order, and keeps
 * the PNGs as object URLs for the session. Where no renderer can be created (unit tests, no WebGL), it stays
 * unavailable and the tiles keep their drawn fallback.
 *
 * Previews are background work sharing the main thread and the GPU with the viewport: every render waits for
 * the page to present frames first (the viewport, input and file reloads keep running between previews), and a
 * queued preview that nothing shows any more (its card unmounted, the object changed) is dropped.
 */
class PreviewRenderer {
  private stage: Promise<Stage | null> | null = null
  private readonly urls = new Map<string, string>()
  private readonly pending = new Set<string>()
  private readonly failed = new Set<string>()
  private readonly listeners = new Set<Listener>()
  /** How many mounted previews show each key (only keys queued with `onlyWhileWanted`). */
  private readonly wanted = new Map<string, number>()
  private chain: Promise<void> = Promise.resolve()

  get(key: string): string | null {
    return this.urls.get(key) ?? null
  }

  /** Marks `key` as shown until the returned function runs. */
  want(key: string): () => void {
    this.wanted.set(key, (this.wanted.get(key) ?? 0) + 1)
    let done = false
    return () => {
      if (done) return
      done = true
      const n = (this.wanted.get(key) ?? 1) - 1
      if (n > 0) this.wanted.set(key, n)
      else this.wanted.delete(key)
    }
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
    this.enqueue(`${style}|${color}`, () => previewObject(style, color), '/', style === 'glass')
  }

  /**
   * Queues one render (one at a time); `file` is built when its turn comes. A style without a runtime stays
   * unrendered. With `onlyWhileWanted`, the render is skipped (and may be queued again later) when no preview
   * `want`s the key by its turn.
   */
  enqueue(key: string, file: () => ObjectFile, baseUrl: string, opaque: boolean, requested?: CatalogStyleId, onlyWhileWanted = false): void {
    if (this.urls.has(key) || this.pending.has(key) || this.failed.has(key)) return
    this.pending.add(key)
    this.chain = this.chain.then(async () => {
      try {
        if (onlyWhileWanted && !this.wanted.has(key)) return
        await afterFrames(2)
        if (onlyWhileWanted && !this.wanted.has(key)) return
        const stage = await this.getStage()
        if (!stage) {
          this.failed.add(key)
          return
        }
        await stage.setObject(file(), baseUrl)
        if (requested && stage.styleState.active !== requested) {
          this.failed.add(key)
          return
        }
        // Shaders compile asynchronously first (the browser keeps presenting frames), so the render below does not stall the viewport.
        await stage.precompile()
        if (onlyWhileWanted && !this.wanted.has(key)) return
        const { blob } = await stage.renderImage(opaque ? { ...PREVIEW_PRESET, transparent: false } : PREVIEW_PRESET)
        this.urls.set(key, URL.createObjectURL(blob))
        for (const fn of this.listeners) fn()
      } catch {
        // A failed preview keeps the drawn fallback.
        this.failed.add(key)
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

// ---------------------------------------------------------------------------------------------
// Style thumbnails (the Visual tab's style cards): the current object, once per style
// ---------------------------------------------------------------------------------------------

/** Cheap string hash for cache keys. */
function hash(text: string): string {
  let h = 5381
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0
  return (h >>> 0).toString(36)
}

/** What a thumbnail renders: the geometry of the object (its own materials dropped, no motion) in the style; a sphere without one. */
export interface StyleThumbSource {
  file: ObjectFile | null
  baseUrl: string
}

/** Identity of the geometry a thumbnail shows (mesh, rig, deformers): a change re-renders the thumbnails. */
export function thumbSourceKey(source: StyleThumbSource): string {
  const f = source.file
  return f ? `${f.id}:${hash(JSON.stringify([f.mesh, f.rig, f.deformers, source.baseUrl]))}` : 'sphere'
}

/** The object of one style thumbnail. */
export function styleThumbObject(source: StyleThumbSource, style: CatalogStyleId): ObjectFile {
  const base = source.file ?? defaultObjectFile('style-preview', 'Style preview', { kind: 'primitive', primitive: 'sphere' })
  const { motion: _motion, ...rest } = base
  return { ...rest, materials: [], animations: [], activeAnimation: null, look: resolveLook({ style }) }
}

/** Rendered thumbnail of `style` for `source`; null until ready, and for good where it cannot render. Requests only once `enabled`. */
export function useStyleThumb(source: StyleThumbSource, style: CatalogStyleId, enabled: boolean): string | null {
  const key = `style|${thumbSourceKey(source)}|${style}`
  const [url, setUrl] = useState(() => renderer().get(key))
  const latest = useRef(source)
  latest.current = source
  useEffect(() => {
    const r = renderer()
    setUrl(r.get(key))
    const off = r.subscribe(() => setUrl(r.get(key)))
    const release = enabled ? r.want(key) : null
    if (enabled) r.enqueue(key, () => styleThumbObject(latest.current, style), latest.current.baseUrl, true, style, true)
    return () => {
      off()
      release?.()
    }
  }, [key, style, enabled])
  return url
}

/** A style card's picture: the rendered thumbnail, or a neutral sphere while it waits and where nothing can render. */
export function StyleThumb({ source, style }: { source: StyleThumbSource; style: CatalogStyleId }) {
  const [ref, visible] = useVisible()
  const url = useStyleThumb(source, style, visible)
  if (url) return <img src={url} alt="" draggable={false} data-preview="rendered" className="size-full object-contain" />
  return (
    <span ref={ref} aria-hidden data-preview="placeholder" className="grid size-full place-items-center">
      <span className="size-[56%] rounded-pill bg-[radial-gradient(circle_at_35%_30%,var(--zee-card),var(--zee-line-strong))] opacity-80" />
    </span>
  )
}

/** True once the element has scrolled into view (always true without IntersectionObserver). */
function useVisible(): [(el: HTMLElement | null) => void, boolean] {
  const [visible, setVisible] = useState(() => typeof IntersectionObserver === 'undefined')
  const observer = useRef<IntersectionObserver | null>(null)
  const ref = useCallback((el: HTMLElement | null) => {
    observer.current?.disconnect()
    observer.current = null
    if (!el || typeof IntersectionObserver === 'undefined') return
    observer.current = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        setVisible(true)
        observer.current?.disconnect()
      }
    })
    observer.current.observe(el)
  }, [])
  return [ref, visible]
}
