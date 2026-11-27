import type { ObjectFile } from '@zee-tool/engine'
import { DocBuilder, toggle, vec3 } from './controls'
import { addExplodeSection, addLookSections } from './lookControls'
import type { BridgeContext, StyleCatalog, ToolcraftDocument } from './types'

/** `style` when the object keeps its own materials, else the kind of `materials[0]`. */
export function materialMode(materials: readonly object[] | undefined): 'style' | 'preset' | 'module' | 'graph' {
  const m = materials?.[0]
  if (!m) return 'style'
  if ('graph' in m) return 'graph'
  if ('module' in m) return 'module'
  return 'preset'
}

export function objectDocument(path: string, file: ObjectFile, catalog: StyleCatalog, _context: BridgeContext): ToolcraftDocument {
  const b = new DocBuilder()
  // Model
  b.custom('object-info', 'Object', 'model')
  const tr = b.open('transform', 'Transform', 'model')
  b.add(tr, ['transform', 'position'], vec3('Position', [0, 0, 0]), [...file.transform.position])
  b.add(tr, ['transform', 'rotation'], vec3('Rotation', [0, 0, 0]), [...file.transform.rotation])
  b.add(tr, ['transform', 'scale'], vec3('Scale', [1, 1, 1]), [...file.transform.scale])
  const mo = b.open('motion', 'Motion', 'model')
  b.add(mo, ['motion', 'entry'], toggle('Entry', false), file.motion?.entry ?? false)
  b.add(mo, ['motion', 'idle'], toggle('Idle', false), file.motion?.idle ?? false)
  b.custom('animations', 'Animations', 'model')
  b.custom('deformers', 'Deformers', 'model')
  b.custom('rig', 'Rig', 'model')
  // Visual
  const style = addLookSections(b, file, catalog)
  addExplodeSection(b, file)
  b.custom('material', 'Material', 'visual')
  // Export
  b.custom('export-image', 'Image', 'export')
  b.custom('export-video', 'Video', 'export')
  b.custom('export-model', '3D model', 'export')
  return b.finish(file.name, ['object', path, style, 'none', materialMode(file.materials)].join('|'))
}
