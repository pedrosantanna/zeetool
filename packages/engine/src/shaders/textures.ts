import { DataTexture, RGBAFormat, SRGBColorSpace, type Texture, TextureLoader } from 'three'
import type { MaterialContext } from './createMaterial.js'

export function defaultLoadTexture(url: string): Promise<Texture> {
  return new TextureLoader().loadAsync(url)
}

/**
 * Loads a texture param and tracks the current ref, so repeated updates with the same ref do not reload
 * and a slow load that finished after a newer one (or after dispose) is discarded.
 */
export class TextureSlot {
  ref: string | null = null
  texture: Texture | null = null
  private token = 0
  private disposed = false

  constructor(
    private readonly key: string,
    private readonly ctx: MaterialContext,
    private readonly srgb: boolean,
  ) {}

  /** Returns `changed` when the texture object was replaced, plus any warning. */
  async set(ref: string): Promise<{ changed: boolean; warnings: string[] }> {
    if (ref === this.ref) return { changed: false, warnings: [] }
    this.ref = ref
    const token = ++this.token
    const load = this.ctx.loadTexture ?? defaultLoadTexture
    let tex: Texture | null = null
    let warning: string | null = null
    try {
      tex = await load(this.ctx.resolveTexture(ref))
      if (this.srgb) tex.colorSpace = SRGBColorSpace
    } catch (err) {
      warning = `${this.key}: could not load "${ref}" (${err instanceof Error ? err.message : String(err)})`
    }
    if (token !== this.token || this.disposed) {
      tex?.dispose()
      return { changed: false, warnings: [] }
    }
    const old = this.texture
    this.texture = tex
    if (old && old !== tex) old.dispose()
    return { changed: old !== tex, warnings: warning ? [warning] : [] }
  }

  dispose(): void {
    this.disposed = true
    this.token++
    this.texture?.dispose()
    this.texture = null
  }
}

/** 1×1 white placeholder for a texture param that failed to load (a texture node needs a texture). */
export function whiteTexture(): DataTexture {
  const tex = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, RGBAFormat)
  tex.needsUpdate = true
  return tex
}
