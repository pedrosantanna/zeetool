import { LOOK_DEFAULTS } from '../../schema/look.js'
import { backgroundParams, boolParam, colorParam, lightParams, numParam, selectParam, shadowParams, type StyleDef, type StyleLightSpec } from '../params.js'

/**
 * Hand-made isometric pixel art (reference S03). Not a lit render seen through a pixel filter: each surface takes one
 * of three or four flat tones of its own hue BEFORE the grid (top lightest, lit side mid, far side dark, a deepest
 * tone for faces turned away), the ramp shifting hue as it darkens (warm light, cool shade). The post stage samples
 * the scene on a grid of whole output pixels, draws a one-pixel near-black navy silhouette line, darker-hue lines on
 * interior creases and a lighter line on top front edges, and can snap the colours to N levels or a built-in palette.
 * Unlit materials driven by the key light's direction; no ground; solid taupe background. It keeps the source colour,
 * texture map and vertex colours (tones are derived from them).
 */
const LIGHTS: StyleLightSpec[] = [
  { id: 'key', label: 'Key', kind: 'directional', color: '#fff3e0', intensity: 1, azimuth: -50, elevation: 55, follow: true, softness: 0, shadow: false },
]

/** Built-in palettes (sRGB #rrggbb), original to Zee Tool, tuned to the mid-saturation range of isometric prop sprites. */
export const SPRITE_PALETTES: Readonly<Record<string, readonly string[]>> = {
  props: ['#1a1a2e', '#4a3a5c', '#8a4a50', '#c0583a', '#e88f4a', '#f2c878', '#f6ead0', '#5e7a8c', '#4a56a0', '#8c82c8', '#3f8a5a', '#8fbf6a', '#7a5a46', '#b0a89a', '#e9ece8', '#d65a62'],
  ember: ['#241a2e', '#4d2f45', '#7d3a3f', '#b5523a', '#e07a3c', '#f0a84e', '#f8d98a', '#fff3d6', '#3a4a6a', '#5a78a8', '#86a8c8', '#6a8a52', '#a8b868', '#8a6a52', '#c8b8a0', '#d8d4cc'],
}
export const SPRITE_PALETTE_SIZE = 16

export const SPRITE_BACKGROUND = '#968d80'
export const SPRITE_DARK = '#4b463f'

export const spriteStyle: StyleDef = {
  id: 'sprite',
  label: 'Sprite',
  description: 'Isometric pixel-art sprite: three or four flat hue-shifted tones per surface, a dark one-pixel outline and creases drawn on the pixel grid.',
  lights: LIGHTS,
  defaults: {
    background: { color: SPRITE_BACKGROUND, dark: SPRITE_DARK },
    light: { azimuth: -50, elevation: 55, followCamera: true },
    shadow: 'none',
    outline: { ...LOOK_DEFAULTS.outline, enabled: false },
  },
  params: [
    // Grid.
    numParam('post:pixel', 'size', 'Pixel size', 5, 1, 16, 1, { integer: true, unit: 'px', primary: true, description: 'Width of one sprite pixel in output px (5 shows about 216 pixels across a 1080 px render; the same in the viewport and in renders).' }),
    boolParam('post:pixel', 'aligned', 'Pixel-aligned', true, { description: 'Pins the grid to the content so it does not swim when the camera pans.' }),
    // Tones.
    numParam('material', 'tones', 'Tones per surface', 4, 3, 4, 1, { integer: true, primary: true, description: 'Three: light, mid, dark. Four adds a deepest tone for faces turned well away from the light.' }),
    numParam('material', 'litThreshold', 'Light tone from', 0.84, 0, 1.2, 0.01, { description: 'N·L at or above which a curved surface takes the lightest tone (top faces always do).' }),
    numParam('material', 'midThreshold', 'Mid tone from', 0.34, -1, 1, 0.01, { description: 'N·L at or above which a surface takes the mid tone, which is the source colour.' }),
    numParam('material', 'deepThreshold', 'Deep tone below', -0.55, -1, 1, 0.01, { description: 'N·L below which a surface takes the fourth tone (four tones only).' }),
    numParam('material', 'topThreshold', 'Top face from', 0.85, 0, 1, 0.01, { description: 'Surface normal against the up axis at or above which a face counts as a top face.' }),
    numParam('material', 'facet', 'Faceted normals', 0, 0, 1, 0.01, { description: 'Mixes in the face normal, so a curved surface steps with its facets.' }),
    numParam('material', 'topHue', 'Light hue shift (pale colours)', 12, 0, 40, 1, { unit: 'deg', description: 'Degrees the lightest tone turns toward the warm hue on pale colours; saturated colours keep their hue.' }),
    numParam('material', 'topTarget', 'Warm hue', 50, 0, 360, 1, { unit: 'deg', description: 'Hue the light tone leans toward (yellow).' }),
    numParam('material', 'topSaturation', 'Light saturation', 0.88, 0, 1.5, 0.01),
    numParam('material', 'topValue', 'Light value', 1.08, 0.8, 1.6, 0.01),
    numParam('material', 'midValue', 'Mid value', 0.9, 0.5, 1.2, 0.01, { description: 'Brightness of the mid tone relative to the source colour (leaves room for the light tone above it).' }),
    numParam('material', 'shadeHue', 'Shade hue shift', 22, 0, 90, 1, { unit: 'deg', primary: true, description: 'Degrees the dark tone turns toward the shade hue (orange goes red-brown, blue goes violet).' }),
    numParam('material', 'shadeTarget', 'Warm shade hue', 320, 0, 360, 1, { unit: 'deg', description: 'Hue the shade of warm colours (red to yellow) leans toward: red-plum.' }),
    numParam('material', 'coolTarget', 'Cool shade hue', 245, 0, 360, 1, { unit: 'deg', description: 'Hue the shade of cool colours (green, blue, violet) leans toward: navy.' }),
    numParam('material', 'darkValue', 'Dark value', 0.66, 0.1, 1, 0.01),
    numParam('material', 'darkSaturation', 'Dark saturation', 1.1, 0, 1.6, 0.01),
    numParam('material', 'deepValue', 'Deep value', 0.5, 0.05, 1, 0.01),
    colorParam('material', 'shadeColor', 'Shade colour', '#5a5aa0', { description: 'Cool colour the shade tones are tinted toward (it gives neutrals a hue).' }),
    numParam('material', 'neutralTint', 'Neutral shade tint', 0.45, 0, 1, 0.01, { description: 'Extra tint toward the shade colour on desaturated surfaces (white goes lavender-blue, not grey).' }),
    numParam('material', 'shadeTint', 'Shade tint', 0.05, 0, 1, 0.01),
    numParam('material', 'ceiling', 'Value ceiling', 0.94, 0.5, 1, 0.01, { description: 'Largest value (brightness) a tone may reach: keeps whites off pure white.' }),
    numParam('material', 'floor', 'Value floor', 0.12, 0, 0.5, 0.01, { description: 'Smallest value a tone may reach: keeps shade off pure black.' }),
    // Key light.
    ...lightParams(LIGHTS[0]!, ['azimuth', 'elevation']).filter((p) => p.key !== 'intensity'),
    // Outline and lines, drawn on the grid.
    boolParam('post:outline', 'on', 'Outline', true, { primary: true, description: 'One-pixel line on the silhouette and where a part passes in front of another.' }),
    colorParam('post:outline', 'color', 'Outline colour', '#1a1a2e'),
    numParam('post:outline', 'tint', 'Outline hue', 0, 0, 1, 0.01, { description: 'Mixes the outline toward a darkened local colour.' }),
    numParam('post:outline', 'depth', 'Depth jump', 0.04, 0.001, 0.5, 0.001, { description: 'Relative depth jump that counts as a part passing in front of another.' }),
    boolParam('post:crease', 'on', 'Crease lines', true, { description: 'Darker-hue lines where two faces of one part meet.' }),
    numParam('post:crease', 'angle', 'Crease angle', 40, 1, 180, 1, { unit: 'deg', description: 'Normals meeting at this angle or more draw an inner line.' }),
    numParam('post:crease', 'darkness', 'Crease darkness', 0.45, 0.1, 1, 0.01, { description: 'Value of the crease line relative to the surface colour.' }),
    numParam('post:highlight', 'amount', 'Edge highlight', 0.6, 0, 1, 0.01, { primary: true, description: 'Lightens the one-pixel line on top front edges (0 = none).' }),
    colorParam('post:highlight', 'color', 'Highlight colour', '#fff8e6'),
    // Palette.
    selectParam('post:palette', 'mode', 'Palette', 'off', [
      { value: 'off', label: 'Off (clean colours)' },
      { value: 'levels', label: 'Levels per channel' },
      { value: 'props', label: 'Props (16)' },
      { value: 'ember', label: 'Ember (16)' },
    ], { primary: true }),
    numParam('post:palette', 'levels', 'Levels per channel', 6, 2, 16, 1, { integer: true, description: 'Used with "Levels per channel".' }),
    // Ground and background.
    ...shadowParams({ type: 'none', strength: 0.4 }, ['none', 'flat', 'soft']),
    ...backgroundParams({ color: SPRITE_BACKGROUND, dark: SPRITE_DARK }, [], ['color']),
  ],
}
