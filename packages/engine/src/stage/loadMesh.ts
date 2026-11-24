import { Mesh, type Object3D } from 'three'
import { MeshStandardNodeMaterial } from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { primitiveGeometry } from '../mesh/primitives.js'
import { buildMannequin } from '../rig/mannequin.js'
import { buildProcedural } from '../mesh/procedural.js'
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

/**
 * Loads a mesh source. Primitives and procedural trees are built synchronously; `glb` resolves `src`
 * against `baseUrl` (its animations go to `userData.zeeClips`); `character` builds the procedural mannequin. Procedural build warnings are stored in `object.userData.zeeWarnings`.
 */
export async function loadMesh(source: MeshSource, baseUrl: string): Promise<Object3D> {
  if (source.kind === 'primitive') {
    const mesh = new Mesh(primitiveGeometry(source), new MeshStandardNodeMaterial({ color: PRIMITIVE_COLOR }))
    mesh.name = source.primitive
    return mesh
  }
  if (source.kind === 'procedural') {
    const { geometry, warnings } = buildProcedural(source.root)
    const mesh = new Mesh(geometry, new MeshStandardNodeMaterial({ color: PRIMITIVE_COLOR }))
    mesh.name = 'procedural'
    mesh.userData.zeeWarnings = warnings
    return mesh
  }
  if (source.kind === 'character') {
    const { mesh } = buildMannequin(source.style, source.params, { skin: source.skin, outfit: source.outfit })
    const flatShading = source.style === 'videogame'
    const make = (name: string, color: string) => {
      const m = new MeshStandardNodeMaterial({ color, roughness: 0.6, flatShading })
      m.name = name
      return m
    }
    // Replaces the mannequin's two unlit placeholders (group 0 = skin, group 1 = outfit).
    mesh.material = [make('zee-skin', source.skin), make('zee-outfit', source.outfit)]
    return mesh
  }
  try {
    const url = new URL(source.src, baseUrl).href
    const gltf = await new GLTFLoader().loadAsync(url)
    gltf.scene.userData.zeeClips = gltf.animations
    return gltf.scene
  } catch (err) {
    throw new MeshLoadError(source.src, err)
  }
}
