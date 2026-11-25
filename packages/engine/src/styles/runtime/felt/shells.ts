// Fibre shells of the felt style: one extra draw per content mesh, a child of the mesh sharing its geometry (also
// when deformers swap it), skeleton (SkinnedMesh bound like the source) and morph influences, drawn `count` times
// (instance i = shell i). Fibre length scales with the object (its content root) and is capped by the part size.
import { Box3, type Material, Mesh, type Object3D, SkinnedMesh, Sphere, Vector3 } from 'three'
import type { StyleContent, StyleSource } from '../types.js'
import type { FeltObjectScales } from './material.js'

export const FELT_SHELL_NAME = '__zee_style_extra'

export interface FeltShellSettings {
  /** Fibre length as a fraction of the object radius. */
  length: number
  /** Cap as a fraction of the part size. */
  partCap: number
  /** Shells per mesh. */
  count: number
}

interface Entry {
  src: Mesh
  shell: Mesh
  /** World radius of the content root the mesh belongs to. */
  rootRadius: number
  /** Part size in local units (median extent of the rest geometry's box). */
  partLocal: number
  geometry: unknown
}

const box = new Box3()
const size = new Vector3()

function partSizeLocal(mesh: Mesh): number {
  const g = mesh.geometry
  if (!g.boundingBox) g.computeBoundingBox()
  box.copy(g.boundingBox!)
  box.getSize(size)
  const dims = [size.x, size.y, size.z].sort((a, b) => a - b)
  return dims[1]!
}

const isShell = (o: Object3D) => o.name === FELT_SHELL_NAME
const helper = (o: Object3D) => o.name === '__zee_shell' || o.userData.zeeHelper === true

/** The meshes a felt shell can grow on under `root`. */
function contentMeshes(root: Object3D): Mesh[] {
  const out: Mesh[] = []
  root.traverse((n) => {
    if (n instanceof Mesh && !isShell(n) && !helper(n)) out.push(n)
  })
  return out
}

/**
 * Fibre length in world units: `length` × the object (root) radius, capped at `partCap` × the part size, so a small
 * part of a code-modeled prop (a label, a button) keeps a short fuzz instead of exploding.
 */
export function feltFibreLength(rootRadius: number, partSizeWorld: number, length: number, partCap: number): number {
  return Math.max(0, Math.min(length * rootRadius, partSizeWorld * partCap))
}

export class FeltShells {
  private entries: Entry[] = []
  private settings: FeltShellSettings = { length: 0.02, partCap: 0.12, count: 24 }

  constructor(
    private readonly scales: FeltObjectScales,
    /** Shell material for a source (cached by the caller). */
    private readonly shellMaterial: (src: StyleSource) => Material,
    /** The sources `materialFor` saw for a mesh, or undefined. */
    private readonly sourcesOf: (mesh: Mesh) => StyleSource[] | undefined,
    /** True when `material` is one of the runtime's surface materials (the mesh shows the style). */
    private readonly isStyled: (material: Material) => boolean,
  ) {}

  /** Test seam. */
  get shells(): Mesh[] {
    return this.entries.map((e) => e.shell)
  }

  /** Test seam: the source of each shell. */
  sourceOf(shell: Mesh): Mesh | undefined {
    return this.entries.find((e) => e.shell === shell)?.src
  }

  set(s: Partial<FeltShellSettings>): void {
    this.settings = { ...this.settings, ...s }
    for (const e of this.entries) e.shell.count = this.settings.count
  }

  /** Rebuilds the shells for new content (removes the previous ones). */
  attach(content: StyleContent): void {
    this.clear()
    for (const root of content.roots) {
      root.updateMatrixWorld(true)
      const b = new Box3().setFromObject(root)
      const radius = b.isEmpty() ? 1 : Math.max(b.getBoundingSphere(new Sphere()).radius, 1e-3)
      for (const src of contentMeshes(root)) {
        let shell: Mesh
        if (src instanceof SkinnedMesh) {
          const s = new SkinnedMesh(src.geometry)
          s.bindMode = src.bindMode
          s.bind(src.skeleton, src.bindMatrix)
          shell = s
        } else shell = new Mesh(src.geometry)
        shell.name = FELT_SHELL_NAME
        shell.userData.zeeHelper = true
        shell.userData.noShadow = true
        shell.castShadow = false
        shell.receiveShadow = true
        shell.frustumCulled = false
        shell.raycast = () => {}
        shell.visible = false
        shell.count = this.settings.count
        if (src.morphTargetInfluences) {
          shell.morphTargetInfluences = src.morphTargetInfluences
          shell.morphTargetDictionary = src.morphTargetDictionary
        }
        src.add(shell)
        this.entries.push({ src, shell, rootRadius: radius, partLocal: partSizeLocal(src), geometry: null })
      }
    }
  }

  /** Per frame: geometry (deformers), materials, visibility, per-object scales and outline ids. */
  frame(): void {
    const { length, partCap, count } = this.settings
    for (const e of this.entries) {
      const { src, shell } = e
      if (shell.geometry !== src.geometry) shell.geometry = src.geometry
      if (e.geometry !== src.geometry) {
        e.geometry = src.geometry
        e.partLocal = partSizeLocal(src)
      }
      if (src.morphTargetInfluences && shell.morphTargetInfluences !== src.morphTargetInfluences) {
        shell.morphTargetInfluences = src.morphTargetInfluences
        shell.morphTargetDictionary = src.morphTargetDictionary
      }
      const sources = this.sourcesOf(src)
      const current = Array.isArray(src.material) ? src.material : [src.material]
      const styled = sources !== undefined && current.every((m) => this.isStyled(m))
      const opaque = sources?.every((s) => !s.transparent || s.opacity >= 0.99) ?? false
      const ws = Math.max(src.matrixWorld.getMaxScaleOnAxis(), 1e-6)
      const lengthWorld = feltFibreLength(e.rootRadius, e.partLocal * ws, length, partCap)
      const scale = { toRadius: ws / e.rootRadius, length: lengthWorld / ws }
      this.scales.set(src, scale)
      this.scales.set(shell, scale)
      const visible = styled && opaque && count > 0 && lengthWorld > e.rootRadius * 1e-3
      shell.visible = visible
      if (!visible) continue
      if (Array.isArray(src.material)) {
        const mats = sources!.map((s) => this.shellMaterial(s))
        const prev = shell.material as Material[]
        if (!Array.isArray(prev) || prev.length !== mats.length || prev.some((m, i) => m !== mats[i])) shell.material = mats
      } else {
        const m = this.shellMaterial(sources![0]!)
        if (shell.material !== m) shell.material = m
      }
      shell.count = count
      const id = src.userData.zeeOutlineId
      if (typeof id === 'number') shell.userData.zeeOutlineId = id
    }
  }

  clear(): void {
    for (const e of this.entries) e.shell.removeFromParent()
    this.entries = []
  }
}
