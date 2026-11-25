import { backgroundParams, boolParam, colorParam, numParam, outlineParams, type StyleDef } from '../params.js'

/**
 * Sci-fi hologram: unlit, additive, double-sided glow (darker back faces) with a fresnel edge, scanlines that scroll
 * up the content, a sweeping scan band, flicker and vertical glitch slices that shift sideways in bursts, over a
 * dark radial backdrop with a glowing grid floor and projector ring; bloom, chromatic shift and a fine screen scan
 * in post. Every animated term is a pure function of the stage time. No lights, no shadow.
 */
export const HOLOGRAM_COLOR = '#38e1ff'

export const hologramStyle: StyleDef = {
  id: 'hologram',
  label: 'Hologram',
  description: 'Glowing fresnel edges, scanlines, flicker and glitch slices, with bloom on a dark grid.',
  lights: [],
  defaults: {
    background: { color: '#0b1a2a', dark: '#02040a' },
    light: { azimuth: -30, elevation: 62, followCamera: false },
    shadow: 'none',
    outline: { enabled: false, width: 1, crease: 35, color: HOLOGRAM_COLOR },
  },
  params: [
    colorParam('material', 'color', 'Glow colour', HOLOGRAM_COLOR, { primary: true }),
    numParam('material', 'opacity', 'Body opacity', 0.1, 0, 1, 0.01, { description: 'Glow of the faces that look at the camera.' }),
    numParam('material', 'rimPower', 'Rim sharpness', 2.2, 0.5, 6, 0.05, { primary: true, description: 'Fresnel power: higher keeps the glow on the silhouette.' }),
    numParam('material', 'rimIntensity', 'Rim intensity', 1.6, 0, 4, 0.05),
    numParam('material', 'hot', 'White-hot edge', 0.2, 0, 1, 0.01, { description: 'How far the brightest edge goes toward white.' }),
    numParam('material', 'backFace', 'Back faces', 0.25, 0, 1, 0.01, { description: 'Brightness of the inside (back) faces.' }),
    numParam('material', 'intensity', 'Brightness', 1, 0, 3, 0.05, { unit: 'x' }),
    numParam('material', 'detail', 'Surface detail', 0.6, 0, 1, 0.01, { description: 'How much the source luminance (colours, textures) modulates the glow.' }),
    numParam('material', 'tint', 'Source tint', 0.15, 0, 1, 0.01, { description: 'How much of the source hue tints the glow colour.' }),
    numParam('material', 'scanDensity', 'Scanlines', 90, 5, 300, 1, { primary: true, description: 'Lines over the content height.' }),
    numParam('material', 'scanSpeed', 'Scanline speed', 0.6, -5, 5, 0.05, { unit: 'lines/s', description: 'Lines scrolled per second (negative scrolls down).' }),
    numParam('material', 'scanThickness', 'Scanline thickness', 0.45, 0.05, 0.95, 0.01),
    numParam('material', 'scanContrast', 'Scanline contrast', 0.6, 0, 1, 0.01),
    boolParam('material', 'sweep', 'Sweep band', true),
    numParam('material', 'sweepSpeed', 'Sweep speed', 0.35, 0, 4, 0.01, { unit: '/s', description: 'Passes over the content per second.' }),
    numParam('material', 'sweepWidth', 'Sweep width', 0.08, 0.01, 0.5, 0.01),
    numParam('material', 'sweepStrength', 'Sweep strength', 1.2, 0, 3, 0.05),
    numParam('material', 'flicker', 'Flicker', 0.15, 0, 1, 0.01, { primary: true }),
    numParam('material', 'flickerRate', 'Flicker rate', 14, 0, 60, 0.5, { unit: 'Hz' }),
    numParam('material', 'glitch', 'Glitch', 0.35, 0, 1, 0.01, { primary: true, description: 'How often slices jump sideways.' }),
    numParam('material', 'glitchRate', 'Glitch rate', 3, 0, 20, 0.1, { unit: 'Hz' }),
    numParam('material', 'glitchSlices', 'Glitch slices', 24, 2, 120, 1, { integer: true, description: 'Slices over the content height.' }),
    numParam('material', 'glitchOffset', 'Glitch offset', 0.05, 0, 0.3, 0.005, { description: 'Largest sideways jump, as a fraction of the content height.' }),
    ...backgroundParams({ kind: 'radial', color: '#0b1a2a', color2: '#02040a', dark: '#02040a', angle: 0 }, ['solid', 'linear', 'radial'], ['color']),
    boolParam('background', 'grid', 'Grid floor', true),
    numParam('background', 'gridOpacity', 'Grid opacity', 0.35, 0, 1, 0.01),
    numParam('background', 'gridSize', 'Grid cell', 0.2, 0.02, 2, 0.01, { description: 'Cell size as a fraction of the content height.' }),
    numParam('background', 'gridExtent', 'Grid extent', 3, 1, 10, 0.1, { unit: 'x', description: 'Fade radius in content radii.' }),
    numParam('background', 'ring', 'Projector ring', 0.8, 0, 2, 0.01),
    ...outlineParams({ enabled: false, width: 1, crease: 35, color: HOLOGRAM_COLOR }),
    boolParam('post:bloom', 'on', 'Bloom', true),
    numParam('post:bloom', 'strength', 'Bloom strength', 0.55, 0, 3, 0.01, { primary: true }),
    numParam('post:bloom', 'radius', 'Bloom radius', 0.45, 0, 1, 0.01),
    numParam('post:bloom', 'threshold', 'Bloom threshold', 0.06, 0, 1, 0.01),
    boolParam('post:chroma', 'on', 'Chromatic shift', true),
    numParam('post:chroma', 'amount', 'Shift', 1.5, 0, 8, 0.1, { unit: 'px' }),
    numParam('post:crt', 'strength', 'Screen scan', 0.12, 0, 1, 0.01),
    numParam('post:crt', 'period', 'Screen scan period', 3, 2, 12, 1, { unit: 'px', integer: true }),
  ],
}
