import { LOOK_INK } from '../../schema/look.js'
import { backgroundParams, boolParam, numParam, outlineParams, shadowParams, type StyleDef } from '../params.js'

/** Default ink of the line art (the blue of the reference). */
export const LINEART_INK = '#2B50D8'
/** Default paper of the line art (a cool near-white). */
export const LINEART_PAPER = '#F7FBFF'

const KEY = { azimuth: -50, elevation: 42 }

/**
 * Isometric line illustration (image 4): white fills (or each part's own colours with "Flat colour"), one ink for
 * every line with the silhouette drawn heavier than the inner lines, a pale flat cast shadow tinted by the ink's hue,
 * and self shadows (shadow map of the key) in the same pale tint. No gradients, no specular.
 */
export const lineartStyle: StyleDef = {
  id: 'lineart',
  label: 'Line art',
  description: 'Flat white fills with a single-colour ink outline, a heavier silhouette and a pale flat shadow.',
  defaults: {
    background: { color: LINEART_PAPER, dark: LOOK_INK },
    light: { ...KEY, followCamera: false },
    shadow: 'flat',
    outline: { enabled: true, width: 1.2, crease: 30, color: LINEART_INK },
  },
  params: [
    boolParam('material', 'flat', 'Flat colour', false, { primary: true, description: 'Keep each part’s own colours (two flat tones) instead of the white fill.' }),
    { group: 'material', key: 'fill', label: 'Fill', type: 'color', default: '#FFFFFF', primary: true, description: 'Fill of every surface in line mode.' },
    numParam('material', 'shadeFaces', 'Shade-face tint', 0, 0, 1, 0.01, { description: 'Line mode: pale ink tint on faces turned away from the light (0 keeps them white).' }),
    numParam('material', 'mapAmount', 'Texture', 0.5, 0, 1, 0.01, { description: 'Line mode: how much of a texture map shows through the fill.' }),
    numParam('material', 'terminator', 'Terminator', 0, -0.5, 0.5, 0.01, { description: 'Shifts the edge between lit and shaded faces.' }),
    numParam('material', 'flatShade', 'Flat shade', 0.82, 0, 1, 0.01, { description: 'Flat colour: brightness of the shaded side.' }),
    numParam('material', 'flatTint', 'Flat ambient tint', 0.35, 0, 1, 0.01, { description: 'Flat colour: how much of the background hue tints the shade.' }),
    numParam('material', 'flatDark', 'Flat dark mix', 0.05, 0, 1, 0.01, { description: 'Flat colour: how far the shade mixes toward the background dark tone.' }),
    numParam('light:key', 'azimuth', 'Light azimuth', KEY.azimuth, -180, 180, 1, { unit: 'deg', primary: true }),
    numParam('light:key', 'elevation', 'Light elevation', KEY.elevation, 1, 90, 1, { unit: 'deg', primary: true, description: 'Lower is a longer shadow.' }),
    boolParam('light:key', 'follow', 'Light follows camera', false),
    boolParam('light:key', 'shadow', 'Self shadows', true, { description: 'Parts shadow each other (shadow map), in the same pale tint as the ground shadow.' }),
    numParam('light:key', 'softness', 'Shadow softness', 0.15, 0, 1, 0.01, { description: 'Edge of the self shadows (shadow-map blur).' }),
    ...shadowParams({ type: 'flat', strength: 0.35 }, ['flat', 'none'], ['strength']),
    numParam('shadow', 'depth', 'Flat-colour shadow depth', 0.9, 0, 1, 0.01, { description: 'Flat colour: how far the cast shadow pulls toward the background dark tone.' }),
    ...backgroundParams({ color: LINEART_PAPER, dark: LOOK_INK }, [], ['color']),
    ...outlineParams({ enabled: true, width: 1.2, crease: 30, color: LINEART_INK }, ['color', 'width']),
    numParam('outline', 'silhouette', 'Silhouette width', 2.4, 0, 8, 0.05, { unit: 'px', primary: true, description: 'Width of the outer contour (against the background); inner lines keep the outline width.' }),
  ],
}

/** Line-mode tint toward the ink's hue (linear in, linear out): white mixed toward ink / max(ink) by `t`. */
export function inkTint(inkLinear: readonly [number, number, number], t: number): [number, number, number] {
  const mx = Math.max(inkLinear[0], inkLinear[1], inkLinear[2], 1e-4)
  return [0, 1, 2].map((i) => 1 + (inkLinear[i]! / mx - 1) * t) as [number, number, number]
}
