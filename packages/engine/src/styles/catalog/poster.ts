import { backgroundParams, lightParams, numParam, selectParam, type StyleDef, type StyleLightSpec } from '../params.js'

const LIGHTS: StyleLightSpec[] = [
  { id: 'key', label: 'Key', kind: 'directional', color: '#fff4e0', intensity: 1, azimuth: -40, elevation: 50, softness: 0, shadow: false },
]

/** One hue of a poster palette: top, light side and dark side swatches (#rrggbb, sRGB). */
export type PosterHue = readonly [top: string, light: string, dark: string]

/** Slots per palette in the shader (shorter palettes repeat their first hue). */
export const POSTER_PALETTE_SIZE = 8

/**
 * Built-in palettes: each hue has three hand-set swatches with hue-shifted shadows (shade toward blue/violet,
 * tops toward warm). `own` keeps every surface's own colour and derives its three tones by rule.
 */
export const POSTER_PALETTES: Readonly<Record<string, readonly PosterHue[]>> = Object.freeze({
  gig: [
    ['#5d9cf0', '#3a6fd0', '#2a2a8a'], // blue
    ['#ff9a5c', '#e8532f', '#a0242f'], // red-orange
    ['#5fe0c4', '#22a39c', '#166a7a'], // teal
    ['#ffb3d1', '#e86aa2', '#9a3a7a'], // pink
    ['#fff6e3', '#ecd3ab', '#a98a86'], // cream
    ['#ffe27a', '#f5b82e', '#b5602e'], // yellow
    ['#a6e07a', '#4fae55', '#23615a'], // green
    ['#5a5a6e', '#383848', '#1e1e2c'], // charcoal
  ],
  pastel: [
    ['#cfe3ff', '#9fc2f5', '#6b77c4'],
    ['#ffd2bd', '#f7a588', '#c46a7a'],
    ['#c9f2e6', '#8ed8c6', '#4f9aa6'],
    ['#ffe0ee', '#f5b3cf', '#b77aa8'],
    ['#fffaf0', '#f2e4c8', '#c2aab0'],
    ['#fff3c2', '#f8dc86', '#c8a06e'],
    ['#dff5cc', '#acdc95', '#6f9e8e'],
    ['#9c9cb0', '#76768c', '#50506a'],
  ],
  primary: [
    ['#f2463a', '#d42a2a', '#7e1838'],
    ['#3d7bff', '#1f4fd6', '#16207a'],
    ['#ffe14a', '#f7c21a', '#b0702a'],
    ['#ffffff', '#ece6da', '#a8a0b4'],
    ['#3a3a44', '#202028', '#0e0e16'],
  ],
})

/** Swatches of a palette, padded to `POSTER_PALETTE_SIZE` hues. */
export function posterPaletteSlots(id: string): PosterHue[] {
  const p = POSTER_PALETTES[id] ?? POSTER_PALETTES.gig!
  return Array.from({ length: POSTER_PALETTE_SIZE }, (_, i) => p[i] ?? p[0]!)
}

/**
 * Hard-edge painted poster: faceted normals, and every face takes one of three flat tones of its hue — top (faces
 * up), light side or dark side (by N·L against the key) — with hue-shifted shadows; optional snapping of the source
 * colours to a bold built-in palette; optional hard cast shadows that force the dark tone. Post: canvas weave, faint
 * brush streaks, grain, a slight edge wobble and paint bleed, in output px so renders match the viewport.
 */
export const posterStyle: StyleDef = {
  id: 'poster',
  label: 'Poster',
  description: 'Hard-edge painting: three flat tones per hue on canvas, no gradients, no outlines.',
  lights: LIGHTS,
  defaults: {
    background: { color: '#0a0a0c', dark: '#05050a' },
    light: { azimuth: -40, elevation: 50, followCamera: false },
    shadow: 'none',
    outline: { enabled: false, width: 1, crease: 40, color: '#0a0a0c' },
  },
  params: [
    selectParam('material', 'palette', 'Palette', 'gig', [
      { value: 'own', label: 'Own colours' },
      { value: 'gig', label: 'Bold (blue, orange, teal, pink, cream…)' },
      { value: 'pastel', label: 'Pastel' },
      { value: 'primary', label: 'Primary' },
    ], { primary: true, description: 'Snap every colour to the nearest hue of a palette, or keep the own colours.' }),
    numParam('material', 'tones', 'Tones', 3, 2, 3, 1, { integer: true, description: '3 = top, light side, dark side; 2 = light and dark side.' }),
    numParam('material', 'topThreshold', 'Top threshold', 0.6, 0.2, 0.95, 0.01, { primary: true, description: 'How far up a face must point to take the top tone.' }),
    numParam('material', 'sideThreshold', 'Side split', 0.05, -0.5, 0.6, 0.01, { description: 'N·L where the light side turns to the dark side.' }),
    numParam('material', 'shadeHue', 'Shadow hue shift', 18, -60, 60, 1, { unit: 'deg', description: 'Own colours: dark side hue moves toward the target hue.' }),
    numParam('material', 'shadeTarget', 'Shadow target hue', 250, 0, 360, 1, { unit: 'deg' }),
    numParam('material', 'shadeValue', 'Dark side value', 0.55, 0.2, 1, 0.01, { description: 'Own colours: brightness of the dark side.' }),
    numParam('material', 'shadeSaturation', 'Shade saturation', 1.12, 0.8, 1.6, 0.01, { unit: 'x' }),
    numParam('material', 'topLift', 'Top lift', 1.22, 1, 1.6, 0.01, { unit: 'x', description: 'Own colours: brightness of the top tone.' }),
    numParam('material', 'topWarm', 'Top warmth', 10, -30, 30, 1, { unit: 'deg', description: 'Own colours: top hue moves toward yellow.' }),
    numParam('material', 'facet', 'Facet', 1, 0, 1, 0.01, { description: '1 = flat faces; 0 = the mesh normals.' }),
    ...lightParams(LIGHTS[0]!, ['azimuth', 'elevation', 'shadow']),
    selectParam('shadow', 'type', 'Ground shadow', 'none', [
      { value: 'none', label: 'None' },
      { value: 'flat', label: 'Flat (darker tone)' },
    ]),
    numParam('shadow', 'strength', 'Ground shadow strength', 0.6, 0, 1, 0.01),
    ...backgroundParams({ kind: 'solid', color: '#0a0a0c', color2: '#17171d', dark: '#05050a' }, ['solid', 'radial'], ['color']),
    numParam('post:canvas', 'weave', 'Canvas weave', 0.06, 0, 0.2, 0.005, { primary: true }),
    numParam('post:canvas', 'spacing', 'Thread spacing', 3, 1, 10, 0.1, { unit: 'px' }),
    numParam('post:canvas', 'brush', 'Brush streaks', 0.03, 0, 0.15, 0.005),
    numParam('post:canvas', 'brushScale', 'Brush scale', 60, 10, 200, 1, { unit: 'px' }),
    numParam('post:canvas', 'grain', 'Grain', 0.02, 0, 0.08, 0.005),
    numParam('post:canvas', 'background', 'Canvas on background', 0.3, 0, 1, 0.01),
    numParam('post:canvas', 'wobble', 'Edge wobble', 1, 0, 3, 0.05, { unit: 'px' }),
    numParam('post:canvas', 'bleed', 'Paint bleed', 0.5, 0, 1.5, 0.05, { unit: 'px' }),
  ],
}
