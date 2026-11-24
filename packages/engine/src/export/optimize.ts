import { type Document, WebIO } from '@gltf-transform/core'

export type OptimizeLevel = 'web' | 'max'

export interface OptimizeResult {
  /** GLB bytes, or glTF JSON text bytes (UTF-8, buffers embedded as data URIs) when `asGltf`. */
  bytes: Uint8Array
  warnings: string[]
}

const MAX_TEXTURE_SIDE = 2048

/**
 * Post-processes an exported GLB with glTF-Transform.
 * `web`: prune + dedup + weld + quantize. `max`: web + EXT_meshopt_compression + textures resized to 2048.
 * The three packages below are loaded lazily so the plain export path never needs them.
 */
export async function optimizeGlb(glb: Uint8Array, level: OptimizeLevel, asGltf = false): Promise<OptimizeResult> {
  const warnings: string[] = []
  const fns = await import('@gltf-transform/functions')
  const { ALL_EXTENSIONS } = await import('@gltf-transform/extensions')

  const io = new WebIO().registerExtensions(ALL_EXTENSIONS)
  let encoder: unknown = null
  if (level === 'max') {
    const meshopt = await import('meshoptimizer')
    await meshopt.MeshoptEncoder.ready
    await meshopt.MeshoptDecoder.ready
    encoder = meshopt.MeshoptEncoder
    io.registerDependencies({ 'meshopt.encoder': meshopt.MeshoptEncoder, 'meshopt.decoder': meshopt.MeshoptDecoder })
  }

  const doc = await io.readBinary(glb)
  await doc.transform(fns.prune(), fns.dedup(), fns.weld(), fns.quantize())
  if (level === 'max') {
    const resized = await resizeTextures(doc, MAX_TEXTURE_SIDE)
    if (resized === 'unavailable') warnings.push(`Texture resize skipped: no image decoder in this environment`)
    await doc.transform(fns.meshopt({ encoder, level: 'medium' }))
  }

  if (!asGltf) return { bytes: await io.writeBinary(doc), warnings }

  const json = await io.writeJSON(doc)
  // Embed the buffer resources so the .gltf is one file.
  const resources = json.resources
  const buffers = json.json.buffers ?? []
  for (const buffer of buffers) {
    if (buffer.uri && resources[buffer.uri]) buffer.uri = `data:application/octet-stream;base64,${toBase64(resources[buffer.uri])}`
  }
  return { bytes: new TextEncoder().encode(JSON.stringify(json.json)), warnings }
}

function toBase64(bytes: Uint8Array): string {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

/** Downscales PNG/JPEG textures whose longest side exceeds `max`, in the browser (createImageBitmap + canvas). */
async function resizeTextures(doc: Document, max: number): Promise<'ok' | 'unavailable'> {
  const g = globalThis as unknown as {
    createImageBitmap?: (b: Blob) => Promise<{ width: number; height: number; close(): void }>
    OffscreenCanvas?: new (w: number, h: number) => {
      getContext(t: '2d'): { drawImage(...a: unknown[]): void } | null
      convertToBlob(o: { type: string }): Promise<Blob>
    }
  }
  const textures = doc.getRoot().listTextures()
  if (textures.length === 0) return 'ok'
  if (!g.createImageBitmap || !g.OffscreenCanvas) return 'unavailable'
  for (const texture of textures) {
    const image = texture.getImage()
    const mime = texture.getMimeType()
    if (!image || (mime !== 'image/png' && mime !== 'image/jpeg')) continue
    const bitmap = await g.createImageBitmap(new Blob([image as BlobPart], { type: mime }))
    const side = Math.max(bitmap.width, bitmap.height)
    if (side > max) {
      const scale = max / side
      const w = Math.max(1, Math.round(bitmap.width * scale))
      const h = Math.max(1, Math.round(bitmap.height * scale))
      const canvas = new g.OffscreenCanvas(w, h)
      canvas.getContext('2d')?.drawImage(bitmap, 0, 0, w, h)
      const blob = await canvas.convertToBlob({ type: mime })
      texture.setImage(new Uint8Array(await blob.arrayBuffer()))
    }
    bitmap.close()
  }
  return 'ok'
}
