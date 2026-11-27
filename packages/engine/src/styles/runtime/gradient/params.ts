// Node-safe parameter definitions of the shared gradient surface (`gradient/surface.ts`), used by the catalogs of
// `gradient` and `nocturne`. Group `material`.
import { numParam, selectParam, type StyleParamDef } from '../../params.js'

/** Where the ramp's 0..1 coordinate comes from. */
export const RAMP_SPACES = [
  { value: 'object', label: 'Object bounds' },
  { value: 'world', label: 'World height' },
] as const

export interface RampDefaults {
  space: 'object' | 'world'
  span: number
  midpoint: number
  curve: number
}

/** `material.rampSpace`, `material.rampSpan`, `material.rampMidpoint`, `material.rampCurve`. */
export function rampCoordinateParams(d: RampDefaults, primary: readonly string[] = []): StyleParamDef[] {
  const p = (key: string) => (primary.includes(key) ? { primary: true as const } : {})
  return [
    selectParam('material', 'rampSpace', 'Ramp space', d.space, RAMP_SPACES, {
      ...p('rampSpace'),
      description: 'Object bounds: each mesh gets its own top-to-bottom ramp (pre-skinning, so it sticks to a character). World height: one ramp measured from the ground.',
    }),
    numParam('material', 'rampSpan', 'World span', d.span, 0, 100, 0.05, {
      unit: 'm',
      ...p('rampSpan'),
      description: 'World height reaching the top of the ramp (0: the height of the content).',
    }),
    numParam('material', 'rampMidpoint', 'Ramp midpoint', d.midpoint, 0.05, 0.95, 0.01, {
      ...p('rampMidpoint'),
      description: 'Where on the ramp the authored colour sits unchanged.',
    }),
    numParam('material', 'rampCurve', 'Ramp curve', d.curve, 0.2, 4, 0.01, {
      ...p('rampCurve'),
      description: 'Gamma of the 0..1 coordinate: above 1 keeps the bottom longer, below 1 the top.',
    }),
  ]
}

/** `material.rampNormal`: how much the ramp follows the surface's up component instead of only the height. */
export function rampNormalParam(def: number, primary = false): StyleParamDef {
  return numParam('material', 'rampNormal', 'Form', def, 0, 1, 0.01, {
    ...(primary ? { primary: true as const } : {}),
    description: 'Blend of the surface normal into the ramp: 0 is height only, 1 follows the up component only (up-facing light and warm, undersides dark and cool), so spheres and crowns read as volumes.',
  })
}

export interface HueRampDefaults {
  topShift: number
  bottomShift: number
  warmHue: number
  coolHue: number
  topLight: number
  bottomLight: number
  topChroma: number
  bottomChroma: number
}

/** The hue-shift ramp of `gradient`: shift amounts, targets, lightness and chroma at each end. */
export function hueRampParams(d: HueRampDefaults, primary: readonly string[] = []): StyleParamDef[] {
  const p = (key: string) => (primary.includes(key) ? { primary: true as const } : {})
  return [
    numParam('material', 'topShift', 'Top hue shift', d.topShift, 0, 120, 1, { unit: 'deg', ...p('topShift'), description: 'How far the hue moves toward the warm hue at the top (never past it).' }),
    numParam('material', 'bottomShift', 'Bottom hue shift', d.bottomShift, 0, 120, 1, { unit: 'deg', ...p('bottomShift'), description: 'How far the hue moves toward the cool hue at the bottom (never past it).' }),
    numParam('material', 'warmHue', 'Warm hue', d.warmHue, 0, 360, 1, { unit: 'deg', description: 'Perceptual (OKLab) hue angle of the top: 30 red, 60 orange, 100 yellow.' }),
    numParam('material', 'coolHue', 'Cool hue', d.coolHue, 0, 360, 1, { unit: 'deg', description: 'Perceptual (OKLab) hue angle of the bottom: 260 blue, 300 violet, 330 magenta.' }),
    numParam('material', 'topLight', 'Top lightness', d.topLight, -0.3, 0.4, 0.005, { ...p('topLight'), description: 'Lightness added at the top (OKLab L).' }),
    numParam('material', 'bottomLight', 'Bottom darkening', d.bottomLight, -0.3, 0.5, 0.005, { ...p('bottomLight'), description: 'Lightness removed at the bottom (OKLab L).' }),
    numParam('material', 'topChroma', 'Top saturation', d.topChroma, 0, 2, 0.01, { description: 'Chroma multiplier at the top (1 keeps the authored saturation).' }),
    numParam('material', 'bottomChroma', 'Bottom saturation', d.bottomChroma, 0, 2, 0.01, { description: 'Chroma multiplier at the bottom.' }),
  ]
}

