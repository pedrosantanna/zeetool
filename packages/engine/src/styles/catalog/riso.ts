import { backgroundParams, boolParam, colorParam, lightParams, numParam, outlineParams, selectParam, shadowParams, type StyleDef, type StyleLightSpec } from '../params.js'

/**
 * Built-in ink sets: inks A, B, C (B is the darkest, the default shade and shadow ink) and the paper they print on.
 * `custom` uses `material.inkA`…`material.inkD` and `background.color`.
 */
export const RISO_INK_SETS = {
  'coral-navy-plum': { label: 'Coral, navy, plum on pink', paper: '#f6d6d3', inks: ['#ff6a5c', '#1f2a6b', '#8a2f6e'] },
  'blue-yellow-red': { label: 'Yellow, blue, red on cream', paper: '#f4ecd8', inks: ['#ffc928', '#2546a8', '#ec3f2f'] },
  'teal-orange-black': { label: 'Orange, black, teal on off-white', paper: '#f1eee6', inks: ['#ff7a1f', '#1c1c1e', '#0e8a8f'] },
} as const
export type RisoInkSetId = keyof typeof RISO_INK_SETS
export const RISO_INK_SLOTS = ['A', 'B', 'C', 'D'] as const

const LIGHTS: StyleLightSpec[] = [
  { id: 'key', label: 'Key', kind: 'directional', color: '#ffffff', intensity: 1, azimuth: -40, elevation: 50, softness: 0.15, shadow: true },
  { id: 'fill', label: 'Fill', kind: 'directional', color: '#ffffff', intensity: 0.3, azimuth: 75, elevation: 20, softness: 0.3, shadow: false },
]

const inkOptions = (n: number) => RISO_INK_SLOTS.slice(0, n).map((s) => ({ value: s, label: `Ink ${s}` }))
const [CORAL, NAVY, PLUM] = RISO_INK_SETS['coral-navy-plum'].inks

/**
 * Risograph print: every surface snaps to the nearest printable swatch of the ink set (paper, a solid ink, a 50% tint
 * or two inks overprinted), shade is halftone dots and stipple grain of the darker ink, inks multiply where they
 * overlap and each drum is slightly out of register, on grainy paper with an unprinted border.
 */
export const risoStyle: StyleDef = {
  id: 'riso',
  label: 'Riso',
  description: 'Two to four spot inks with halftone and stipple shade, overprint and misregistration on paper.',
  lights: LIGHTS,
  defaults: {
    background: { color: RISO_INK_SETS['coral-navy-plum'].paper, dark: NAVY },
    light: { azimuth: -40, elevation: 50, followCamera: false },
    shadow: 'flat',
    outline: { enabled: false, width: 1, crease: 40, color: NAVY },
  },
  params: [
    selectParam('material', 'inkSet', 'Ink set', 'coral-navy-plum', [...Object.entries(RISO_INK_SETS).map(([value, s]) => ({ value, label: s.label })), { value: 'custom', label: 'Custom inks' }], {
      primary: true,
      description: 'Built-in sets bring their own paper; Custom uses the ink colours below and the background colour.',
    }),
    numParam('material', 'inkCount', 'Inks', 3, 2, 4, 1, { integer: true, primary: true, description: 'Number of drums. A fourth ink takes Ink D (it is dropped in transparent renders).' }),
    colorParam('material', 'inkA', 'Ink A (custom)', CORAL),
    colorParam('material', 'inkB', 'Ink B (custom)', NAVY),
    colorParam('material', 'inkC', 'Ink C (custom)', PLUM),
    colorParam('material', 'inkD', 'Ink D', '#f2c12e'),
    numParam('material', 'opacity', 'Ink opacity', 0.92, 0.5, 1, 0.01, { description: 'Translucency of each ink: overprints multiply.' }),
    boolParam('material', 'tints', '50% tints', true, { description: 'Surfaces may snap to a 50% halftone tint of an ink.' }),
    boolParam('material', 'overprints', 'Overprints', true, { description: 'Surfaces may snap to two inks printed over each other.' }),
    numParam('material', 'lightness', 'Snap lightness weight', 0.7, 0, 2, 0.05, { description: 'How much lightness (vs hue) decides the nearest swatch.' }),
    numParam('material', 'paperBias', 'Paper avoidance', 3, 1, 8, 0.1, { unit: 'x', description: 'Keeps coloured surfaces from snapping to bare paper (1 = plain nearest colour).' }),
    selectParam('material', 'shadeInk', 'Shade ink', 'B', inkOptions(4), { primary: true, description: 'Ink of the halftone shade (surfaces already printed in it shade with the next darkest ink).' }),
    numParam('material', 'shadeStart', 'Shade start', 0.3, 0, 1, 0.01, { description: 'Darkness where the first dots appear.' }),
    numParam('material', 'shadeEnd', 'Shade end', 1, 0, 1, 0.01, { description: 'Darkness of the densest shade.' }),
    numParam('material', 'shadeDensity', 'Shade density', 0.8, 0, 1, 0.01, { primary: true }),
    ...lightParams(LIGHTS[0]!, ['azimuth', 'elevation']),
    ...lightParams(LIGHTS[1]!),
    ...shadowParams({ type: 'flat', strength: 0.75 }, ['flat', 'contact', 'none']),
    selectParam('shadow', 'ink', 'Shadow ink', 'B', inkOptions(3)),
    ...backgroundParams({ color: RISO_INK_SETS['coral-navy-plum'].paper, dark: NAVY }),
    selectParam('background', 'flood', 'Background ink', 'none', [{ value: 'none', label: 'None (paper)' }, ...inkOptions(3)]),
    numParam('background', 'floodDensity', 'Background ink density', 0.2, 0, 1, 0.01),
    numParam('background', 'border', 'Paper border', 4, 0, 12, 0.1, { unit: '%', description: 'Unprinted margin around the picture.' }),
    numParam('background', 'deckle', 'Border roughness', 0.5, 0, 1, 0.01),
    numParam('background', 'fibre', 'Paper fibre', 0.06, 0, 0.2, 0.005),
    numParam('background', 'mottle', 'Paper mottling', 0.04, 0, 0.2, 0.005),
    ...outlineParams({ enabled: false, width: 1, crease: 40, color: NAVY }),
    selectParam('post:screen', 'pattern', 'Screen', 'mixed', [
      { value: 'dots', label: 'Halftone dots' },
      { value: 'stipple', label: 'Stipple grain' },
      { value: 'mixed', label: 'Dots with grain' },
    ], { primary: true }),
    numParam('post:screen', 'dotSize', 'Dot size', 6, 3, 20, 0.5, { unit: 'px', primary: true }),
    numParam('post:screen', 'angle', 'Screen angle', 15, 0, 90, 1, { unit: 'deg', description: 'Angle of ink A; each further ink turns 30°.' }),
    numParam('post:screen', 'grain', 'Grain in dots', 0.4, 0, 1, 0.01, { description: '"Dots with grain" only: how much stipple noise breaks up the dot screen.' }),
    numParam('post:screen', 'grainSize', 'Grain size', 1.5, 1, 4, 0.1, { unit: 'px' }),
    numParam('post:screen', 'dotGain', 'Dot gain', 0.3, 0, 1, 0.01),
    numParam('post:print', 'misregistration', 'Misregistration', 2, 0, 6, 0.1, { unit: 'px', primary: true }),
    numParam('post:print', 'wobble', 'Registration wobble', 1, 0, 3, 0.1, { unit: 'px' }),
    numParam('post:print', 'roughness', 'Ink roughness', 0.35, 0, 1, 0.01),
    numParam('post:print', 'dropout', 'Dropouts', 0.01, 0, 0.05, 0.001, { description: 'Unprinted specks in solid areas.' }),
  ],
}
