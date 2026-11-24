import {
  BoxGeometry,
  CylinderGeometry,
  type BufferGeometry,
  Mesh,
  type Object3D,
  PlaneGeometry,
  SphereGeometry,
  TorusGeometry,
} from 'three'
import { MeshStandardNodeMaterial } from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { MeshSource } from '../schema/object.js'

export class MeshLoadError extends Error {
  override readonly name = 'MeshLoadError'
  readonly src: string

  constructor(src: string, cause: unknown) {
    super(`Failed to load mesh "${src}"`, { cause })
    this.src = src
  }
}

const PRIMITIVE_COLOR = 0xbfbfbf
const DEFAULT_SIZE = [1, 1, 1] as const
const DEFAULT_SEGMENTS = 32

/**
 * Primitive `size` mapping (default [1,1,1]; `segments` default 32, used by sphere/cylinder/torus):
 * - box:      width = size[0], height = size[1], depth = size[2]
 * - sphere:   radius = size[0] / 2
 * - cylinder: radiusTop = radiusBottom = size[0] / 2, height = size[1]
 * - plane:    width = size[0], height = size[1]
 * - torus:    radius = size[0] / 2, tube = size[1] / 4
 */
function primitiveGeometry(source: Extract<MeshSource, { kind: 'primitive' }>): BufferGeometry {
  const [x, y, z] = source.size ?? DEFAULT_SIZE
  const segments = source.segments ?? DEFAULT_SEGMENTS
  switch (source.primitive) {
    case 'box':
      return new BoxGeometry(x, y, z)
    case 'sphere':
      return new SphereGeometry(x / 2, segments, Math.max(2, Math.round(segments / 2)))
    case 'cylinder':
      return new CylinderGeometry(x / 2, x / 2, y, segments)
    case 'plane':
      return new PlaneGeometry(x, y)
    case 'torus':
      return new TorusGeometry(x / 2, y / 4, Math.max(3, Math.round(segments / 2)), segments)
  }
}

/** Loads a mesh source. Primitives are built synchronously; `glb` resolves `src` against `baseUrl`. */
export async function loadMesh(source: MeshSource, baseUrl: string): Promise<Object3D> {
  if (source.kind === 'primitive') {
    const mesh = new Mesh(primitiveGeometry(source), new MeshStandardNodeMaterial({ color: PRIMITIVE_COLOR }))
    mesh.name = source.primitive
    return mesh
  }
  try {
    const url = new URL(source.src, baseUrl).href
    const gltf = await new GLTFLoader().loadAsync(url)
    return gltf.scene
  } catch (err) {
    throw new MeshLoadError(source.src, err)
  }
}
