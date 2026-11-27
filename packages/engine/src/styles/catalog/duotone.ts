import { backgroundParams, boolParam, colorParam, lightParams, numParam, outlineParams, shadowParams, type StyleDef, type StyleLightSpec } from '../params.js'
import { aoParams, bloomParams, grainParams } from './subsurface.js'

const LIGHTS: StyleLightSpec[] = [
  { id: 'key', label: 'Sun', kind: 'soft', color: '#fff6e8', intensity: 3.2, azimuth: -50, elevation: 36, follow: true, softness: 0.12, shadow: true },
  { id: 'fill', label: 'Side fill', kind: 'directional', color: '#ffffff', intensity: 0.7, azimuth: 120, elevation: 12, follow: true },
  { id: 'sky', label: 'Sky fill', kind: 'hemisphere', color: '#ffffff', intensity: 0.16, groundColor: '#2a2a2a' },
]

/**
 * Matte white clay recoloured by a gradient map (image S08): uniform clay that mostly ignores albedo, one crisp sun from
 * the upper left front, a low sky fill and strong ambient occlusion; the lit result maps through three stops (navy,
 * teal-grey, cream) after lighting and AO, so shadows and occlusion become the dark colour. A thin line in the dark
 * colour, a cream base slab under the content, a navy background with a radial lift, halation, vignette, a slight
 * chromatic aberration and fine film grain.
 */
export const duotoneStyle: StyleDef = {
  id: 'duotone',
  label: 'Duotone',
  description: 'Clay render mapped to navy, teal and cream, with occlusion, a thin line and halation.',
  lights: LIGHTS,
  defaults: {
    background: { color: '#16303c', dark: '#0d2029' },
    light: { azimuth: -50, elevation: 36, followCamera: true },
    shadow: 'soft',
    outline: { enabled: true, width: 1.5, crease: 30, color: '#0f2a38' },
  },
  params: [
    numParam('material', 'albedo', 'Albedo', 0.15, 0, 1, 0.01, { primary: true, description: 'How much the source luminance still modulates the clay; 0 is uniform white clay.' }),
    numParam('material', 'value', 'Clay value', 0.9, 0.2, 1.2, 0.01, { description: 'Brightness of the clay before lighting.' }),
    ...lightParams(LIGHTS[0]!, ['intensity', 'azimuth', 'elevation', 'softness']),
    ...lightParams(LIGHTS[1]!),
    ...lightParams(LIGHTS[2]!, ['intensity']),
    ...shadowParams({ type: 'soft', strength: 0.55 }, ['soft', 'contact', 'none']),
    ...backgroundParams({ kind: 'radial', color: '#16303c', color2: '#0c1b23', dark: '#0d2029' }, ['solid', 'linear', 'radial'], ['color', 'color2']),
    boolParam('background', 'base', 'Base slab', true, { description: 'A clay slab under the content (the diorama floor) that catches the sun and the shadows.' }),
    numParam('background', 'baseMargin', 'Base margin', 0.25, 0, 2, 0.01, { description: 'Slab overhang around the content footprint, as a fraction of its size.' }),
    numParam('background', 'baseThickness', 'Base thickness', 0.05, 0.005, 0.3, 0.005, { description: 'Slab thickness as a fraction of the content size.' }),
    ...outlineParams({ enabled: true, width: 1.5, crease: 30, color: '#0f2a38' }, ['on', 'width']),
    ...aoParams(true, 0.5, 1.15, true),
    colorParam('post:gradient', 'dark', 'Dark colour', '#12303f', { primary: true }),
    colorParam('post:gradient', 'mid', 'Mid colour', '#5f7f86', { primary: true }),
    colorParam('post:gradient', 'light', 'Light colour', '#efe7b6', { primary: true }),
    numParam('post:gradient', 'midPosition', 'Mid position', 0.45, 0.1, 0.9, 0.01, { description: 'Where the mid colour sits between dark (0) and light (1).' }),
    numParam('post:gradient', 'contrast', 'Contrast', 2, 0.4, 2.5, 0.01, { primary: true }),
    numParam('post:gradient', 'exposure', 'Exposure', 0.6, -3, 3, 0.05, { unit: 'EV', description: 'Scene brightness before the map.' }),
    ...bloomParams(true, 0.6, 0.8, 0.7),
    colorParam('post:bloom', 'tint', 'Halation tint', '#6c8c92', { description: 'Colour of the glow around bright edges.' }),
    numParam('post:aberration', 'amount', 'Chromatic aberration', 1.5, 0, 8, 0.05, { unit: 'px', description: 'Colour fringe at the frame edge; 0 is off.' }),
    ...grainParams(0.05, 0.5),
  ],
}
