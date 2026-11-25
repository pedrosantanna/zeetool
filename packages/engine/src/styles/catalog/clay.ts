import { backgroundParams, colorParam, lightParams, numParam, outlineParams, shadowParams, type StyleDef, type StyleLightSpec } from '../params.js'
import { aoParams, grainParams, toneParams } from './subsurface.js'
import { boolParam } from '../params.js'

const LIGHTS: StyleLightSpec[] = [
  { id: 'key', label: 'Softbox', kind: 'soft', color: '#fff6ee', intensity: 2.8, azimuth: -15, elevation: 55, follow: true, softness: 1, shadow: true },
  { id: 'fill', label: 'Fill', kind: 'directional', color: '#d9d0ff', intensity: 0.5, azimuth: 120, elevation: 20, follow: true },
  { id: 'sky', label: 'Sky', kind: 'hemisphere', color: '#ffffff', intensity: 1.1, groundColor: '#d6c9e6' },
]

/**
 * Matte pastel plasticine (image 2): soft wrap diffuse with a lilac terminator, very low specular, powdery sheen,
 * fingerprint-scale bump (low wobble, fine grain, finger-print ridges), slight colour unevenness, a large top-left
 * softbox with soft shadows, sky fill, crease softening that gives hard edges a bevel gradient, GTAO, fine grain.
 */
export const clayStyle: StyleDef = {
  id: 'clay',
  label: 'Clay',
  description: 'Matte pastel clay under a large soft light.',
  lights: LIGHTS,
  defaults: {
    background: { color: '#e6e1e6', dark: '#6a5a8a' },
    light: { azimuth: -15, elevation: 55, followCamera: true },
    shadow: 'soft',
    outline: { enabled: false, width: 1.25, crease: 35, color: '#1a1714' },
  },
  params: [
    numParam('material', 'pastel', 'Pastel', 0.12, 0, 1, 0.01, { primary: true, description: 'Lifts every colour toward white.' }),
    numParam('material', 'saturation', 'Saturation', 1.1, 0, 2, 0.01),
    numParam('material', 'roughness', 'Roughness', 0.85, 0, 1, 0.01, { primary: true }),
    numParam('material', 'roughnessVariation', 'Roughness variation', 0.1, 0, 0.5, 0.01),
    numParam('material', 'specular', 'Specular', 0.22, 0, 1, 0.01),
    numParam('material', 'sheen', 'Powder sheen', 0.3, 0, 1, 0.01),
    numParam('material', 'sheenRoughness', 'Sheen roughness', 0.8, 0, 1, 0.01),
    numParam('material', 'wrap', 'Wrap', 0.4, 0, 1, 0.01),
    colorParam('material', 'wrapColor', 'Terminator colour', '#b9a3e6'),
    numParam('material', 'terminator', 'Terminator tint', 0.35, 0, 1, 0.01),
    numParam('material', 'fingerprint', 'Fingerprints', 0.3, 0, 2, 0.01, { primary: true, description: 'Strength of the hand-made surface bump.' }),
    numParam('material', 'fingerprintScale', 'Fingerprint scale', 60, 5, 400, 1, { unit: '/m' }),
    numParam('material', 'wobble', 'Wobble', 0.5, 0, 2, 0.01, { description: 'Large soft dents.' }),
    numParam('material', 'wobbleScale', 'Wobble scale', 4, 0.5, 30, 0.1, { unit: '/m' }),
    numParam('material', 'micro', 'Micro grain', 0.35, 0, 2, 0.01),
    numParam('material', 'microScale', 'Micro grain scale', 180, 20, 1000, 1, { unit: '/m' }),
    numParam('material', 'unevenness', 'Colour unevenness', 0.04, 0, 0.3, 0.005),
    ...lightParams(LIGHTS[0]!, ['intensity', 'softness']),
    ...lightParams(LIGHTS[1]!),
    ...lightParams(LIGHTS[2]!),
    ...shadowParams({ type: 'soft', strength: 0.32 }, ['soft', 'contact', 'none']),
    ...backgroundParams({ kind: 'radial', color: '#ebe7eb', color2: '#dcd7dd', dark: '#6a5a8a' }, ['solid', 'linear', 'radial'], ['color']),
    ...outlineParams({ enabled: false, width: 1.25, crease: 35, color: '#1a1714' }),
    ...toneParams('neutral', 0),
    ...aoParams(true, 0.45, 1, true),
    boolParam('post:bevel', 'on', 'Soft edges', true, { description: 'Blends colour across hard creases so edges read as rounded bevels.' }),
    numParam('post:bevel', 'width', 'Soft edge width', 3, 0.5, 12, 0.1, { unit: 'px' }),
    numParam('post:bevel', 'amount', 'Soft edge amount', 0.85, 0, 1, 0.01),
    numParam('post:bevel', 'highlight', 'Edge catch-light', 0.03, 0, 0.3, 0.005),
    ...grainParams(0.03, 0.06),
  ],
}
