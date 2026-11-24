import { LOOK_DEFAULTS, LOOK_INK } from '../../schema/look.js'
import { PALETTE } from '../../model/palette.js'
import { backgroundParams, boolParam, numParam, outlineParams, shadowParams, type StyleDef } from '../params.js'

/**
 * Felt wool. Until Task 7.6 builds the shell-textured wool, the runtime is the plush shading of 6.8 (soft low-contrast
 * bands, shade pulled toward the background dark tone, fuzzy rim); `plush` files read as this style.
 */
export const feltStyle: StyleDef = {
  id: 'felt',
  label: 'Felt',
  description: 'Soft wool: low-contrast bands and a fuzzy rim.',
  defaults: {
    background: 'auto',
    light: { ...LOOK_DEFAULTS.light },
    shadow: LOOK_DEFAULTS.shadow,
    outline: { ...LOOK_DEFAULTS.outline },
  },
  params: [
    numParam('material', 'bands', 'Bands', 3, 2, 8, 1, { integer: true, primary: true }),
    numParam('material', 'contrast', 'Contrast', 0.3, 0, 1, 0.01, { primary: true }),
    numParam('material', 'softness', 'Softness', 0.35, 0, 1, 0.01),
    numParam('material', 'rim', 'Rim', 0.55, 0, 1, 0.01),
    numParam('material', 'fuzz', 'Fuzz', 0.5, 0, 1, 0.01, { primary: true }),
    numParam('material', 'k', 'Dark mix', 0.2, 0, 1, 0.01),
    numParam('light:key', 'azimuth', 'Light azimuth', LOOK_DEFAULTS.light.azimuth, -180, 180, 1, { unit: 'deg' }),
    numParam('light:key', 'elevation', 'Light elevation', LOOK_DEFAULTS.light.elevation, 1, 90, 1, { unit: 'deg' }),
    boolParam('light:key', 'follow', 'Light follows camera', LOOK_DEFAULTS.light.followCamera),
    ...outlineParams({ ...LOOK_DEFAULTS.outline, color: LOOK_INK }),
    ...shadowParams({ type: LOOK_DEFAULTS.shadow, strength: 0.5 }, ['flat', 'contact', 'none']),
    ...backgroundParams({ color: PALETTE.biscuit.bg, dark: LOOK_INK }),
  ],
}
