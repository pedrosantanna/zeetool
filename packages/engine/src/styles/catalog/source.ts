import { LOOK_DEFAULTS, LOOK_INK } from '../../schema/look.js'
import { PALETTE } from '../../model/palette.js'
import { backgroundParams, boolParam, numParam, outlineParams, shadowParams, type StyleDef } from '../params.js'

/** The materials, lights and post of the file as authored; the look adds its ground shadow, outline and background. */
export const sourceStyle: StyleDef = {
  id: 'source',
  label: 'Source',
  description: 'The mesh keeps its own materials, the scene its lights and post.',
  defaults: {
    background: 'auto',
    light: { ...LOOK_DEFAULTS.light },
    shadow: LOOK_DEFAULTS.shadow,
    outline: { ...LOOK_DEFAULTS.outline },
  },
  params: [
    numParam('light:key', 'azimuth', 'Sun azimuth', LOOK_DEFAULTS.light.azimuth, -180, 180, 1, { unit: 'deg', description: 'Object mode: the default sun; the look shadow follows it.' }),
    numParam('light:key', 'elevation', 'Sun elevation', LOOK_DEFAULTS.light.elevation, 1, 90, 1, { unit: 'deg' }),
    boolParam('light:key', 'follow', 'Sun follows camera', LOOK_DEFAULTS.light.followCamera),
    ...outlineParams({ ...LOOK_DEFAULTS.outline, color: LOOK_INK }),
    ...shadowParams({ type: LOOK_DEFAULTS.shadow, strength: 0.5 }, ['flat', 'contact', 'none']),
    ...backgroundParams({ color: PALETTE.biscuit.bg, dark: LOOK_INK }),
  ],
}
