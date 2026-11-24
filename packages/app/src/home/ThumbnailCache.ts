import { ZEE_HTTP_PREFIX } from '@zee-tool/engine'

export type HomeKind = 'object' | 'scene' | 'character'

export interface ThumbState {
  status: 'loading' | 'ready' | 'error'
  kind: HomeKind
  /** Cache key of the shown thumbnail (`<path-slug>-<hash8>`). */
  key?: string
  url?: string
  error?: string
}

export interface ThumbJob {
  path: string
  text: string
  kind: HomeKind
}

export interface ThumbnailDeps {
  /** Raw file text; `null` when the file does not exist. */
  readText(path: string): Promise<string | null>
  /** True when `renders/.thumbs/<key>.png` already exists. */
  hasCached(key: string): Promise<boolean>
  /** Workspace paths whose text the thumbnail also depends on (a scene's instance objects). */
  dependencies(path: string, text: string): string[]
  render(job: ThumbJob): Promise<Blob>
  save(key: string, blob: Blob): Promise<void>
}

export const THUMBS_DIR = 'renders/.thumbs'

/** `objects/hero.object.json` -> `objects-hero-object`. */
export function thumbSlug(path: string): string {
  return path
    .replace(/\.json$/, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

async function sha256Hex8(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(digest).slice(0, 4)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** Cache key: path slug plus the first 8 hex chars of SHA-256 over the file text (and any dependency texts). */
export async function thumbKey(path: string, text: string, dependencyTexts: string[] = []): Promise<string> {
  return `${thumbSlug(path)}-${await sha256Hex8([text, ...dependencyTexts].join('\0'))}`
}

export const thumbPath = (key: string): string => `${THUMBS_DIR}/${key}.png`
export const thumbUrl = (key: string): string => `${ZEE_HTTP_PREFIX}/asset/${thumbPath(key)}`

function kindOf(path: string, text: string): HomeKind {
  if (path.endsWith('.scene.json')) return 'scene'
  try {
    const json = JSON.parse(text) as { mesh?: { kind?: unknown } }
    if (json.mesh?.kind === 'character') return 'character'
  } catch {
    // invalid JSON: the render reports the error
  }
  return 'object'
}

/**
 * Renders thumbnails one at a time. `request` is idempotent per path: a request while the path
 * is queued is a no-op (the job reads the latest text when it runs), and one while it runs queues a
 * second pass. `cancel` empties the queue and silences the job in flight.
 */
export class ThumbnailQueue {
  private queue: string[] = []
  private running: string | null = null
  private rerun = new Set<string>()
  private cancelled = false

  constructor(
    private deps: ThumbnailDeps,
    private onUpdate: (path: string, state: ThumbState) => void,
  ) {}

  request(path: string): void {
    if (this.cancelled) return
    if (this.running === path) {
      this.rerun.add(path)
      return
    }
    if (this.queue.includes(path)) return
    this.queue.push(path)
    void this.drain()
  }

  cancel(): void {
    this.cancelled = true
    this.queue = []
    this.rerun.clear()
  }

  private emit(path: string, state: ThumbState): void {
    if (!this.cancelled) this.onUpdate(path, state)
  }

  private async drain(): Promise<void> {
    if (this.running !== null) return
    for (let path = this.queue.shift(); path !== undefined && !this.cancelled; path = this.queue.shift()) {
      this.running = path
      try {
        await this.run(path)
      } finally {
        this.running = null
      }
      if (this.rerun.delete(path) && !this.cancelled) this.queue.push(path)
    }
  }

  private async run(path: string): Promise<void> {
    let kind: HomeKind = path.endsWith('.scene.json') ? 'scene' : 'object'
    try {
      const text = await this.deps.readText(path)
      if (text === null) throw new Error('file not found')
      kind = kindOf(path, text)
      this.emit(path, { status: 'loading', kind })
      const depTexts = await Promise.all(this.deps.dependencies(path, text).map(async (p) => (await this.deps.readText(p)) ?? ''))
      const key = await thumbKey(path, text, depTexts)
      if (this.cancelled) return
      if (!(await this.deps.hasCached(key))) {
        const blob = await this.deps.render({ path, text, kind })
        if (this.cancelled) return
        await this.deps.save(key, blob)
      }
      this.emit(path, { status: 'ready', kind, key, url: thumbUrl(key) })
    } catch (err) {
      this.emit(path, { status: 'error', kind, error: err instanceof Error ? err.message : String(err) })
    }
  }
}
