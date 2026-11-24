import { Mesh, type Object3D } from 'three'
import { MeshStandardNodeMaterial } from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { primitiveGeometry } from '../mesh/primitives.js'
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
