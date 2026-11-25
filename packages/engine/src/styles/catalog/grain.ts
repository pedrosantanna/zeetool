import { backgroundParams, boolParam, colorParam, numParam, outlineParams, shadowParams, type StyleDef, type StyleLightSpec } from '../params.js'

const LIGHTS: StyleLightSpec[] = [
  { id: 'key', label: 'Key', kind: 'directional', color: '#FFF0E0', intensity: 1, azimuth: -62, elevation: 22, softness: 0.1, shadow: true },
  { id: 'ambient', label: 'Bounce', kind: 'ambient', color: '#7A0A14', intensity: 0.5 },
]

/**
 * Grainy gradient poster (image 5): smooth two-tone gradient shading with a noise-dithered terminator, shade colours
 * pushed toward the warm bounce, a long hard cast shadow from a low key, a red radial background with a big disc
 * behind the subject, and film grain weighted to the shade (stable: a pure function of the frame index).
 */
export const grainStyle: StyleDef = {
  id: 'grain',
  label: 'Grain',
  description: 'Saturated poster gradients broken up by film grain in the shade, with a long hard shadow.',
  lights: LIGHTS,
  defaults: {
    background: { color: '#D10024', dark: '#4A0610' },
    light: { azimuth: -62, elevation: 22, followCamera: false },
    shadow: 'soft',
    outline: { enabled: false, width: 1, crease: 35, color: '#2A0508' },
  },
  params: [
    numParam('material', 'softness', 'Gradient softness', 0.6, 0.05, 2, 0.01, { primary: true, description: 'Width of the light-to-shade gradient (in N·L).' }),
    numParam('material', 'bias', 'Gradient bias', 0, -0.5, 0.5, 0.01, { description: 'Moves the terminator toward the light (+) or the shade (−).' }),
    numParam('material', 'shade', 'Shade', 0.3, 0, 1, 0.01, { primary: true, description: 'Brightness of the shade relative to the base colour.' }),
    numParam('material', 'saturation', 'Shade saturation', 0.45, 0, 1, 0.01, { description: 'Extra saturation in the shade (hue-shifted, poster shade).' }),
    numParam('material', 'dither', 'Terminator dither', 0.45, 0, 1, 0.01, { description: 'Noise that breaks up the terminator into grain.' }),
    numParam('material', 'height', 'Height darkening', 0.3, 0, 1, 0.01, { description: 'Darkens the lower part of each object (vertical gradient).' }),
    numParam('light:key', 'azimuth', 'Key azimuth', -62, -180, 180, 1, { unit: 'deg', primary: true }),
    numParam('light:key', 'elevation', 'Key elevation', 22, 1, 90, 1, { unit: 'deg', primary: true, description: 'Low keys cast long shadows.' }),
    boolParam('light:key', 'follow', 'Key follows camera', false),
    colorParam('light:key', 'color', 'Key colour', '#FFF0E0', { description: 'Tint of the lit side.' }),
    boolParam('light:key', 'shadow', 'Self shadows', true, { description: 'Parts shadow each other with the key’s shadow map.' }),
    numParam('light:key', 'softness', 'Shadow softness', 0.1, 0, 1, 0.01),
    colorParam('light:ambient', 'color', 'Bounce colour', '#7A0A14', { description: 'Warm bounce the shade is pushed toward.' }),
    numParam('light:ambient', 'intensity', 'Bounce amount', 0.5, 0, 1, 0.01),
    ...shadowParams({ type: 'soft', strength: 0.7 }, ['soft', 'flat', 'none'], ['strength']),
    colorParam('shadow', 'color', 'Shadow colour', '#4A0610'),
    ...backgroundParams({ kind: 'radial', color: '#D10024', color2: '#7A0A14', dark: '#4A0610' }, ['solid', 'radial'], ['color']),
    boolParam('background', 'circle', 'Disc', true, { description: 'A big flat disc behind the subject.' }),
    colorParam('background', 'circleColor', 'Disc colour', '#8F1020'),
    numParam('background', 'circleSize', 'Disc size', 0.55, 0, 1.5, 0.01, { description: 'Diameter as a fraction of the frame height.' }),
    numParam('background', 'circleX', 'Disc x', 0.5, 0, 1, 0.01),
    numParam('background', 'circleY', 'Disc y', 0.5, 0, 1, 0.01),
    numParam('background', 'circleShade', 'Disc gradient', 0.35, 0, 1, 0.01, { description: 'Darkens the disc toward its lower left.' }),
    ...outlineParams({ enabled: false, width: 1, crease: 35, color: '#2A0508' }),
    numParam('post:grain', 'amount', 'Grain', 0.55, 0, 1, 0.01, { primary: true }),
    numParam('post:grain', 'size', 'Grain size', 2, 1, 4, 0.1, { unit: 'px', primary: true }),
    numParam('post:grain', 'shadowBias', 'Grain in shade', 0.7, 0, 1, 0.01, { description: '0 is even grain; 1 keeps highlights clean and the shade gritty.' }),
    numParam('post:grain', 'stipple', 'Stipple', 0.3, 0, 1, 0.01, { description: 'Dark specks in the shade.' }),
    numParam('post:grain', 'chroma', 'Colour grain', 0.3, 0, 1, 0.01),
    boolParam('post:grain', 'animated', 'Animated grain', false, { description: 'Off: the same grain on every frame. On: a new pattern per frame at the grain rate.' }),
    numParam('post:grain', 'fps', 'Grain rate', 12, 1, 60, 1, { unit: 'fps', integer: true }),
    numParam('post:grade', 'lift', 'Lifted blacks', 0.03, 0, 0.1, 0.005),
    colorParam('post:grade', 'liftColor', 'Lift colour', '#1A0206'),
    numParam('post:grade', 'vignette', 'Vignette', 0.1, 0, 0.4, 0.01),
  ],
}

/** Seed of the grain pattern for a stage time: 0 when static, else the frame index at the grain rate. */
export function grainSeed(time: number, fps: number, animated: boolean): number {
  if (!animated || !Number.isFinite(time)) return 0
  const rate = Math.max(1, Math.round(fps))
  // A small epsilon so i / fps (the export frame times) never falls to the previous index by rounding.
  return Math.floor(time * rate + 1e-6)
}
