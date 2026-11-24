import fs from 'node:fs'
import * as gltfTransform from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
import type { ObjectFile } from '@zee-tool/engine'

export const DEFAULT_MAX_TRIANGLES = 500_000
export const DEFAULT_MAX_TEXTURE = 4096

export interface ImageSize {
  width: number
  height: number
}

/** Reads the pixel size from a PNG or JPEG header; null for other or truncated data. */
export function imageSize(bytes: Uint8Array): ImageSize | null {
  const b = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (b.length >= 24 && b.readUInt32BE(0) === 0x89504e47 && b.toString('latin1', 12, 16) === 'IHDR') {
    return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }
  }
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) {
        i++
        continue
      }
      const marker = b[i + 1] as number
      if (marker === 0xff) {
        i++
        continue
      }
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        i += 2
        continue
      }
      const len = b.readUInt16BE(i + 2)
      // SOF0-SOF15 except DHT (C4), JPG (C8) and DAC (CC)
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7) }
      }
      i += 2 + len
    }
  }
  return null
}

export function isTextureParam(value: unknown): value is string {
  return typeof value === 'string' && !value.startsWith('builtin:') && /\.(png|jpe?g)$/i.test(value)
}

interface GltfPrimitive {
  getIndices(): { getCount(): number } | null
  getAttribute(name: string): { getCount(): number } | null
  getMode(): number
}
interface GltfDocument {
  getRoot(): {
    listMeshes(): { listPrimitives(): GltfPrimitive[] }[]
    listTextures(): { getImage(): Uint8Array | null; getName(): string }[]
  }
}
interface GltfCore {
  NodeIO: new () => { readBinary(buf: Uint8Array): Promise<GltfDocument> }
}

/** The NodeIO-shaped subset of `@gltf-transform/core` used here (a direct dependency of the cli). */
function gltfCore(): GltfCore {
  return gltfTransform as unknown as GltfCore
}

export interface GlbStats {
  triangles: number
  /** Embedded images with their decoded size (null when the format is not PNG/JPEG). */
  images: { name: string; size: ImageSize | null }[]
}

export async function readGlbStats(file: string): Promise<GlbStats> {
  // Optimized exports use quantization and meshopt; register them so such GLBs can be read.
  await MeshoptDecoder.ready
  const io = new gltfTransform.NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
  const doc = (await io.readBinary(new Uint8Array(fs.readFileSync(file)))) as unknown as GltfDocument
  const root = doc.getRoot()
  let triangles = 0
  for (const mesh of root.listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      if (prim.getMode() !== 4) continue // TRIANGLES only
      const count = prim.getIndices()?.getCount() ?? prim.getAttribute('POSITION')?.getCount() ?? 0
      triangles += Math.floor(count / 3)
    }
  }
  const images = root.listTextures().map((t, i) => {
    const data = t.getImage()
    return { name: t.getName() || `image${i}`, size: data ? imageSize(data) : null }
  })
  return { triangles, images }
}

/** Triangles of a primitive or procedural mesh; unknown kinds count 0. */
export async function countBuiltTriangles(mesh: ObjectFile['mesh']): Promise<number> {
  const { primitiveGeometry, buildProcedural } = await import('@zee-tool/engine/mesh')
  const geometry =
    mesh.kind === 'primitive'
      ? primitiveGeometry(mesh)
      : mesh.kind === 'procedural'
        ? buildProcedural(mesh.root).geometry
        : null
  if (!geometry) return 0
  const count = geometry.index ? geometry.index.count : (geometry.getAttribute('position')?.count ?? 0)
  geometry.dispose()
  return Math.floor(count / 3)
}

/** Builds a code-modeled object (`*.model.js` source) in Node and sums its triangles. Throws on an invalid module. */
export async function countModelTriangles(source: string, module: string, params?: Record<string, number | boolean | string>): Promise<number> {
  const { loadModelFromSource } = await import('@zee-tool/engine/mesh')
  const root = await loadModelFromSource(source, { module, params })
  let triangles = 0
  root.traverse((o) => {
    if (!('isMesh' in o) || !('geometry' in o)) return
    const geometry = o.geometry as { index: { count: number } | null; getAttribute(name: string): { count: number } | undefined; dispose(): void }
    const count = geometry.index ? geometry.index.count : (geometry.getAttribute('position')?.count ?? 0)
    triangles += Math.floor(count / 3)
    geometry.dispose()
  })
  return triangles
}

// The import scan moved to the engine root (shared with the dev server); re-exported for existing callers.
export { hasModuleImports } from '@zee-tool/engine'
