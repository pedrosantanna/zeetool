import { backgroundParams, boolParam, colorParam, lightParams, numParam, outlineParams, selectParam, shadowParams, type StyleDef, type StyleLightSpec } from '../params.js'
import { aoParams, bloomParams, grainParams, toneParams } from './subsurface.js'

const LIGHTS: StyleLightSpec[] = [
  { id: 'key', label: 'Key', kind: 'soft', color: '#fff1e6', intensity: 3, azimuth: 0, elevation: 50, follow: true, softness: 0.9, shadow: true },
  { id: 'fill', label: 'Fill', kind: 'directional', color: '#ffd6cc', intensity: 0.6, azimuth: 115, elevation: 15, follow: true },
  { id: 'rim', label: 'Rim', kind: 'directional', color: '#ffb3c2', intensity: 3, azimuth: 175, elevation: 30, follow: true },
  { id: 'bounce', label: 'Bounce', kind: 'hemisphere', color: '#ffe6e6', intensity: 1, groundColor: '#e83a5c' },
]

/**
 * Smooth soft-toy vinyl (image 3): broad soft specular, wrap diffuse with a red-shifted terminator, a soft
 * transmission glow, optional fabric micro-weave (procedural twill bump, sheen) on outfit slots, a huge soft key, a
 * rim, and a bounce light coloured by the saturated vertical gradient; soft shadow, AO, mild bloom, slight DOF.
 */
export const vinylStyle: StyleDef = {
  id: 'vinyl',
  label: 'Vinyl',
  description: 'Smooth toy plastic with a soft glow and a saturated gradient.',
  lights: LIGHTS,
  defaults: {
    background: { color: '#ff6680', dark: '#8a1838' },
    light: { azimuth: 0, elevation: 50, followCamera: true },
    shadow: 'soft',
    outline: { enabled: false, width: 1.25, crease: 35, color: '#1a1714' },
  },
  params: [
    numParam('material', 'roughness', 'Roughness', 0.42, 0, 1, 0.01, { primary: true }),
    numParam('material', 'specular', 'Specular', 0.55, 0, 1, 0.01),
    numParam('material', 'sheen', 'Sheen', 0.2, 0, 1, 0.01),
    numParam('material', 'sheenRoughness', 'Sheen roughness', 0.5, 0, 1, 0.01),
    numParam('material', 'saturation', 'Saturation', 1.05, 0, 2, 0.01),
    numParam('material', 'wrap', 'Wrap', 0.5, 0, 1, 0.01),
    colorParam('material', 'terminatorColor', 'Terminator colour', '#ff3a2e'),
    numParam('material', 'terminator', 'Terminator red-shift', 0.55, 0, 1, 0.01, { primary: true, description: 'Saturated colour where light turns into shade: the soft-toy glow.' }),
    colorParam('material', 'scatterColor', 'Glow colour', '#ff6a5a'),
    numParam('material', 'scatterFromBase', 'Glow from base colour', 0.5, 0, 1, 0.01),
    numParam('material', 'strength', 'Glow strength', 0.8, 0, 10, 0.05, { primary: true }),
    numParam('material', 'power', 'Glow focus', 3, 0.5, 8, 0.05),
    numParam('material', 'distortion', 'Glow distortion', 0.25, 0, 1, 0.01),
    numParam('material', 'density', 'Glow depth falloff', 3, 0, 10, 0.05, { unit: '1/m' }),
    numParam('material', 'curvature', 'Curvature thinning', 0.35, 0, 1, 0.01, { description: 'How much tight curves count as thin (glow more); 0 uses only the view angle.' }),
    numParam('material', 'maxRadius', 'Max thickness radius', 0.4, 0.05, 3, 0.01, { unit: 'm' }),
    numParam('material', 'ambient', 'Ambient glow', 0.08, 0, 1, 0.01),
    selectParam('material', 'weaveOn', 'Fabric weave on', 'outfit', [
      { value: 'off', label: 'Off' },
      { value: 'outfit', label: 'Outfit slots' },
      { value: 'all', label: 'Everything' },
    ], { description: 'Outfit slots: every material slot after the first of a multi-material mesh (a character’s clothes).' }),
    numParam('material', 'weave', 'Weave strength', 0.5, 0, 1, 0.01, { primary: true }),
    numParam('material', 'weaveScale', 'Weave scale', 220, 20, 800, 1, { unit: '/m', description: 'Threads per metre of the mesh.' }),
    numParam('material', 'weaveSheen', 'Fabric sheen', 0.7, 0, 1, 0.01),
    numParam('material', 'weaveRoughness', 'Fabric roughness', 0.85, 0, 1, 0.01),
    ...lightParams(LIGHTS[0]!, ['intensity']),
    ...lightParams(LIGHTS[1]!),
    ...lightParams(LIGHTS[2]!, ['intensity']),
    ...lightParams(LIGHTS[3]!),
    boolParam('light:bounce', 'fromBackground', 'Bounce follows background', true, { description: 'Sky and ground colours of the bounce come from the background gradient.' }),
    ...shadowParams({ type: 'soft', strength: 0.3 }, ['soft', 'contact', 'none']),
    ...backgroundParams({ kind: 'linear', color: '#ff6680', color2: '#e5345a', dark: '#8a1838' }, ['solid', 'linear', 'radial'], ['color', 'color2']),
    ...outlineParams({ enabled: false, width: 1.25, crease: 35, color: '#1a1714' }),
    ...toneParams('neutral', 0.1),
    ...aoParams(true, 0.3, 0.8),
    ...bloomParams(true, 0.2, 0.6, 0.85),
    boolParam('post:dof', 'on', 'Depth of field', true, { description: 'Focus on the content centre; off in draft quality.' }),
    numParam('post:dof', 'amount', 'Bokeh size', 1.2, 0, 6, 0.05),
    numParam('post:dof', 'range', 'Focus range', 3, 0.1, 20, 0.05, { unit: 'm', description: 'Distance from the focus plane to full blur.' }),
    ...grainParams(0.02, 0.12),
  ],
}
