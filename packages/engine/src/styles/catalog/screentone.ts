import { backgroundParams, boolParam, colorParam, floorParams, lightParams, numParam, outlineParams, selectParam, type StyleDef, type StyleLightSpec } from '../params.js'

const LIGHTS: StyleLightSpec[] = [
  // The hard key from the upper right back: crisp cast and self shadows, and the highlight. Its intensity lifts the lit side.
  { id: 'key', label: 'Key', kind: 'soft', color: '#fff1e2', intensity: 1.2, azimuth: 85, elevation: 50, follow: true, softness: 0.25, shadow: true },
  // The soft light that draws the smooth gradient across each form (wrap Lambert, no shadow); it follows the camera.
  { id: 'body', label: 'Body light', kind: 'directional', color: '#fff4ee', intensity: 1, azimuth: -50, elevation: 55, follow: true, softness: 0.3, shadow: false },
]

const BG = '#0b1b18'
const BG2 = '#2b2724'
const DARK = '#050d0c'
const FLOOR = '#352c27'

/**
 * Vector realism built from stacked shapes (after a screentone illustration): a smooth, muted gradient across every
 * form from a soft wrap light, hard-edged shadow shapes cast by a hard key that multiply the body down to a deep
 * green-black, a lighter second shadow layer, crisp near-white highlights whose falloff and the shadow penumbra
 * dissolve into a 45 degree dot screen and a coarse stipple, a fine sand grain strongest in the mid-tones and faint
 * prismatic streaks like a light leak, on a dark green-black ground with a dark warm floor. No outline.
 */
export const screentoneStyle: StyleDef = {
  id: 'screentone',
  label: 'Screentone',
  description: 'Vector realism: smooth gradients, hard shadow shapes, halftone highlights and grain.',
  lights: LIGHTS,
  defaults: {
    background: { color: BG, dark: DARK },
    light: { azimuth: 85, elevation: 50, followCamera: true },
    shadow: 'soft',
    outline: { enabled: false, width: 1, crease: 40, color: '#050d0c' },
  },
  params: [
    // Body gradient.
    numParam('material', 'mute', 'Mute', 0.7, 0, 1, 0.01, { primary: true, description: 'Desaturates the albedo toward its grey (1 = grey).' }),
    numParam('material', 'accentKeep', 'Accent keep', 0.75, 0, 1, 0.01, { description: 'How much of the mute saturated colours escape, so small accents stay colourful.' }),
    colorParam('material', 'bodyLight', 'Gradient light tint', '#ffffff', { description: 'Multiplies the albedo where the soft light is full.' }),
    colorParam('material', 'bodyDark', 'Gradient dark tint', '#93848b', { description: 'Multiplies the albedo where the soft light fades (mauve to taupe).' }),
    numParam('material', 'wrap', 'Wrap', 0.7, 0, 1.5, 0.01, { description: 'Wrap of the soft light: higher reaches further around the form.' }),
    numParam('material', 'contrast', 'Gradient contrast', 1.3, 0.4, 3, 0.01, { description: 'Power on the gradient: higher darkens the middle.' }),
    numParam('material', 'falloff', 'Surface falloff', 0.35, 0, 0.8, 0.01, { primary: true, description: 'Broad light-to-dark slide across each object, away from the soft light (flat faces too).' }),
    numParam('material', 'exposure', 'Exposure', 1.4, 0.2, 3, 0.01),
    // Hard shadow shapes.
    colorParam('shadow', 'color', 'Shadow colour', '#1c3a33', { primary: true, description: 'Multiplies the body inside a shadow: a deep green-black.' }),
    numParam('shadow', 'depth', 'Shadow depth', 0.92, 0, 1, 0.01, { primary: true, description: '0 shows no shadow shape, 1 the full shadow colour.' }),
    numParam('shadow', 'threshold', 'Terminator', 0.12, -0.5, 0.8, 0.01, { description: 'N·L of the key where self shadow starts.' }),
    numParam('shadow', 'terminatorWidth', 'Terminator width', 0.08, 0.01, 0.8, 0.01, { description: 'Width of the self-shadow transition (the dot band on a form).' }),
    numParam('shadow', 'layer2', 'Second layer', 0.55, 0, 1, 0.01, { primary: true, description: 'Strength of the lighter second shadow shape on the soft light side.' }),
    colorParam('shadow', 'layer2Color', 'Second layer colour', '#6f5b66', { description: 'Multiplies the body inside the second shape.' }),
    numParam('shadow', 'layer2Threshold', 'Second layer threshold', 0.42, 0, 1, 0.01, { description: 'Where on the gradient the second shape ends.' }),
    // Highlights.
    numParam('material', 'highlight', 'Highlight', 1, 0, 1, 0.01, { primary: true, description: 'Opacity of the near-white highlight shapes.' }),
    numParam('material', 'highlightTint', 'Highlight tint', 0.5, 0, 1, 0.01, { description: 'Tints the highlight toward the surface colour (0 = the highlight colour only).' }),
    colorParam('material', 'highlightColor', 'Highlight colour', '#fff7ee'),
    numParam('material', 'highlightThreshold', 'Highlight threshold', 0.72, 0.05, 0.98, 0.01, { description: 'Specular level where the crisp shape starts.' }),
    numParam('material', 'highlightBand', 'Highlight falloff band', 0.22, 0.02, 0.9, 0.01, { description: 'Width of the falloff that dissolves into dots (specular units).' }),
    numParam('material', 'shininess', 'Shininess', 60, 4, 400, 1, { description: 'Tightness of the highlight on a glossy surface.' }),
    numParam('material', 'sourceGloss', 'Gloss from source', 0.7, 0, 1, 0.01, { description: 'How much the authored roughness decides how glossy a part is (matte parts get a smaller, fainter highlight).' }),
    numParam('material', 'highlightDots', 'Highlight dots', 1, 0, 1, 0.01, { description: 'Dot screen in the highlight falloff (0 = a crisp edge only).' }),
    // Dot screen and stipple.
    numParam('material', 'dotPitch', 'Dot pitch', 6, 2, 20, 0.5, { unit: 'px', primary: true, description: 'Distance between dots in output pixels.' }),
    numParam('material', 'dotAngle', 'Dot angle', 45, 0, 90, 1, { unit: 'deg' }),
    numParam('material', 'penumbraDots', 'Penumbra dots', 1, 0, 1, 0.01, { description: 'Dot screen in the shadow penumbra and on the terminator (0 = crisp edge).' }),
    numParam('material', 'penumbraBand', 'Penumbra band', 0.4, 0.05, 1, 0.01, { description: 'How much of the shadow transition the dots take (1 = all of it).' }),
    numParam('material', 'stipple', 'Stipple', 0.5, 0, 1, 0.01, { description: 'Coarse dark specks scattered outside the penumbra.' }),
    numParam('material', 'stippleReach', 'Stipple reach', 8, 1, 40, 1, { unit: 'px', description: 'Widest stipple band outside a shadow edge; small forms get less.' }),
    numParam('material', 'stippleSize', 'Stipple size', 3, 1, 8, 0.5, { unit: 'px' }),
    // Rim.
    colorParam('material', 'rimColor', 'Rim colour', '#6aa6c4', { description: 'Cool rim on the side turned away from the key.' }),
    numParam('material', 'rim', 'Rim', 0.28, 0, 1, 0.01, { primary: true }),
    numParam('material', 'rimPower', 'Rim width', 3, 0.5, 8, 0.1, { description: 'Higher keeps the rim to the very edge.' }),
    ...lightParams(LIGHTS[0]!, ['azimuth', 'elevation', 'intensity']),
    ...lightParams(LIGHTS[1]!),
    // Ground: the hard shadow on the floor.
    selectParam('shadow', 'type', 'Ground shadow', 'soft', [
      { value: 'soft', label: 'Cast (hard, dotted)' },
      { value: 'flat', label: 'Flat projection' },
      { value: 'none', label: 'None' },
    ]),
    numParam('shadow', 'strength', 'Ground shadow strength', 1, 0, 1, 0.01),
    ...backgroundParams({ kind: 'linear', color: BG, color2: BG2, dark: DARK }, ['solid', 'linear', 'radial'], ['color']),
    ...floorParams({ on: true, color: FLOOR, fade: 0.85 }, ['floorColor']),
    ...outlineParams({ enabled: false, width: 1, crease: 40, color: '#050d0c' }),
    // Post: grain and prismatic streaks.
    numParam('post:grain', 'amount', 'Grain', 0.07, 0, 0.3, 0.005, { primary: true, description: 'Fine sand grain over everything.' }),
    numParam('post:grain', 'size', 'Grain size', 1, 0.5, 4, 0.25, { unit: 'px' }),
    numParam('post:grain', 'midtones', 'Mid-tone weight', 0.75, 0, 1, 0.01, { description: '1 puts the grain only in the mid-tones; 0 spreads it evenly.' }),
    boolParam('post:grain', 'animate', 'Animate grain', false, { description: 'Steps the grain with the stage time.' }),
    numParam('post:grain', 'fps', 'Grain rate', 12, 1, 60, 1, { unit: 'fps' }),
    numParam('post:prism', 'amount', 'Prismatic streaks', 0.06, 0, 0.5, 0.005, { primary: true, description: 'Opacity of the diagonal pastel light-leak bands.' }),
    numParam('post:prism', 'angle', 'Streak angle', 32, -90, 90, 1, { unit: 'deg' }),
    numParam('post:prism', 'count', 'Streak count', 2.5, 0.5, 8, 0.1, { description: 'Bands across the frame.' }),
    numParam('post:prism', 'saturation', 'Streak saturation', 0.4, 0, 1, 0.01),
    numParam('post:prism', 'hue', 'Streak hue offset', 0, 0, 1, 0.01, { description: 'Turns of the hue wheel.' }),
  ],
}
