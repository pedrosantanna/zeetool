import { LOOK_DEFAULTS } from '../../schema/look.js'
import { backgroundParams, boolParam, lightParams, numParam, selectParam, shadowParams, type StyleDef, type StyleLightSpec } from '../params.js'

/**
 * PS1-style low-poly revival: faceted Lambert shading, vertices snapped to the low-res pixel grid (the wobble of
 * fixed-point hardware), affine texture warp, chunky object-space "texels" on untextured meshes, then a low-res
 * nearest upscale, 15-bit colour (5 bits per channel) with a 4×4 Bayer dither, muted saturation and a light grain.
 * One warm directional key and a grey ambient, no shadow, flat mid-grey background, no outline.
 */
const LIGHTS: StyleLightSpec[] = [
  { id: 'key', label: 'Key', kind: 'directional', color: '#fff4e0', intensity: 3, azimuth: 95, elevation: 40, softness: 0, shadow: false },
  { id: 'ambient', label: 'Ambient', kind: 'ambient', color: '#7a7f8a', intensity: 1.2 },
]

export const RETRO_BACKGROUND = '#8a8a8a'

export const retroStyle: StyleDef = {
  id: 'retro',
  label: 'Retro',
  description: 'Low-res faceted shading with posterized colour and vertex jitter.',
  lights: LIGHTS,
  defaults: {
    background: { color: RETRO_BACKGROUND, dark: '#3a3a3e' },
    light: { azimuth: 95, elevation: 40, followCamera: false },
    shadow: 'none',
    outline: { ...LOOK_DEFAULTS.outline, enabled: false },
  },
  params: [
    numParam('post:retro', 'size', 'Pixel size', 4, 1, 12, 1, { integer: true, unit: 'px', primary: true, description: 'Width of one low-res pixel in output px (4 ≈ a 320-pixel-wide frame at 1280).' }),
    numParam('post:retro', 'bits', 'Colour depth', 5, 2, 8, 1, { integer: true, unit: 'bits', primary: true, description: 'Bits per channel (5 = PS1 15-bit colour).' }),
    numParam('post:retro', 'dither', 'Dither', 0.6, 0, 1, 0.01, { primary: true, description: '4×4 Bayer dither before the colour reduction (hides banding).' }),
    numParam('post:retro', 'saturation', 'Saturation', 0.75, 0, 1.5, 0.01, { description: 'Muted palette of the era.' }),
    numParam('post:retro', 'gamma', 'Gamma lift', 1.08, 0.6, 1.6, 0.01, { description: 'Lifts the mid-tones (CRT-era brightness).' }),
    numParam('post:retro', 'grain', 'Grain', 0.012, 0, 0.1, 0.005),
    numParam('post:retro', 'grainFps', 'Grain rate', 12, 0, 30, 1, { integer: true, unit: 'fps', description: '0 keeps the grain still.' }),
    boolParam('post:retro', 'aligned', 'Pixel-aligned', true, { description: 'Pins the grid to the content so it does not swim when the camera pans.' }),
    selectParam('material', 'shading', 'Shading', 'flat', [
      { value: 'flat', label: 'Flat (faceted)' },
      { value: 'smooth', label: 'Smooth (Gouraud-like)' },
    ], { primary: true }),
    numParam('material', 'snap', 'Vertex snap', 0.5, 0, 1, 0.01, { primary: true, description: 'Vertices snap to the low-res pixel grid (the PS1 wobble when things move).' }),
    numParam('material', 'affine', 'Texture warp', 0.7, 0, 1, 0.01, { description: 'Affine (not perspective-correct) texture mapping.' }),
    numParam('material', 'texels', 'Texel density', 10, 2, 64, 1, { unit: '/m', description: 'Size of the chunky surface noise that stands in for a low-res texture.' }),
    numParam('material', 'texelNoise', 'Texel noise', 0.05, 0, 0.5, 0.01, { description: 'Brightness variation of those texels (0 = clean colours).' }),
    ...lightParams(LIGHTS[0]!, ['intensity']),
    ...lightParams(LIGHTS[1]!),
    ...shadowParams({ type: 'none', strength: 0.4 }, ['none', 'contact', 'flat']),
    ...backgroundParams({ color: RETRO_BACKGROUND, dark: '#3a3a3e' }, [], ['color']),
  ],
}
