import { type Material, Mesh, type Object3D } from 'three'
import { MeshStandardNodeMaterial } from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { primitiveGeometry } from '../mesh/primitives.js'
import { buildMannequin } from '../rig/mannequin.js'
import { buildProcedural } from '../mesh/procedural.js'
import { loadModelFromSource } from '../model/loadModel.js'
import { applyAdapt } from '../mesh/adapt.js'
import type { AdaptOp } from '../schema/adapt.js'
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
 * Replaces the plain materials of a code-modeled object with node materials in each mesh's kit colour
 * (`userData.color`), one material per colour. These become the object's own materials, so `materials: []`
 * renders every part in its palette colour.
 */
export function bindKitColors(root: Object3D): void {
  const byColor = new Map<string, MeshStandardNodeMaterial>()
  root.traverse((node) => {
    const mesh = node as Mesh
    const color: unknown = mesh.userData.color
    if (!mesh.isMesh || typeof color !== 'string') return
    let material = byColor.get(color)
    if (!material) {
      material = new MeshStandardNodeMaterial({ color, roughness: 0.8, metalness: 0 })
      material.name = `kit-${color.slice(1)}`
      byColor.set(color, material)
    }
    const old = mesh.material
    for (const m of Array.isArray(old) ? old : [old]) (m as Material).dispose()
    mesh.material = material
  })
}

/** Fetches a `*.model.js` module as text; `version` (the app's reload counter) goes in a `v` query so no cache answers. */
async function fetchModelSource(module: string, baseUrl: string, version: number | undefined): Promise<string> {
  try {
    const url = new URL(module, baseUrl)
    if (version !== undefined) url.searchParams.set('v', String(version))
    const res = await fetch(url.href, { cache: 'no-store' })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return await res.text()
  } catch (err) {
    throw new MeshLoadError(module, err)
  }
}

export interface LoadMeshOptions {
  /** `model` meshes: version of the module file (bumped when it changes on disk), sent as a `v` query. */
  modelVersion?: number
  /** The object's `adapt` ops, applied after the mesh is built and before kit colours are bound. */
  adapt?: readonly AdaptOp[]
}

/**
 * Loads a mesh source. Primitives and procedural trees are built synchronously; `glb` resolves `src`
 * against `baseUrl` (its animations go to `userData.zeeClips`); `character` builds the procedural mannequin. Procedural build warnings are stored in `object.userData.zeeWarnings`.
 * `model` fetches the module against `baseUrl` (a missing module is a `MeshLoadError`), rejects it when it has
 * imports and builds it with the kit (`ModelModuleError` for any module problem), then binds the kit colours.
 */
async function loadMeshRaw(source: MeshSource, baseUrl: string, opts: LoadMeshOptions): Promise<Object3D> {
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
  if (source.kind === 'model') {
    const text = await fetchModelSource(source.module, baseUrl, opts.modelVersion)
    return loadModelFromSource(text, { module: source.module, params: source.params })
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

/** Appends `lines` to the `userData.zeeWarnings` of `root`. */
function addWarnings(root: Object3D, lines: string[]): void {
  if (lines.length === 0) return
  const prev: unknown = root.userData.zeeWarnings
  root.userData.zeeWarnings = [...(Array.isArray(prev) ? prev : []), ...lines]
}

export async function loadMesh(source: MeshSource, baseUrl: string, opts: LoadMeshOptions = {}): Promise<Object3D> {
  const root = await loadMeshRaw(source, baseUrl, opts)
  if (opts.adapt && opts.adapt.length > 0) addWarnings(root, (await applyAdapt(root, opts.adapt)).warnings)
  if (source.kind === 'model') bindKitColors(root)
  return root
}
