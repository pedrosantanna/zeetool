import { backgroundParams, boolParam, colorParam, lightParams, numParam, outlineParams, selectParam, type StyleDef, type StyleLightSpec } from '../params.js'

export const HATCH_INK = '#111111'
export const HATCH_PAPER = '#f4ead2'

const LIGHTS: StyleLightSpec[] = [
  { id: 'key', label: 'Key', kind: 'directional', color: '#ffffff', intensity: 1, azimuth: -40, elevation: 50, softness: 0.1, shadow: true },
  { id: 'ambient', label: 'Ambient', kind: 'ambient', color: '#ffffff', intensity: 0.2 },
]

/**
 * Engraved comic: flat colour fills (two posterised tones) printed on cream paper, bold ink outlines, and the shade
 * drawn as parallel hatch lines whose density and weight follow the light, with a cross-hatch band and a denser third
 * layer in the darkest tones, optional halftone dots in the mid-tones and a hatched cast shadow on the ground.
 */
export const hatchStyle: StyleDef = {
  id: 'hatch',
  label: 'Hatch',
  description: 'Flat fills and bold outlines with engraved hatch and cross-hatch in the shade, on cream paper.',
  lights: LIGHTS,
  defaults: {
    background: { color: HATCH_PAPER, dark: HATCH_INK },
    light: { azimuth: -40, elevation: 50, followCamera: false },
    shadow: 'soft',
    outline: { enabled: true, width: 2.5, crease: 40, color: HATCH_INK },
  },
  params: [
    colorParam('material', 'ink', 'Hatch ink', HATCH_INK, { primary: true }),
    selectParam('material', 'direction', 'Stroke direction', 'surface', [
      { value: 'surface', label: 'Follow the surface' },
      { value: 'screen', label: 'Screen angle' },
    ], { primary: true, description: 'Surface strokes are slices of the object (they stay on it while orbiting); screen strokes are straight at one angle.' }),
    numParam('material', 'angle', 'Stroke angle', 35, -90, 90, 1, { unit: 'deg', primary: true }),
    numParam('material', 'spacing', 'Hatch scale', 6, 3, 20, 0.5, { unit: 'px', primary: true, description: 'Distance between hatch lines in output pixels.' }),
    numParam('material', 'weight', 'Line weight', 1.3, 0.5, 4, 0.05, { unit: 'px' }),
    numParam('material', 'variation', 'Weight variation', 0.2, 0, 0.5, 0.01),
    numParam('material', 'start', 'Hatch start', 0.35, 0.05, 0.8, 0.01, { description: 'Darkness where the first hatch layer begins.' }),
    numParam('material', 'cross', 'Cross-hatch threshold', 0.6, 0.2, 0.95, 0.01, { primary: true }),
    numParam('material', 'third', 'Third layer threshold', 0.82, 0.4, 0.99, 0.01),
    numParam('material', 'halftone', 'Halftone mix', 0.2, 0, 0.6, 0.01, { description: 'Dots in the mid-tones, before the hatching starts.' }),
    numParam('material', 'dotSize', 'Halftone size', 5, 3, 12, 0.5, { unit: 'px' }),
    numParam('material', 'fillShade', 'Shade fill tone', 0.8, 0.3, 1, 0.01, { description: 'Brightness of the darker of the two flat fill tones.' }),
    numParam('material', 'fillThreshold', 'Fill split', 0.45, 0, 1, 0.01, { description: 'Darkness where the fill switches to its darker tone.' }),
    numParam('material', 'saturation', 'Fill saturation', 1.3, 0, 2, 0.01, { description: 'Comic fills are flat and saturated: 1 keeps the source colours.' }),
    numParam('material', 'paperTint', 'Paper show-through', 0.25, 0, 1, 0.01, { description: 'How much the paper colour tints the fills.' }),
    ...lightParams(LIGHTS[0]!, ['azimuth', 'elevation']),
    ...lightParams(LIGHTS[1]!),
    selectParam('shadow', 'type', 'Shadow', 'soft', [
      { value: 'soft', label: 'Hatched' },
      { value: 'flat', label: 'Solid ink' },
      { value: 'contact', label: 'Contact' },
      { value: 'none', label: 'None' },
    ]),
    numParam('shadow', 'strength', 'Shadow strength', 0.8, 0, 1, 0.01, { description: 'Darkness of the hatched shadow (which hatch layers it gets) or opacity of the others.' }),
    ...backgroundParams({ color: HATCH_PAPER, dark: HATCH_INK }, [], ['color']),
    ...outlineParams({ enabled: true, width: 2.5, crease: 40, color: HATCH_INK }, ['width']),
    numParam('post:paper', 'grain', 'Paper grain', 0.05, 0, 0.2, 0.005),
    numParam('post:paper', 'vignette', 'Vignette', 0.1, 0, 0.4, 0.01),
    boolParam('post:paper', 'on', 'Paper texture', true),
  ],
}
