import { backgroundParams, boolParam, colorParam, lightParams, numParam, selectParam, shadowParams, type StyleDef, type StyleLightSpec } from '../params.js'

/**
 * Objects afloat on an open sea (after three.js `webgl_shaders_ocean`): the objects keep their authored materials,
 * lit by the sun (the key light, which also places the sun in the sky) and a sky fill; an animated water plane 40×
 * the content bounds with procedural waves, sun glint and a fresnel mirror reflection of the sky and the objects; a
 * Preetham sky with drifting clouds as the background; ACES tone mapping and a faint bloom. Deterministic in the
 * stage time.
 */
const LIGHTS: StyleLightSpec[] = [
  { id: 'key', label: 'Sun', kind: 'directional', color: '#fff0dc', intensity: 3.2, azimuth: -160, elevation: 26, follow: true, softness: 0.2, shadow: true },
  { id: 'sky', label: 'Sky fill', kind: 'hemisphere', color: '#cfe3f7', intensity: 2.2, groundColor: '#2f6f7c' },
  { id: 'fill', label: 'Front fill', kind: 'directional', color: '#f2f6ff', intensity: 1.1, azimuth: 40, elevation: 30, follow: true, softness: 0, shadow: false },
]

export const oceanStyle: StyleDef = {
  id: 'ocean',
  label: 'Ocean',
  description: 'Objects afloat on an animated sea with sun glint and reflections under an open sky.',
  lights: LIGHTS,
  defaults: {
    background: { color: '#9fb9cf', dark: '#0b2229' },
    light: { azimuth: -160, elevation: 26, followCamera: true },
    shadow: 'contact',
    outline: { enabled: false, width: 1, crease: 35, color: '#0b2229' },
  },
  params: [
    colorParam('material', 'waterColor', 'Water colour', '#0f6f8a', { primary: true }),
    numParam('material', 'scatter', 'Water brightness', 0.42, 0, 3, 0.01, { description: 'Brightness of the light scattered up from inside the water (what a steep view sees).' }),
    numParam('material', 'skyTint', 'Sky tint', 0.45, 0, 1, 0.01, { description: 'How much the sky colour tints the water body.' }),
    numParam('material', 'waveShading', 'Wave shading', 0.35, 0, 1, 0.01, { description: 'Light and dark on the ripple slopes, seen from above.' }),
    numParam('material', 'sheen', 'Sun sheen', 0.12, 0, 2, 0.01, { description: 'Broad sun sparkle around the glint path.' }),
    numParam('material', 'waveScale', 'Wave scale', 1, 0.1, 5, 0.01, { primary: true, unit: 'x', description: 'Wavelength relative to the content size.' }),
    numParam('material', 'waveSpeed', 'Wave speed', 1, 0, 4, 0.01, { unit: 'x' }),
    numParam('material', 'waveHeight', 'Wave strength', 0.7, 0, 2, 0.01, { description: 'Slope of the ripples (normal strength).' }),
    numParam('material', 'distortion', 'Reflection distortion', 3.7, 0, 20, 0.1, { primary: true }),
    selectParam('material', 'reflection', 'Reflection', 'mirror', [
      { value: 'mirror', label: 'Mirror (sky and objects)' },
      { value: 'sky', label: 'Sky only' },
    ], { description: 'Mirror renders the scene a second time from below the water.' }),
    numParam('material', 'reflectionResolution', 'Reflection resolution', 0.5, 0.25, 1, 0.05, { unit: 'x' }),
    numParam('material', 'reflectivity', 'Reflectivity', 0.02, 0, 0.3, 0.005, { description: 'Fresnel reflectance looking straight down.' }),
    numParam('material', 'specPower', 'Glint sharpness', 140, 10, 600, 1),
    numParam('material', 'specIntensity', 'Glint strength', 2.2, 0, 6, 0.05),
    numParam('material', 'waterline', 'Waterline', 0.12, 0, 0.6, 0.01, { description: 'Water height above the content bottom, as a fraction of its height.' }),
    boolParam('material', 'bob', 'Bob', true, { description: 'The sea rises and falls gently around the content.' }),
    numParam('material', 'bobAmount', 'Bob amount', 0.025, 0, 0.2, 0.001, { description: 'Fraction of the content height.' }),
    numParam('material', 'bobPeriod', 'Bob period', 4, 0.5, 20, 0.1, { unit: 's' }),
    numParam('material', 'extent', 'Sea size', 40, 5, 200, 1, { unit: 'x', description: 'Water plane size in content sizes.' }),
    ...lightParams(LIGHTS[0]!, ['azimuth', 'elevation']),
    ...lightParams(LIGHTS[1]!),
    ...lightParams(LIGHTS[2]!),
    ...shadowParams({ type: 'contact', strength: 0.9 }, ['contact', 'none']),
    colorParam('shadow', 'color', 'Contact colour', '#021015'),
    numParam('shadow', 'size', 'Contact size', 1.6, 0.3, 3, 0.01, { unit: 'x' }),
    ...backgroundParams({ color: '#9fb9cf', dark: '#0b2229' }),
    numParam('background', 'turbidity', 'Turbidity', 3.5, 1, 20, 0.1, { primary: true }),
    numParam('background', 'rayleigh', 'Rayleigh', 2.5, 0, 4, 0.01),
    numParam('background', 'mieCoefficient', 'Mie coefficient', 0.005, 0, 0.1, 0.001),
    numParam('background', 'mieG', 'Mie directional', 0.8, 0, 0.999, 0.001),
    numParam('background', 'skyBrightness', 'Sky brightness', 0.22, 0, 4, 0.01, { unit: 'x' }),
    boolParam('background', 'sunDisc', 'Sun disc', true),
    numParam('background', 'cloudCoverage', 'Cloud coverage', 0.35, 0, 1, 0.01),
    numParam('background', 'cloudDensity', 'Cloud density', 0.5, 0, 1, 0.01),
    numParam('background', 'cloudElevation', 'Cloud elevation', 0.5, 0, 1, 0.01),
    numParam('background', 'cloudSpeed', 'Cloud speed', 1, 0, 10, 0.1, { unit: 'x' }),
    numParam('post:tone', 'exposure', 'Exposure', 0.8, 0.05, 3, 0.01, { primary: true, description: 'ACES filmic tone mapping exposure.' }),
    boolParam('post:bloom', 'on', 'Bloom', true),
    numParam('post:bloom', 'strength', 'Bloom strength', 0.12, 0, 2, 0.01),
    numParam('post:bloom', 'radius', 'Bloom radius', 0.2, 0, 1, 0.01),
    numParam('post:bloom', 'threshold', 'Bloom threshold', 1.2, 0, 2, 0.01),
  ],
}
