/** Node-safe export format table. No three.js or DOM imports here. */
export type ExportFormat = 'glb' | 'gltf' | 'obj' | 'stl' | 'ply' | 'usdz'

export interface ExportFormatInfo {
  id: ExportFormat
  label: string
  extension: string
  mime: string
  /** Carries skinning and animation clips. */
  animation: boolean
  /** Carries PBR material values (color, roughness, ...); false = geometry only. */
  materials: boolean
}

export const EXPORT_FORMATS: readonly ExportFormatInfo[] = [
  { id: 'glb', label: 'glTF Binary (.glb)', extension: 'glb', mime: 'model/gltf-binary', animation: true, materials: true },
  { id: 'gltf', label: 'glTF (.gltf)', extension: 'gltf', mime: 'model/gltf+json', animation: true, materials: true },
  { id: 'obj', label: 'Wavefront OBJ (.obj)', extension: 'obj', mime: 'text/plain', animation: false, materials: false },
  { id: 'stl', label: 'STL (.stl)', extension: 'stl', mime: 'model/stl', animation: false, materials: false },
  { id: 'ply', label: 'PLY (.ply)', extension: 'ply', mime: 'application/octet-stream', animation: false, materials: false },
  { id: 'usdz', label: 'USDZ (.usdz)', extension: 'usdz', mime: 'model/vnd.usdz+zip', animation: false, materials: true },
]

export function isExportFormat(value: string): value is ExportFormat {
  return EXPORT_FORMATS.some((f) => f.id === value)
}

export function exportFormatInfo(format: ExportFormat): ExportFormatInfo {
  const info = EXPORT_FORMATS.find((f) => f.id === format)
  if (!info) throw new Error(`Unknown export format: ${String(format)}`)
  return info
}

/** `<id>.<ext>`, e.g. `exportFileName('sample-cube', 'glb')` is `sample-cube.glb`. */
export function exportFileName(id: string, format: ExportFormat): string {
  return `${id}.${exportFormatInfo(format).extension}`
}

export const ANIMATION_UNSUPPORTED = (format: ExportFormat): string =>
  `Animation is not supported in ${format}; exported the rest pose`
export const USDZ_STATIC_WARNING = 'USDZ export is static: no skinning or animation'
