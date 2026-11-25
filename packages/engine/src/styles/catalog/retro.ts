import { LOOK_DEFAULTS } from '../../schema/look.js'
import { backgroundParams, boolParam, lightParams, numParam, selectParam, shadowParams, type StyleDef, type StyleLightSpec } from '../params.js'

/**
 * PS1-style low-poly revival: Lambert shading on coarse facets computed in the shader (the normal snapped to a
 * latitude/longitude lattice, so even a dense smooth mesh reads as a low-poly model), a flat tone variation per facet,
 * vertices snapped to the low-res pixel grid (the wobble of fixed-point hardware), affine texture warp, then a low-res
 * nearest upscale of chunky 12-px pixels, 4 bits per channel with a 4×4 Bayer dither, muted saturation and a light grain.
 * One warm directional key and a grey ambient, no shadow, flat mid-grey background, no outline.
 */
const LIGHTS: StyleLightSpec[] = [
  { id: 'key', label: 'Key', kind: 'directional', color: '#fff4e0', intensity: 3, azimuth: 95, elevation: 40, softness: 0, shadow: false },
  { id: 'ambient', label: 'Ambient', kind: 'ambient', color: '#7a7f8a', intensity: 1.7 },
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
    numParam('post:retro', 'size', 'Pixel size', 12, 1, 24, 1, { integer: true, unit: 'px', primary: true, description: 'Width of one low-res pixel in output px (12 ≈ a 90-pixel-wide frame at 1080).' }),
    numParam('post:retro', 'bits', 'Colour depth', 4, 2, 8, 1, { integer: true, unit: 'bits', primary: true, description: 'Bits per channel (5 = PS1 15-bit colour; 4 gives the limited palette of the look).' }),
    numParam('post:retro', 'dither', 'Dither', 0.3, 0, 1, 0.01, { primary: true, description: '4×4 Bayer dither before the colour reduction (hides banding).' }),
    boolParam('post:retro', 'ditherBackground', 'Dither background', false, { description: 'Off keeps the background a plain flat colour (dither and grain only on the content).' }),
    numParam('post:retro', 'saturation', 'Saturation', 0.7, 0, 1.5, 0.01, { description: 'Muted palette of the era.' }),
    numParam('post:retro', 'gamma', 'Gamma lift', 1.08, 0.6, 1.6, 0.01, { description: 'Lifts the mid-tones (CRT-era brightness).' }),
    numParam('post:retro', 'grain', 'Grain', 0.008, 0, 0.1, 0.005),
    numParam('post:retro', 'grainFps', 'Grain rate', 12, 0, 30, 1, { integer: true, unit: 'fps', description: '0 keeps the grain still.' }),
    boolParam('post:retro', 'aligned', 'Pixel-aligned', true, { description: 'Pins the grid to the content so it does not swim when the camera pans.' }),
    selectParam('material', 'shading', 'Shading', 'facets', [
      { value: 'facets', label: 'Coarse facets (any mesh)' },
      { value: 'flat', label: 'Flat (mesh triangles)' },
      { value: 'smooth', label: 'Smooth (Gouraud-like)' },
    ], { primary: true }),
    numParam('material', 'snap', 'Vertex snap', 1, 0, 1, 0.01, { primary: true, description: 'Vertices snap to the low-res pixel grid (the PS1 wobble when things move).' }),
    numParam('material', 'affine', 'Texture warp', 0.7, 0, 1, 0.01, { description: 'Affine (not perspective-correct) texture mapping.' }),
    numParam('material', 'facets', 'Facet count', 8, 2, 32, 1, { integer: true, primary: true, description: 'Latitude bands of the facet lattice (twice as many around); lower = chunkier low-poly look; even counts keep box faces exact.' }),
    numParam('material', 'facetTone', 'Facet tone variation', 0.06, 0, 0.3, 0.01, { description: 'Flat brightness variation per facet (hand-painted low-res texture feel).' }),
    numParam('material', 'texels', 'Texel density', 10, 2, 64, 1, { unit: '/m', description: 'Size of the chunky surface noise that stands in for a low-res texture.' }),
    numParam('material', 'texelNoise', 'Texel noise', 0, 0, 0.5, 0.01, { description: 'Brightness variation of object-space texels (0 = off; facets carry the variation by default).' }),
    ...lightParams(LIGHTS[0]!, ['intensity']),
    ...lightParams(LIGHTS[1]!),
    ...shadowParams({ type: 'none', strength: 0.4 }, ['none', 'contact', 'flat']),
    ...backgroundParams({ color: RETRO_BACKGROUND, dark: '#3a3a3e' }, [], ['color']),
  ],
}
