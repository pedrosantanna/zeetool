import { ILLUSTRATION_K, ILLUSTRATION_KS, ILLUSTRATION_SHADE, ILLUSTRATION_TINT } from '../../lighting/illustration.js'
import { PALETTE } from '../../model/palette.js'
import { LOOK_DEFAULTS, LOOK_INK } from '../../schema/look.js'
import { backgroundParams, boolParam, numParam, outlineParams, shadowParams, type StyleDef } from '../params.js'

/**
 * Two-tone illustration of the Snuffle viewer: lit = base colour; past a hard terminator,
 * shade = mix(base × shade × ambient tint, background dark, k), ambient tint = mix(white, background hue, tint).
 * One virtual key light (the materials are unlit), a flat cast shadow in the background's shade tone pulled toward
 * its dark tone by the shadow strength, and id/normal/depth ink outlines.
 */
export const illustrationStyle: StyleDef = {
  id: 'illustration',
  label: 'Illustration',
  description: 'Two tones, ink outlines and a flat cast shadow that take their colour from the background.',
  defaults: {
    background: 'auto',
    light: { ...LOOK_DEFAULTS.light },
    shadow: 'flat',
    outline: { ...LOOK_DEFAULTS.outline },
  },
  params: [
    numParam('material', 'shade', 'Shade', ILLUSTRATION_SHADE, 0, 1, 0.01, { primary: true, description: 'Brightness of the shaded side relative to the base colour.' }),
    numParam('material', 'k', 'Dark mix', ILLUSTRATION_K, 0, 1, 0.01, { primary: true, description: 'How far the shade mixes toward the background dark tone.' }),
    numParam('material', 'tint', 'Ambient tint', ILLUSTRATION_TINT, 0, 1, 0.01, { description: 'How much of the background hue tints the shade.' }),
    numParam('material', 'softness', 'Terminator softness', 0, 0, 1, 0.01, { description: '0 is a one-pixel edge between light and shade.' }),
    numParam('light:key', 'azimuth', 'Light azimuth', LOOK_DEFAULTS.light.azimuth, -180, 180, 1, { unit: 'deg', primary: true }),
    numParam('light:key', 'elevation', 'Light elevation', LOOK_DEFAULTS.light.elevation, 1, 90, 1, { unit: 'deg', primary: true }),
    boolParam('light:key', 'follow', 'Light follows camera', LOOK_DEFAULTS.light.followCamera),
    ...outlineParams({ ...LOOK_DEFAULTS.outline, color: LOOK_INK }, ['width']),
    ...shadowParams({ type: 'flat', strength: ILLUSTRATION_KS }, ['flat', 'contact', 'none']),
    ...backgroundParams({ color: PALETTE.biscuit.bg, dark: LOOK_INK }, [], ['color']),
  ],
}
