import { LOOK_DEFAULTS } from '../../schema/look.js'
import { backgroundParams, boolParam, colorParam, numParam, selectParam, shadowParams, type StyleDef, type StyleParamDef } from '../params.js'

/**
 * PC-98 style anime pixel art: hard cel bands (shade / mid / lit) with a crisp white highlight shape, a dark outline
 * exactly one low-res pixel wide on the near side of every silhouette and crease, everything (background gradient
 * included) reduced to a fixed 16-colour palette by nearest colour after an ordered dither (2×2 checker or 4×4
 * Bayer) indexed in low-res pixel space, then upscaled with nearest. Unlit materials driven by the look's key light;
 * flat cast shadow; dithered two-colour gradient background.
 */

/** A fixed 16-colour palette (sRGB #rrggbb), defined for Zee Tool. */
export interface DitherPalette {
  id: string
  label: string
  colors: readonly string[]
}

export const DITHER_PALETTES: readonly DitherPalette[] = [
  {
    id: 'dusk',
    label: 'PC-98 Dusk',
    colors: ['#0b0614', '#2a1740', '#5a2a78', '#9a4a9e', '#e07aa0', '#ffffff', '#f6d6b8', '#e0a07e', '#a8604e', '#1e3a6e', '#3f6fb5', '#8fc0ea', '#c89a48', '#a89a86', '#f2d36b', '#e0703a'],
  },
  {
    id: 'sunset',
    label: 'Sunset Arcade',
    colors: ['#120b1a', '#2d1638', '#5b1f4a', '#9c2a4a', '#d84a3e', '#f58a42', '#ffc861', '#fff1c9', '#ffffff', '#1f3b5a', '#3f6f8a', '#7fb5b0', '#f2b8a0', '#c07a6a', '#7a4a52', '#4a3a5a'],
  },
  {
    id: 'sakura',
    label: 'Sakura Pastel',
    colors: ['#1a1424', '#3d2b4a', '#6b4f7a', '#a07fb0', '#d4b0e0', '#ffffff', '#ffe4ec', '#f7b8c8', '#e08aa0', '#b05a78', '#9ad0e0', '#5f9ec0', '#b8e0c0', '#7fb89a', '#fff0b0', '#e0c080'],
  },
  {
    id: 'phosphor',
    label: 'Phosphor Green',
    colors: ['#050f08', '#0a1f10', '#10301a', '#164526', '#1d5a32', '#25703e', '#2e874b', '#389e58', '#45b566', '#58c776', '#70d68a', '#8ce3a0', '#a8eeb8', '#c4f6cf', '#dcfbe4', '#f2fff4'],
  },
  {
    id: 'steel',
    label: 'Steel Night',
    colors: ['#08090d', '#1a1d26', '#2f3442', '#4a5163', '#6c7488', '#98a0b2', '#c8cdd8', '#ffffff', '#3b2a22', '#7a4e36', '#c08a5a', '#f0c896', '#24406a', '#4f7fb8', '#b83a3a', '#e8c040'],
  },
]

export const DITHER_PALETTE_SIZE = 16

/**
 * Colour distance per `post:palette.distance`, as weights on squared sRGB differences plus a "redmean" term:
 * weights (base + redmean × r̄, g, base − redmean × r̄) with r̄ the mean red of the two colours. `perceptual` is the
 * redmean approximation (2 + r̄, 4, 3 − r̄), which keeps hues apart better than fixed weights.
 */
export interface DitherDistance {
  weights: readonly [number, number, number]
  redmean: number
}
export const DITHER_DISTANCES: Readonly<Record<string, DitherDistance>> = {
  perceptual: { weights: [2, 4, 3], redmean: 1 },
  luma: { weights: [0.3, 0.59, 0.11], redmean: 0 },
  rgb: { weights: [1, 1, 1], redmean: 0 },
}

/** Squared colour distance between two sRGB 0..1 colours (mirrored by the TSL search). */
export function paletteDistance(a: readonly number[], b: readonly number[], distance: DitherDistance = DITHER_DISTANCES.perceptual!): number {
  const r = ((a[0]! + b[0]!) / 2) * distance.redmean
  const w = distance.weights
  return (w[0] + r) * (a[0]! - b[0]!) ** 2 + w[1] * (a[1]! - b[1]!) ** 2 + (w[2] - r) * (a[2]! - b[2]!) ** 2
}

/** sRGB 0..1 triple of a #rrggbb colour. */
export function hexToRgb01(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

/**
 * Index of the palette colour nearest to `rgb` (sRGB 0..1) by `paletteDistance`; ties go to the lower index.
 * The post stage runs the same search in TSL (an unrolled loop over the 16 palette uniforms).
 */
export function nearestPaletteIndex(rgb: readonly number[], palette: readonly string[], distance: DitherDistance = DITHER_DISTANCES.perceptual!): number {
  let best = 0
  let bestD = Infinity
  palette.forEach((hex, i) => {
    const d = paletteDistance(rgb, hexToRgb01(hex), distance)
    if (d < bestD) {
      bestD = d
      best = i
    }
  })
  return best
}

const DUSK = DITHER_PALETTES[0]!

const customSlots: StyleParamDef[] = DUSK.colors.map((c, i) =>
  colorParam('post:palette', `c${i}`, `Custom colour ${i + 1}`, c, { description: 'Used when the palette is "Custom".' }),
)

export const ditherStyle: StyleDef = {
  id: 'dither',
  label: 'Dither',
  description: 'Cel bands in a small fixed palette with ordered dithering.',
  lights: [],
  defaults: {
    background: { color: '#1a1038', dark: '#0b0614' },
    light: { azimuth: -35, elevation: 42, followCamera: false },
    shadow: 'flat',
    outline: { ...LOOK_DEFAULTS.outline, enabled: false },
  },
  params: [
    // Low-res grid and dither.
    numParam('post:pixel', 'size', 'Pixel size', 3, 1, 12, 1, { integer: true, unit: 'px', primary: true, description: 'Width of one low-res pixel in output px (3 ≈ a 360-pixel-wide frame at 1080).' }),
    boolParam('post:pixel', 'aligned', 'Pixel-aligned', true, { description: 'Pins the grid to the content so it does not swim when the camera pans.' }),
    selectParam('post:dither', 'pattern', 'Dither pattern', 'bayer', [
      { value: 'none', label: 'None' },
      { value: 'checker', label: 'Checker 2×2' },
      { value: 'bayer', label: 'Bayer 4×4' },
    ], { primary: true }),
    numParam('post:dither', 'spread', 'Dither strength', 0.12, 0, 0.4, 0.01, { primary: true, description: 'How far the dither pushes a colour before the nearest-colour search.' }),
    // Palette.
    selectParam('post:palette', 'palette', 'Palette', 'dusk', [...DITHER_PALETTES.map((p) => ({ value: p.id, label: p.label })), { value: 'custom', label: 'Custom' }], { primary: true }),
    selectParam('post:palette', 'distance', 'Colour match', 'perceptual', [
      { value: 'perceptual', label: 'Perceptual (redmean)' },
      { value: 'luma', label: 'Luma (0.3, 0.59, 0.11)' },
      { value: 'rgb', label: 'Plain RGB' },
    ]),
    ...customSlots,
    // Cel material.
    numParam('material', 'bands', 'Shade bands', 3, 2, 3, 1, { integer: true, primary: true }),
    numParam('material', 'threshold1', 'Shade threshold', 0.35, 0, 1, 0.01, { description: 'Light level below which the shade tone shows.' }),
    numParam('material', 'threshold2', 'Lit threshold', 0.7, 0, 1.2, 0.01, { description: 'Light level above which the lit tone shows (3 bands).' }),
    numParam('material', 'shade', 'Shade tone', 0.42, 0, 1, 0.01, { description: 'Brightness of the shade band relative to the base colour.' }),
    numParam('material', 'mid', 'Mid tone', 0.72, 0, 1, 0.01, { description: 'Brightness of the middle band.' }),
    colorParam('material', 'shadeTint', 'Shade tint', '#5a3a8a', { description: 'Hue the shade bands lean toward (anime shadows are cool).' }),
    numParam('material', 'tintAmount', 'Shade tint amount', 0.35, 0, 1, 0.01),
    numParam('material', 'bandDither', 'Band dither', 0.16, 0, 0.5, 0.01, { description: 'Width of the dithered transition between bands.' }),
    numParam('material', 'highlight', 'Highlight size', 0.08, 0, 0.5, 0.005, { primary: true, description: 'Size of the hard white highlight shape (0 = none).' }),
    colorParam('material', 'highlightColor', 'Highlight colour', '#ffffff'),
    // Key light (the materials are unlit; this drives the bands and the highlight).
    numParam('light:key', 'azimuth', 'Light azimuth', -35, -180, 180, 1, { unit: 'deg', primary: true }),
    numParam('light:key', 'elevation', 'Light elevation', 42, 1, 90, 1, { unit: 'deg' }),
    boolParam('light:key', 'follow', 'Light follows camera', false),
    colorParam('light:key', 'color', 'Light colour', '#ffffff'),
    numParam('light:key', 'intensity', 'Light intensity', 1, 0, 2, 0.01),
    numParam('light:ambient', 'intensity', 'Ambient', 0.35, 0, 1, 0.01, { description: 'Flat light level added everywhere (lifts the shade band).' }),
    // Outline, drawn by this style at exactly one low-res pixel.
    boolParam('post:outline', 'on', 'Outline', true, { primary: true }),
    colorParam('post:outline', 'color', 'Outline colour', '#0b0614'),
    numParam('post:outline', 'tint', 'Outline hue', 0.25, 0, 1, 0.01, { description: 'Mixes the line toward a darkened local colour (soft anime line) instead of the outline colour.' }),
    numParam('post:outline', 'crease', 'Crease angle', 50, 1, 180, 1, { unit: 'deg', description: 'Normals meeting at this angle or more draw an inner line.' }),
    numParam('post:outline', 'depth', 'Depth jump', 0.04, 0.001, 0.5, 0.001, { description: 'Relative depth jump that draws a line where a part passes in front of itself.' }),
    // Ground and background.
    ...shadowParams({ type: 'flat', strength: 0.8 }, ['flat', 'contact', 'none']),
    colorParam('shadow', 'color', 'Shadow colour', '#0b0614'),
    ...backgroundParams({ kind: 'linear', color: '#1a1038', color2: '#6a3088', dark: '#0b0614', angle: 0 }, ['solid', 'linear', 'radial'], ['color', 'color2']),
  ],
}
