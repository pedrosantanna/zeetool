import { Color, Material as BaseMaterial, type Material, Mesh, SkinnedMesh, type Texture } from 'three'
import { float, texture, uniform, vec3, vertexColor } from 'three/tsl'
import type { NodeMaterial } from 'three/webgpu'
import { partOf } from '../../parts.js'
import type { AnyNode, StyleSource } from '../types.js'

/** The authored state of every material slot of `mesh` (one entry per slot of a multi-material mesh). */
export function styleSourcesOf(mesh: Mesh): StyleSource[] {
  const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
  return list.map((m, slot) => styleSource(mesh, m, slot))
}

/** The authored state of one material slot: colour, map, vertex colours, alpha, side, skinning and morphs. */
export function styleSource(mesh: Mesh, material: Material, slot = 0): StyleSource {
  const m = material as Material & { color?: unknown; map?: Texture | null; vertexColors?: boolean }
  const color = m.color instanceof Color ? m.color.clone() : new Color(0xbfbfbf)
  const map = m.map && (m.map as Texture).isTexture ? m.map : null
  const geometry = mesh.geometry
  const part = partOf(mesh, material.name)
  return {
    color,
    map,
    vertexColors: m.vertexColors === true && geometry.hasAttribute('color'),
    opacity: material.opacity,
    transparent: material.transparent,
    alphaTest: material.alphaTest,
    side: material.side,
    skinned: mesh instanceof SkinnedMesh,
    morphs: Object.keys(geometry.morphAttributes).length > 0,
    slot,
    material,
    mesh,
    part: part.key,
    tag: part.tag,
  }
}

/** Cache key of a source: slots with the same key can share one styled material. */
export function sourceKey(src: StyleSource): string {
  return [
    src.color.getHexString(),
    src.map?.uuid ?? '-',
    src.vertexColors ? 'vc' : '',
    src.side,
    src.transparent ? `t${src.opacity}` : '',
    src.alphaTest,
  ].join('|')
}

/**
 * Base colour of a source as a linear vec3 node: its colour × its map (sRGB-decoded, with the texture transform)
 * × the vertex colours. A style that tints this keeps the texture instead of dropping to a flat colour.
 */
export function sourceColorNode(src: StyleSource): AnyNode {
  let c: AnyNode = uniform(src.color.clone())
  if (src.map) c = c.mul(texture(src.map).rgb)
  if (src.vertexColors) c = c.mul(vertexColor().rgb)
  return vec3(c)
}

/** Alpha of a source: opacity × the map's alpha. */
export function sourceAlphaNode(src: StyleSource): AnyNode {
  let a: AnyNode = float(src.opacity)
  if (src.map) a = a.mul(texture(src.map).a)
  return a
}

const SOURCE_STATE_KEYS = ['side', 'transparent', 'opacity', 'alphaTest', 'depthWrite'] as const

/** Copies side, transparency, opacity, alpha test, depth write and name from the source onto a styled material. */
export function applySourceState(target: Material, src: StyleSource): void {
  target.side = src.side
  target.transparent = src.transparent
  target.opacity = src.opacity
  target.alphaTest = src.alphaTest
  target.depthWrite = src.material.depthWrite
  target.name = src.material.name
}

/**
 * `applySourceState` for a material the style just built: a state the style set itself (a value that is no longer
 * the material default: `side = DoubleSide`, `transparent = true`, `depthWrite = false`…) wins over the source's;
 * the rest follows the source.
 */
export function applySourceStateUnder(target: Material, src: StyleSource): void {
  const fresh = new BaseMaterial()
  const own = new Set<string>()
  for (const k of SOURCE_STATE_KEYS) if (target[k] !== fresh[k]) own.add(k)
  fresh.dispose()
  const t = target as unknown as Record<string, unknown>
  const state = { side: src.side, transparent: src.transparent, opacity: src.opacity, alphaTest: src.alphaTest, depthWrite: src.material.depthWrite }
  for (const k of SOURCE_STATE_KEYS) if (!own.has(k)) t[k] = state[k]
  if (target.name === '') target.name = src.material.name
}

/**
 * Styled materials shared by sources of the same key (colour, map, vertex colours, side, alpha). The source's state
 * (side, transparency, opacity, alpha test, depth write) fills what the `build` function left at the material
 * default, so a state the style sets itself wins. Owned by the
 * runtime: `dispose` frees every material it built (the sources' own materials and maps are never touched).
 */
export class StyleMaterialCache<M extends Material = NodeMaterial> {
  private readonly map = new Map<string, M>()

  constructor(private readonly build: (src: StyleSource) => M) {}

  get(src: StyleSource, extraKey = ''): M {
    const key = sourceKey(src) + extraKey
    let m = this.map.get(key)
    if (!m) {
      m = this.build(src)
      applySourceStateUnder(m, src)
      this.map.set(key, m)
    }
    return m
  }

  get size(): number {
    return this.map.size
  }

  values(): IterableIterator<M> {
    return this.map.values()
  }

  /** Disposes every cached material (on runtime dispose, or before rebuilding all of them). */
  clear(): void {
    for (const m of this.map.values()) m.dispose()
    this.map.clear()
  }
}
