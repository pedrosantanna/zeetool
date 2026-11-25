import { backgroundParams, colorParam, lightParams, numParam, outlineParams, shadowParams, type StyleDef, type StyleLightSpec } from '../params.js'

export const INK_DEFAULT = '#3a2a1e'
export const INK_PAPER = '#fbf8f1'

const LIGHTS: StyleLightSpec[] = [{ id: 'key', label: 'Key', kind: 'directional', color: '#ffffff', intensity: 1, azimuth: -40, elevation: 48, softness: 0, shadow: true }]

/**
 * Two-colour technical print: paper-white surfaces, thin ink outlines, the shade side and every cast shadow (on the
 * ground and on the object itself) filled with one solid ink, the ink plate slightly out of register with a coloured
 * fringe, on scanned paper grain. One hard key from above left.
 */
export const inkStyle: StyleDef = {
  id: 'ink',
  label: 'Ink',
  description: 'Paper and one ink: thin outlines, solid ink shade and cast shadows, misregistered print on grainy paper.',
  lights: LIGHTS,
  defaults: {
    background: { color: INK_PAPER, dark: INK_DEFAULT },
    light: { azimuth: -40, elevation: 48, followCamera: false },
    shadow: 'flat',
    outline: { enabled: true, width: 1, crease: 35, color: INK_DEFAULT },
  },
  params: [
    colorParam('material', 'ink', 'Ink', INK_DEFAULT, { primary: true }),
    colorParam('material', 'paper', 'Surface paper', INK_PAPER, { description: 'Colour of the lit surfaces (the background colour is the sheet around them).' }),
    numParam('material', 'threshold', 'Shade threshold', 0.3, 0, 1, 0.01, { primary: true, description: 'Light below this (N·L × shadow) prints as solid ink.' }),
    numParam('material', 'softness', 'Terminator softness', 0, 0, 1, 0.01, { description: '0 is a one-pixel edge.' }),
    numParam('material', 'density', 'Ink density', 0.95, 0.5, 1, 0.01),
    numParam('material', 'toneBand', 'Second tone band', 0.18, 0, 0.6, 0.01, { description: 'Width (in light) of a lighter tint just above the shade threshold.' }),
    numParam('material', 'tone', 'Second tone density', 0, 0, 0.6, 0.01, { description: '0 turns the second tone off; 0.35 is a classic 35% screen.' }),
    ...lightParams(LIGHTS[0]!, ['azimuth', 'elevation']),
    ...shadowParams({ type: 'flat', strength: 1 }, ['flat', 'contact', 'none']),
    ...backgroundParams({ color: INK_PAPER, dark: INK_DEFAULT }, [], ['color']),
    ...outlineParams({ enabled: true, width: 1, crease: 35, color: INK_DEFAULT }, ['width']),
    numParam('post:print', 'misregistration', 'Misregistration', 1.5, 0, 4, 0.1, { unit: 'px', primary: true, description: 'Offset of the ink fill plate from the line plate.' }),
    numParam('post:print', 'angle', 'Misregistration angle', -35, -180, 180, 1, { unit: 'deg' }),
    numParam('post:print', 'fringe', 'Colour fringe', 0.6, 0, 1, 0.01, { description: 'A second, lighter plate offset the other way leaves a coloured fringe at the fill edges.' }),
    colorParam('post:print', 'fringeColor', 'Fringe colour', '#c0583a'),
    numParam('post:print', 'blur', 'Scan softness', 0.4, 0, 1.5, 0.05, { unit: 'px' }),
    numParam('post:paper', 'grain', 'Paper grain', 0.05, 0, 0.2, 0.005, { primary: true }),
    numParam('post:paper', 'speckle', 'Ink speckle', 0.25, 0, 1, 0.01, { description: 'Unevenness of the solid ink (scanned print).' }),
    numParam('post:paper', 'vignette', 'Yellowing', 0.08, 0, 0.4, 0.01),
  ],
}
