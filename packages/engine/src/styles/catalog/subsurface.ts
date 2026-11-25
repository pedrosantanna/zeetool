import { backgroundParams, boolParam, colorParam, lightParams, numParam, outlineParams, selectParam, shadowParams, type StyleDef, type StyleLightSpec, type StyleParamDef } from '../params.js'

// Post groups shared by the soft lit styles (subsurface, vinyl, clay).
const TONES = [
  { value: 'none', label: 'None' },
  { value: 'neutral', label: 'Neutral' },
  { value: 'aces', label: 'ACES filmic' },
  { value: 'agx', label: 'AgX' },
]

export function toneParams(mapping: string, exposure: number): StyleParamDef[] {
  return [
    selectParam('post:tone', 'mapping', 'Tone mapping', mapping, TONES, { description: 'Applied to the lit surfaces; the background keeps its exact colour.' }),
    numParam('post:tone', 'exposure', 'Exposure', exposure, -3, 3, 0.05, { unit: 'EV' }),
  ]
}

export function aoParams(on: boolean, radius: number, strength: number, primary = false): StyleParamDef[] {
  return [
    boolParam('post:ao', 'on', 'Ambient occlusion', on),
    numParam('post:ao', 'radius', 'AO radius', radius, 0.05, 2, 0.01, { unit: 'm' }),
    numParam('post:ao', 'strength', 'AO strength', strength, 0, 1.5, 0.01, primary ? { primary: true } : {}),
    numParam('post:ao', 'thickness', 'AO thickness', 1, 0.1, 4, 0.05, { unit: 'm', description: 'Depth difference past which an occluder no longer counts.' }),
  ]
}

export function bloomParams(on: boolean, strength: number, radius: number, threshold: number, primary = false): StyleParamDef[] {
  return [
    boolParam('post:bloom', 'on', 'Bloom', on),
    numParam('post:bloom', 'strength', 'Bloom strength', strength, 0, 2, 0.01, primary ? { primary: true } : {}),
    numParam('post:bloom', 'radius', 'Bloom radius', radius, 0, 1, 0.01),
    numParam('post:bloom', 'threshold', 'Bloom threshold', threshold, 0, 1, 0.01),
  ]
}

export function grainParams(amount: number, vignette: number): StyleParamDef[] {
  return [
    numParam('post:grain', 'amount', 'Grain', amount, 0, 0.2, 0.005),
    boolParam('post:grain', 'animated', 'Animated grain', false, { description: 'Grain changes every frame (24 per second of stage time).' }),
    numParam('post:vignette', 'amount', 'Vignette', vignette, 0, 0.6, 0.01),
  ]
}

const LIGHTS: StyleLightSpec[] = [
  { id: 'key', label: 'Key', kind: 'soft', color: '#dfe6ff', intensity: 1.4, azimuth: 0, elevation: 40, follow: true, softness: 0.7, shadow: true },
  { id: 'back', label: 'Back light', kind: 'directional', color: '#ffd9b0', intensity: 4.5, azimuth: -150, elevation: 28, follow: true, shadow: false },
  { id: 'sky', label: 'Ambient', kind: 'hemisphere', color: '#3a4258', intensity: 0.9, groundColor: '#120f14' },
]

/**
 * Translucent wax / jade / skin: wrap diffuse, back-light transmission (Barré-Brisebois) attenuated by a thickness
 * estimated from curvature and view angle (thin, curved parts glow), a tinted terminator, a cool key and a strong warm
 * back light on a dark gradient, subtle bloom.
 */
export const subsurfaceStyle: StyleDef = {
  id: 'subsurface',
  label: 'Subsurface',
  description: 'Light glowing through the surface, lit from behind.',
  lights: LIGHTS,
  defaults: {
    background: { color: '#1c1d27', dark: '#000000' },
    light: { azimuth: 0, elevation: 40, followCamera: true },
    shadow: 'soft',
    outline: { enabled: false, width: 1.25, crease: 35, color: '#1a1714' },
  },
  params: [
    colorParam('material', 'scatterColor', 'Scatter colour', '#ff6a3d', { primary: true, description: 'Colour of the light that comes through.' }),
    numParam('material', 'scatterFromBase', 'Scatter from base colour', 0.8, 0, 1, 0.01, { description: '0 uses the scatter colour, 1 the hue of each part’s own colour.' }),
    numParam('material', 'strength', 'Translucency', 2.2, 0, 10, 0.05, { primary: true }),
    numParam('material', 'power', 'Glow focus', 2.5, 0.5, 8, 0.05, { primary: true, description: 'Higher keeps the glow to where you look into the light.' }),
    numParam('material', 'distortion', 'Light distortion', 0.45, 0, 1, 0.01),
    numParam('material', 'density', 'Depth falloff', 1.8, 0, 10, 0.05, { primary: true, unit: '1/m', description: 'How fast light dies inside thick parts.' }),
    numParam('material', 'curvature', 'Curvature thinning', 0.2, 0, 1, 0.01, { description: 'How much tight curves count as thin (glow more); 0 uses only the view angle.' }),
    numParam('material', 'maxRadius', 'Max thickness radius', 0.5, 0.05, 3, 0.01, { unit: 'm', description: 'Cap of the curvature-based thickness (flat faces count as this thick).' }),
    numParam('material', 'ambient', 'Ambient transmission', 0.12, 0, 1, 0.01),
    numParam('material', 'wrap', 'Wrap', 0.7, 0, 1, 0.01, { description: 'How far light wraps past the terminator.' }),
    numParam('material', 'terminator', 'Terminator tint', 0.9, 0, 1, 0.01, { description: 'Pulls the wrapped band toward the scatter colour.' }),
    numParam('material', 'minTransmission', 'Minimum translucency', 0.25, 0, 1, 0.01, { description: 'Light that still gets through the thickest parts (flat faces, big volumes).' }),
    numParam('material', 'band', 'Scatter band', 1.45, 0, 4, 0.05, { primary: true, description: 'Brightness of the warm scattered band at the terminator.' }),
    numParam('material', 'scatterSaturation', 'Scatter saturation', 1.3, 0, 2, 0.01, { description: 'Saturation of the scatter colour taken from each part’s colour.' }),
    numParam('material', 'roughness', 'Roughness', 0.38, 0, 1, 0.01),
    numParam('material', 'specular', 'Specular', 0.5, 0, 1, 0.01),
    colorParam('material', 'tint', 'Tint', '#8fd6a8', { description: 'Override colour (jade by default) mixed in by Tint amount.' }),
    numParam('material', 'tintAmount', 'Tint amount', 0, 0, 1, 0.01),
    ...lightParams(LIGHTS[0]!, ['intensity']),
    ...lightParams(LIGHTS[1]!, ['intensity', 'azimuth']),
    ...lightParams(LIGHTS[2]!),
    ...shadowParams({ type: 'soft', strength: 0.55 }, ['soft', 'contact', 'none']),
    ...backgroundParams({ kind: 'linear', color: '#23242f', color2: '#07070b', dark: '#000000' }, ['solid', 'linear', 'radial'], ['color']),
    ...outlineParams({ enabled: false, width: 1.25, crease: 35, color: '#1a1714' }),
    ...toneParams('aces', 0),
    ...bloomParams(true, 0.28, 0.5, 0.7, true),
    ...grainParams(0.015, 0.22),
  ],
}
