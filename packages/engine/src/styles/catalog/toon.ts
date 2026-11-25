import { backgroundParams, boolParam, colorParam, lightParams, numParam, outlineParams, shadowParams, type StyleDef, type StyleLightSpec } from '../params.js'

/**
 * Cel shading: half-Lambert diffuse from the key cut into 2–5 flat bands (edge softness adjustable), the shade a
 * tinted multiply of the base colour (not just darker), a hard specular spot, a camera-relative rim light, a soft
 * contact shadow on a sky-to-sand gradient and a bold ink outline. The materials are unlit (the key and rim are
 * uniforms read by the shader); the key also casts the shadow-map shadow when the shadow type is `soft`.
 */
const LIGHTS: StyleLightSpec[] = [
  { id: 'key', label: 'Key', kind: 'directional', color: '#fff6e8', intensity: 1, azimuth: -40, elevation: 52, softness: 0.25, shadow: true },
  { id: 'rim', label: 'Rim', kind: 'directional', color: '#ffffff', intensity: 0.9, azimuth: -150, elevation: 35, follow: true, softness: 0, shadow: false },
]

export const TOON_OUTLINE = { enabled: true, width: 4, crease: 50, color: '#1b1424' }

export const toonStyle: StyleDef = {
  id: 'toon',
  label: 'Toon',
  description: 'Banded cel shading with a tinted shade, a hard highlight, a rim light and an ink outline.',
  lights: LIGHTS,
  defaults: {
    background: { color: '#bfe3f3', dark: '#2b2346' },
    light: { azimuth: -40, elevation: 52, followCamera: false },
    shadow: 'contact',
    outline: TOON_OUTLINE,
  },
  params: [
    numParam('material', 'bands', 'Bands', 3, 2, 5, 1, { integer: true, primary: true, description: 'Number of flat tones between the shade and the lit side.' }),
    numParam('material', 'softness', 'Band softness', 0.04, 0, 1, 0.01, { description: '0 is a one-pixel edge between bands; 1 a smooth ramp.' }),
    numParam('material', 'wrap', 'Light wrap', 0.5, 0, 1, 0.01, { description: 'Half-Lambert wrap: how far the light reaches around the form.' }),
    numParam('material', 'threshold', 'Shade threshold', 0.5, 0.1, 0.9, 0.01, { description: 'Moves the band edges toward the lit (higher) or shaded side.' }),
    colorParam('material', 'shadeColor', 'Shade tint', '#8c7aa0', { primary: true, description: 'Multiplies the base colour in the darkest band.' }),
    numParam('material', 'shade', 'Shade depth', 0.85, 0, 1, 0.01, { description: 'How far the darkest band goes toward the tinted shade.' }),
    numParam('material', 'lit', 'Lit brightness', 1.05, 0.5, 1.5, 0.01, { unit: 'x' }),
    numParam('material', 'saturation', 'Shade saturation', 1.4, 0.5, 2, 0.01, { unit: 'x', description: 'Saturation of the shaded tones (cel shade is usually richer than the lit side).' }),
    numParam('material', 'specSize', 'Highlight size', 0.12, 0, 1, 0.01, { primary: true }),
    numParam('material', 'specStrength', 'Highlight strength', 0.85, 0, 1, 0.01),
    colorParam('material', 'specColor', 'Highlight colour', '#ffffff'),
    numParam('material', 'rimWidth', 'Rim width', 0.4, 0, 1, 0.01, { primary: true }),
    numParam('material', 'rimSoftness', 'Rim softness', 0.08, 0, 0.5, 0.01),
    numParam('material', 'rimStrength', 'Rim strength', 0.75, 0, 1, 0.01),
    boolParam('material', 'rimLitOnly', 'Rim only toward the rim light', true),
    ...lightParams(LIGHTS[0]!, ['azimuth', 'elevation']),
    ...lightParams(LIGHTS[1]!),
    ...shadowParams({ type: 'contact', strength: 0.45 }, ['contact', 'soft', 'flat', 'none']),
    colorParam('shadow', 'color', 'Shadow colour', '#3a3060'),
    ...backgroundParams({ kind: 'linear', color: '#bfe3f3', color2: '#f4e3a8', dark: '#2b2346', angle: 0 }, ['solid', 'linear', 'radial'], ['color']),
    ...outlineParams(TOON_OUTLINE, ['on', 'width']),
    boolParam('post:grade', 'on', 'Colour pop', true),
    numParam('post:grade', 'saturation', 'Saturation', 1.08, 0, 2, 0.01, { unit: 'x' }),
    numParam('post:grade', 'contrast', 'Contrast', 1.04, 0.5, 1.5, 0.01, { unit: 'x' }),
  ],
}
