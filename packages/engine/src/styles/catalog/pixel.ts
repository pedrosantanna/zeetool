import { LOOK_DEFAULTS } from '../../schema/look.js'
import { backgroundParams, boolParam, lightParams, numParam, shadowParams, type StyleDef, type StyleLightSpec } from '../params.js'

/**
 * three.js `webgpu_postprocessing_pixel` (Kody King, MIT) look: the scene point-sampled on a grid of chunky pixels
 * (6 output px), Phong shading, a warm key whose hard shadow map lands on a shadow-catcher ground (pixel-crisp contact shadows,
 * as on the example's floor) and on the content itself, a high cool ambient so shadows stay readable, a tight warm spot accent, a neutral solid background, and the example's edge rule computed on the low-res grid: depth jumps darken the near side
 * (0.4), creases between faces brighten the side facing the bias normal (0.3). The grid is pinned to the content so
 * it does not swim when the camera pans (the example's pixel-aligned frustum).
 */
const LIGHTS: StyleLightSpec[] = [
  { id: 'key', label: 'Key', kind: 'directional', color: '#fffecd', intensity: 1.5, azimuth: -40, elevation: 48, softness: 0, shadow: true },
  { id: 'ambient', label: 'Ambient', kind: 'ambient', color: '#757f8e', intensity: 3 },
  { id: 'spot', label: 'Accent spot', kind: 'spot', color: '#ffc100', intensity: 2.5, azimuth: 100, elevation: 40, softness: 0.35, angle: 16, shadow: false },
]

/** Neutral cool grey (the example's navy `#151729` hides the shadows without its checker floor). */
export const PIXEL_BACKGROUND = '#5d6170'
export const PIXEL_DARK = '#1b1d27'

export const pixelStyle: StyleDef = {
  id: 'pixel',
  label: 'Pixel',
  description: 'Chunky pixels with normal and depth edge highlights.',
  lights: LIGHTS,
  defaults: {
    background: { color: PIXEL_BACKGROUND, dark: PIXEL_DARK },
    light: { azimuth: -40, elevation: 48, followCamera: false },
    shadow: 'soft',
    outline: { ...LOOK_DEFAULTS.outline, enabled: false },
  },
  params: [
    // Post: pixelation and edges (the example's three controls, plus pixel alignment).
    numParam('post:pixel', 'size', 'Pixel size', 6, 1, 16, 1, { integer: true, unit: 'px', primary: true, description: 'Width of one pixel in output px (the same in the viewport and in renders).' }),
    numParam('post:pixel', 'normalEdge', 'Normal edge strength', 0.3, 0, 2, 0.01, { primary: true, description: 'Brightens the side of a crease that faces the bias normal.' }),
    numParam('post:pixel', 'depthEdge', 'Depth edge strength', 0.4, 0, 1, 0.01, { primary: true, description: 'Darkens the near side of a depth jump (silhouettes).' }),
    numParam('post:pixel', 'depthScale', 'Depth edge reach', 1, 0.1, 4, 0.05, { description: 'Depth jump that counts as an edge, relative to the content size.' }),
    boolParam('post:pixel', 'aligned', 'Pixel-aligned', true, { description: 'Pins the grid to the content so it does not swim when the camera pans.' }),
    // Material: Phong, as in the example.
    numParam('material', 'shininess', 'Shininess', 10, 0, 100, 1),
    numParam('material', 'specular', 'Specular', 0.25, 0, 1, 0.01, { description: 'Strength of the Phong highlight.' }),
    numParam('material', 'emissive', 'Self-illumination', 0, 0, 1, 0.01, { description: 'Adds the base colour as emission (the example crystal glows).' }),
    boolParam('material', 'flat', 'Flat shading', false, { description: 'Faceted normals (crystals, low-poly props).' }),
    ...lightParams(LIGHTS[0]!, ['intensity']),
    ...lightParams(LIGHTS[1]!),
    ...lightParams(LIGHTS[2]!),
    ...shadowParams({ type: 'soft', strength: 0.6 }, ['soft', 'flat', 'contact', 'none']),
    ...backgroundParams({ color: PIXEL_BACKGROUND, dark: PIXEL_DARK }, [], ['color']),
  ],
}
