import { boolParam, colorParam, lightParams, numParam, selectParam, type StyleDef } from '@zee-tool/engine'

/** A made-up catalog entry covering every control type and group kind. */
export const FAKE: StyleDef = {
  id: 'toon',
  label: 'Fake',
  description: 'A fake style.',
  lights: [{ id: 'key', label: 'Key light', kind: 'directional', color: '#ffffff', intensity: 1, azimuth: 0, elevation: 45 }],
  defaults: { background: 'auto', light: { azimuth: -30, elevation: 62, followCamera: false }, shadow: 'flat', outline: { enabled: false, width: 1, crease: 35, color: '#000000' } },
  params: [
    numParam('post:grain', 'amount', 'Grain amount', 0.2, 0, 1, 0.1),
    boolParam('post:grain', 'on', 'Grain', false),
    selectParam('shadow', 'type', 'Shadow', 'flat', [
      { value: 'flat', label: 'Flat' },
      { value: 'soft', label: 'Soft' },
      { value: 'contact', label: 'Contact' },
      { value: 'none', label: 'None' },
    ]),
    ...lightParams({ id: 'key', label: 'Key light', kind: 'directional', color: '#ffffff', intensity: 1, azimuth: 0, elevation: 45 }),
    colorParam('material', 'tint', 'Tint', '#ff0000'),
    numParam('material', 'strength', 'Strength', 0.5, 0, 1, 0.1, { primary: true }),
    numParam('material', 'depth', 'Depth', 3, 1, 9, 1, { integer: true, unit: 'px' }),
  ],
}
