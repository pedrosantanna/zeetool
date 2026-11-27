import { ENVIRONMENT_KINDS, LIGHTING_PRESET_IDS, type SceneFile } from '@zee-tool/engine'
import { DocBuilder, color, select, slider, toggle, vec3 } from './controls'
import { addExplodeSection, addLookSections } from './lookControls'
import { materialMode } from './objectDocument'
import type { BridgeContext, StyleCatalog, ToolcraftDocument } from './types'

const opts = (ids: readonly string[]) => ids.map((value) => ({ value, label: value.charAt(0).toUpperCase() + value.slice(1) }))

export function sceneDocument(path: string, file: SceneFile, catalog: StyleCatalog, context: BridgeContext): ToolcraftDocument {
  const b = new DocBuilder()
  const idx = context.selection === null ? -1 : file.instances.findIndex((i) => i.id === context.selection)
  const inst = idx >= 0 ? file.instances[idx]! : null
  // Model
  if (inst) {
    const s = b.open('instance', 'Instance', 'model')
    const base = ['instances', idx] as const
    b.add(s, [...base, 'visible'], toggle('Visible', true), inst.visible)
    b.add(s, [...base, 'transform', 'position'], vec3('Position', [0, 0, 0]), [...inst.transform.position])
    b.add(s, [...base, 'transform', 'rotation'], vec3('Rotation', [0, 0, 0]), [...inst.transform.rotation])
    b.add(s, [...base, 'transform', 'scale'], vec3('Scale', [1, 1, 1]), [...inst.transform.scale])
  }
  b.custom('scene-info', 'Scene', 'model')
  const cam = b.open('camera', 'Camera', 'model')
  b.add(cam, ['camera', 'projection'], select('Projection', 'perspective', opts(['perspective', 'orthographic'])), file.camera.projection)
  b.add(cam, ['camera', 'fov'], slider('Field of view', 45, { min: 10, max: 120, step: 1, unit: '°' }), file.camera.fov)
  b.add(cam, ['camera', 'position'], vec3('Position', [3, 2.2, 3]), [...file.camera.position])
  b.add(cam, ['camera', 'target'], vec3('Target', [0, 0.5, 0]), [...file.camera.target])
  // Visual
  const style = addLookSections(b, file, catalog)
  addExplodeSection(b, file)
  b.custom('scene-light', 'Light', 'visual')
  b.custom('scene-background', 'Background', 'visual')
  if (inst) b.custom('instance-material', 'Material', 'visual')
  const li = b.open('lighting', 'Lighting', 'visual')
  b.add(li, ['lighting', 'preset'], select('Preset', 'studio', opts(LIGHTING_PRESET_IDS)), file.lighting.preset)
  b.add(li, ['lighting', 'intensity'], slider('Intensity', 1, { min: 0, max: 10, step: 0.05 }), file.lighting.intensity)
  b.add(li, ['lighting', 'rotation'], slider('Rotation', 0, { min: -360, max: 360, step: 1, unit: '°' }), file.lighting.rotation)
  const en = b.open('environment', 'Environment', 'visual')
  b.add(en, ['environment', 'kind'], select('Kind', 'studio', opts(ENVIRONMENT_KINDS)), file.environment.kind)
  b.add(en, ['environment', 'intensity'], slider('Intensity', 1, { min: 0, max: 10, step: 0.05 }), file.environment.intensity)
  b.add(
    en,
    ['environment', 'background'],
    select('Background', 'color', opts(['environment', 'color', 'transparent'])),
    file.environment.background,
  )
  b.add(en, ['environment', 'color'], color('Color', '#1e1e1e'), file.environment.color)
  b.add(en, ['environment', 'blur'], slider('Blur', 0.4, { min: 0, max: 1, step: 0.01 }), file.environment.blur)
  b.custom('post', 'Post effects', 'visual')
  // Export
  b.custom('export-image', 'Image', 'export')
  b.custom('export-video', 'Video', 'export')
  b.custom('export-model', '3D model', 'export')
  const selectionKind = inst ? 'instance' : 'none'
  return b.finish(file.name, ['scene', path, style, selectionKind, materialMode(inst?.materials)].join('|'))
}
