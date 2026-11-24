import {
  type AnimationClip,
  Color,
  type Material,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  type Object3D,
  SkinnedMesh,
  type Texture,
} from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { OBJExporter } from 'three/addons/exporters/OBJExporter.js'
import { PLYExporter } from 'three/addons/exporters/PLYExporter.js'
import { STLExporter } from 'three/addons/exporters/STLExporter.js'
import { USDZExporter } from 'three/addons/exporters/USDZExporter.js'
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js'
import { ANIMATION_UNSUPPORTED, type ExportFormat, exportFormatInfo, USDZ_STATIC_WARNING } from './formats.js'
import { optimizeGlb } from './optimize.js'

export interface ExportOptions {
  optimize: 'none' | 'web' | 'max'
  animations?: AnimationClip[]
  /** STL/PLY only (default true). GLB is always binary, glTF always JSON. */
  binary?: boolean
  /** Keep lights in glTF output (default false). */
  includeLights?: boolean
}

export interface ExportResult {
  blob: Blob
  warnings: string[]
}

const SHELL_NAME = '__zee_shell'
const LIGHTS_NAME = '__zee_lights'

function isHelper(node: Object3D, includeLights: boolean): boolean {
  const n = node as Object3D & Record<string, unknown>
  if (node.name === SHELL_NAME || node.name === LIGHTS_NAME) return true
  if (node.userData.zeeHelper === true) return true
  if (n.isCamera === true) return true
  if (n.isLight === true && !includeLights) return true
  if (node.type.endsWith('Helper')) return true // GridHelper, AxesHelper, BoxHelper...
  if (n.isTransformControls === true || node.constructor.name.startsWith('TransformControls')) return true
  if (node.type.startsWith('TransformControls')) return true
  return false
}

/** Preset hint for a node material, from `userData.zeePreset` or the node material class. */
function presetHint(material: Material): string | undefined {
  const preset = material.userData?.zeePreset
  if (typeof preset === 'string') return preset
  switch (material.type) {
    case 'MeshToonNodeMaterial':
    case 'MeshToonMaterial':
      return 'toon'
    case 'MeshBasicNodeMaterial':
    case 'MeshBasicMaterial':
      return 'basic'
    case 'MeshPhysicalNodeMaterial':
      return 'physical'
    default:
      return undefined
  }
}

function asColor(value: unknown): Color | undefined {
  if (value instanceof Color) return value.clone()
  if (typeof value === 'string' || typeof value === 'number') {
    try {
      return new Color(value as never)
    } catch {
      return undefined
    }
  }
  return undefined
}

function asNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

/** Value held by a uniform-like node (`colorNode.value`) when the build exposed one. */
function nodeValue(material: Material, key: string): unknown {
  const node = (material as unknown as Record<string, { value?: unknown } | null | undefined>)[key]
  return node && typeof node === 'object' ? node.value : undefined
}

/**
 * Plain `MeshStandardMaterial` / `MeshPhysicalMaterial` equivalent used only for serialization.
 * Values come from `userData.zeeParams`, then uniform values behind the node slots, then the
 * material's own standard properties.
 */
export function toExportMaterial(source: Material): Material {
  const params = (source.userData?.zeeParams ?? {}) as Record<string, unknown>
  const any = source as unknown as Record<string, unknown>
  const hint = presetHint(source)

  const color = asColor(params.color) ?? asColor(nodeValue(source, 'colorNode')) ?? asColor(any.color) ?? new Color(0xbfbfbf)
  const emissive = asColor(params.emissive) ?? asColor(nodeValue(source, 'emissiveNode')) ?? asColor(any.emissive)
  const flat = hint === 'toon' || hint === 'clay' || hint === 'pixel' || hint === 'matcap' || hint === 'basic'

  let roughness = asNumber(params.roughness) ?? asNumber(nodeValue(source, 'roughnessNode')) ?? asNumber(any.roughness) ?? 1
  let metalness = asNumber(params.metalness) ?? asNumber(nodeValue(source, 'metalnessNode')) ?? asNumber(any.metalness) ?? 0
  if (flat) {
    roughness = 1
    metalness = 0
  }

  const transmission =
    asNumber(params.transmission) ?? asNumber(nodeValue(source, 'transmissionNode')) ?? asNumber(any.transmission) ?? 0
  const isGlass = hint === 'glass' || transmission > 0

  let out: MeshStandardMaterial
  if (isGlass) {
    const glass = new MeshPhysicalMaterial()
    glass.transmission = transmission
    glass.ior = asNumber(params.ior) ?? asNumber(nodeValue(source, 'iorNode')) ?? asNumber(any.ior) ?? 1.5
    glass.thickness = asNumber(params.thickness) ?? asNumber(nodeValue(source, 'thicknessNode')) ?? asNumber(any.thickness) ?? 0
    out = glass
  } else {
    out = new MeshStandardMaterial()
  }
  out.name = source.name
  out.color.copy(color)
  out.roughness = roughness
  out.metalness = metalness
  if (emissive && !flat) {
    const intensity = asNumber(params.emissiveIntensity)
    if (intensity === undefined) out.emissive.copy(emissive)
    else if (intensity > 0) {
      out.emissive.copy(emissive)
      out.emissiveIntensity = intensity
    }
  }
  out.opacity = asNumber(any.opacity) ?? 1
  out.transparent = source.transparent === true && !isGlass
  out.side = source.side
  // Classic maps survive; node materials carry none of these properties.
  const map = any.map as Texture | null | undefined
  if (map && !flat) out.map = map
  const normalMap = any.normalMap as Texture | null | undefined
  if (normalMap && !flat) out.normalMap = normalMap
  return out
}

function hasSkin(root: Object3D): boolean {
  let found = false
  root.traverse((n) => {
    if (n instanceof SkinnedMesh) found = true
  })
  return found
}

function isPlainObject(v: object): boolean {
  const proto = Object.getPrototypeOf(v)
  return proto === Object.prototype || proto === null
}

/**
 * The plain-JSON part of a `userData` value: strings, booleans, finite numbers, null, arrays and plain objects of
 * those. Functions, class instances (Object3D refs, vectors, clips, materials), non-finite numbers and cycles are
 * dropped, so GLB `extras` never carry scene-graph references (code-modeled objects keep some in `userData`).
 */
export function plainUserData(value: unknown): Record<string, unknown> {
  const seen = new Set<object>()
  const plain = (v: unknown): unknown => {
    if (v === null || typeof v === 'string' || typeof v === 'boolean') return v
    if (typeof v === 'number') return Number.isFinite(v) ? v : undefined
    if (typeof v !== 'object' || seen.has(v)) return undefined
    if (Array.isArray(v)) {
      seen.add(v)
      const out = v.map(plain).filter((x) => x !== undefined)
      seen.delete(v)
      return out
    }
    if (!isPlainObject(v)) return undefined
    seen.add(v)
    const out: Record<string, unknown> = {}
    for (const [k, x] of Object.entries(v)) {
      const p = plain(x)
      if (p !== undefined) out[k] = p
    }
    seen.delete(v)
    return out
  }
  const out = typeof value === 'object' && value !== null && !Array.isArray(value) ? plain(value) : undefined
  return (out as Record<string, unknown> | undefined) ?? {}
}

/**
 * Clone of `root` without helpers, with every mesh material replaced by an export-only PBR copy and every
 * `userData` reduced to plain JSON (`plainUserData`). The live userData is swapped out only while cloning,
 * because `Object3D.copy` deep-copies userData through JSON.
 */
function prepare(root: Object3D, opts: ExportOptions): { clone: Object3D; skinned: boolean } {
  const saved: [Object3D, Record<string, unknown>][] = []
  root.traverse((node) => {
    saved.push([node, node.userData])
    node.userData = plainUserData(node.userData)
  })
  let clone: Object3D
  try {
    clone = cloneSkinned(root)
  } finally {
    for (const [node, data] of saved) node.userData = data
  }
  const doomed: Object3D[] = []
  const cache = new Map<Material, Material>()
  const convert = (m: Material): Material => {
    let c = cache.get(m)
    if (!c) {
      c = toExportMaterial(m)
      cache.set(m, c)
    }
    return c
  }
  const visit = (node: Object3D): void => {
    if (node !== clone && isHelper(node, opts.includeLights === true)) {
      doomed.push(node)
      return
    }
    if (node instanceof Mesh) {
      node.material = Array.isArray(node.material) ? node.material.map(convert) : convert(node.material)
    }
    for (const child of node.children) visit(child)
  }
  visit(clone)
  for (const node of doomed) node.removeFromParent()
  clone.updateMatrixWorld(true)
  return { clone, skinned: hasSkin(clone) }
}

async function exportGltf(object: Object3D, binary: boolean, animations: AnimationClip[]): Promise<ArrayBuffer | object> {
  const exporter = new GLTFExporter()
  return exporter.parseAsync(object, { binary, animations, onlyVisible: true, trs: animations.length > 0 })
}

function textBlob(text: string, mime: string): Blob {
  return new Blob([text], { type: mime })
}

/**
 * Exports `root` (any Object3D, e.g. a loaded object or a whole scene) to `format`. Works on a clone, so the
 * live scene is untouched. Helpers (shells, lights rig, grid, gizmos, cameras) never reach the file.
 */
export async function exportRoot(root: Object3D, format: ExportFormat, opts: ExportOptions): Promise<ExportResult> {
  const info = exportFormatInfo(format)
  const warnings: string[] = []
  const { clone, skinned } = prepare(root, opts)
  const clips = opts.animations ?? []

  if (format === 'usdz') {
    if (skinned || clips.length > 0) warnings.push(USDZ_STATIC_WARNING)
  } else if (!info.animation && (skinned || clips.length > 0)) {
    warnings.push(ANIMATION_UNSUPPORTED(format))
  }

  const meshes: Mesh[] = []
  clone.traverse((n) => {
    if (n instanceof Mesh) meshes.push(n)
  })
  if (meshes.length === 0) throw new Error('Nothing to export: no meshes under the selected object')

  // Geometry-only formats see the bind pose: SkinnedMesh geometry is exported untouched by the exporters.
  const binary = opts.binary ?? true
  const disposable: Material[] = []
  for (const m of meshes) {
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) disposable.push(mat)
  }

  try {
    switch (format) {
      case 'glb':
      case 'gltf': {
        const isGlb = format === 'glb'
        if (opts.optimize === 'none') {
          const result = await exportGltf(clone, isGlb, clips)
          const blob = isGlb ? new Blob([result as ArrayBuffer], { type: info.mime }) : textBlob(JSON.stringify(result), info.mime)
          return { blob, warnings }
        }
        const glb = new Uint8Array((await exportGltf(clone, true, clips)) as ArrayBuffer)
        const optimized = await optimizeGlb(glb, opts.optimize, !isGlb)
        warnings.push(...optimized.warnings)
        return { blob: new Blob([optimized.bytes as BlobPart], { type: info.mime }), warnings }
      }
      case 'obj': {
        const text = new OBJExporter().parse(clone)
        return { blob: textBlob(text, info.mime), warnings }
      }
      case 'stl': {
        const data = new STLExporter().parse(clone, { binary }) as unknown as string | DataView
        return { blob: new Blob([data as BlobPart], { type: info.mime }), warnings }
      }
      case 'ply': {
        const data = await new Promise<string | ArrayBuffer | null>((resolve) => {
          new PLYExporter().parse(clone, resolve, { binary })
        })
        if (data === null || data === undefined) throw new Error('PLY export produced no data')
        return { blob: new Blob([data as BlobPart], { type: info.mime }), warnings }
      }
      case 'usdz': {
        const data = await new USDZExporter().parseAsync(clone, { onlyVisible: true })
        return { blob: new Blob([data as BlobPart], { type: info.mime }), warnings }
      }
      default:
        throw new Error(`Unknown export format: ${String(format)}`)
    }
  } finally {
    // Export-only materials; geometries and textures belong to the live scene and stay.
    for (const mat of disposable) mat.dispose()
  }
}
