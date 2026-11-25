import { backgroundParams, boolParam, colorParam, lightParams, numParam, outlineParams, shadowParams, type StyleDef, type StyleLightSpec } from '../params.js'

/**
 * Needle-felted wool (reference: a felted character on a red gradient). Every mesh keeps its own colours, maps and
 * vertex colours under a wool surface (fibre streaks, mottled colour, wrap diffuse, no specular, a fuzz rim that
 * catches every light) and grows shells of fibres along its normals: N shells (12 / 24 / 48 by quality, or the
 * override) drawn as one instanced draw per mesh, following skinning, morph targets and deformers. Fibre length
 * scales with each object and is capped by each part's size, so small parts of code-modeled props stay tidy.
 * Lights: warm soft key, cool fill, back rim and a warm sky; soft shadow; warm gradient; AO, slight depth of field,
 * fine grain.
 */
const LIGHTS: StyleLightSpec[] = [
  { id: 'key', label: 'Key', kind: 'soft', color: '#ffe0c2', intensity: 2.6, azimuth: -40, elevation: 42, softness: 0.85, shadow: true },
  { id: 'fill', label: 'Fill', kind: 'directional', color: '#c8d6ff', intensity: 0.55, azimuth: 75, elevation: 12, softness: 0.5, shadow: false },
  { id: 'rim', label: 'Rim', kind: 'directional', color: '#ffc9a6', intensity: 2.4, azimuth: 150, elevation: 38, softness: 0.5, shadow: false },
  { id: 'sky', label: 'Sky', kind: 'hemisphere', color: '#ffe2d2', intensity: 0.75, groundColor: '#8a2418' },
]

export const FELT_SHELLS = Object.freeze({ low: 12, normal: 24, high: 48 })

export const feltStyle: StyleDef = {
  id: 'felt',
  label: 'Felt',
  description: 'Needle-felted wool: fibre shells with flyaways, a fuzzy rim, warm soft light on a red gradient.',
  lights: LIGHTS,
  defaults: {
    background: { color: '#8c0d16', dark: '#3a0508' },
    light: { azimuth: -40, elevation: 42, followCamera: false },
    shadow: 'soft',
    outline: { enabled: false, width: 1, crease: 60, color: '#3a0508' },
  },
  params: [
    // Fibres (shells)
    numParam('material', 'length', 'Fibre length', 0.03, 0, 0.1, 0.001, { primary: true, description: 'Fuzz height as a fraction of the object radius.' }),
    numParam('material', 'density', 'Fibre density', 120, 40, 800, 1, { primary: true, description: 'Fibres across one object radius.' }),
    numParam('material', 'thickness', 'Fibre thickness', 0.62, 0.05, 1, 0.01, { description: 'Fibre root width as a fraction of its cell.' }),
    numParam('material', 'flyaway', 'Flyaways', 0.05, 0, 0.3, 0.005, { primary: true, description: 'Share of fibres that grow long and thin.' }),
    numParam('material', 'flyawayLength', 'Flyaway length', 1.7, 1, 6, 0.1, { unit: 'x', description: 'Flyaway length relative to the fibre length.' }),
    numParam('material', 'clumping', 'Clumping', 0.6, 0, 1, 0.01, { description: 'Fibres gather into tufts that share length and lean.' }),
    numParam('material', 'jitter', 'Direction jitter', 0.85, 0, 1, 0.01, { description: 'How far each fibre leans away from the normal.' }),
    numParam('material', 'flow', 'Fibre flow', 0.45, 0, 1, 0.01, { description: 'Fibres lie along a swirling direction field instead of standing up.' }),
    numParam('material', 'swirl', 'Swirl scale', 5, 0.2, 10, 0.1, { description: 'Frequency of the fibre direction field (swirls per object radius).' }),
    numParam('material', 'curl', 'Curl', 0.8, 0, 1.5, 0.01, { primary: true, description: 'Fibres bend along their length; flyaways curl most.' }),
    numParam('material', 'sway', 'Flyaway sway', 0.15, 0, 1, 0.01, { description: 'Slow drift of the flyaways with the stage time.' }),
    numParam('material', 'silhouette', 'Silhouette boost', 0.8, 0, 4, 0.05, { description: 'Longer fuzz where the surface turns away from the camera.' }),
    numParam('material', 'partCap', 'Part size cap', 0.2, 0.01, 0.5, 0.01, { description: 'Fuzz never exceeds this fraction of a part’s size.' }),
    numParam('material', 'shells', 'Shell count', 0, 0, 64, 1, { integer: true, description: '0 follows the quality (12 / 24 / 48).' }),
    numParam('material', 'rootShade', 'Root shade', 0.18, 0, 1, 0.01, { description: 'Darkening of the fibres toward their roots.' }),
    // Wool surface
    numParam('material', 'variation', 'Colour variation', 0.14, 0, 0.5, 0.01, { primary: true, description: 'Mottled light/dark and warm/cool patches.' }),
    numParam('material', 'streaks', 'Fibre streaks', 0.25, 0, 1, 0.01, { description: 'Matted fibre texture in the albedo.' }),
    numParam('material', 'strandContrast', 'Strand contrast', 1.3, 0, 1.5, 0.01, { primary: true, description: 'Brightness and normal variation per matted strand.' }),
    numParam('material', 'strandScale', 'Strand scale', 0.6, 0.25, 4, 0.05, { description: 'Width of the surface strands relative to the fibre density.' }),
    numParam('material', 'rim', 'Fuzz rim', 0.7, 0, 2, 0.01, { primary: true, description: 'Soft view-dependent brightening (sheen) at grazing angles.' }),
    numParam('material', 'rimWidth', 'Fuzz rim width', 0.45, 0.05, 1, 0.01),
    colorParam('material', 'sheen', 'Fuzz colour', '#fff0e4', { description: 'Tint of the rim, mixed with the wool colour.' }),
    numParam('material', 'wrap', 'Wrap diffuse', 0.55, 0, 1, 0.01, { description: 'Light wraps past the terminator (no black shade on wool).' }),
    // Lights
    ...lightParams4(),
    // Ground, background, outline
    ...shadowParams({ type: 'soft', strength: 0.4 }, ['soft', 'contact', 'none']),
    ...backgroundParams({ kind: 'linear', color: '#8c0d16', color2: '#f0402a', angle: -35, dark: '#3a0508' }, ['solid', 'linear', 'radial'], ['color', 'color2']),
    ...outlineParams({ enabled: false, width: 1, crease: 60, color: '#3a0508' }),
    // Post
    boolParam('post:ao', 'on', 'Ambient occlusion', true),
    numParam('post:ao', 'intensity', 'AO intensity', 0.55, 0, 1, 0.01),
    numParam('post:ao', 'radius', 'AO radius', 0.25, 0.02, 2, 0.01, { description: 'World units, scaled by the object radius.' }),
    boolParam('post:dof', 'on', 'Depth of field', true),
    numParam('post:dof', 'focus', 'Focus offset', 0, -2, 2, 0.01, { description: 'Moves the focus from the content centre, in object radii.' }),
    numParam('post:dof', 'range', 'Focus range', 1.6, 0.1, 10, 0.05, { description: 'Distance (object radii) to full blur.' }),
    numParam('post:dof', 'bokeh', 'Bokeh size', 1.6, 0, 6, 0.05, { primary: true }),
    boolParam('post:bloom', 'on', 'Bloom', true),
    numParam('post:bloom', 'strength', 'Bloom strength', 0.12, 0, 1, 0.01),
    numParam('post:bloom', 'threshold', 'Bloom threshold', 0.85, 0, 2, 0.01),
    numParam('post:bloom', 'radius', 'Bloom radius', 0.5, 0, 1, 0.01),
    numParam('post:grain', 'amount', 'Grain', 0.045, 0, 0.3, 0.005, { primary: true }),
    numParam('post:grain', 'size', 'Grain size', 1, 1, 4, 0.5, { unit: 'px' }),
    numParam('post:vignette', 'amount', 'Vignette', 0.22, 0, 1, 0.01),
    numParam('post:vignette', 'softness', 'Vignette softness', 0.7, 0.05, 1, 0.01),
    numParam('post:tone', 'exposure', 'Exposure', 1, 0.25, 3, 0.01),
    numParam('post:tone', 'saturation', 'Saturation', 1.05, 0, 2, 0.01),
  ],
}

function lightParams4() {
  return [
    ...lightParams(LIGHTS[0]!, ['intensity', 'azimuth', 'elevation']),
    ...lightParams(LIGHTS[1]!),
    ...lightParams(LIGHTS[2]!, ['intensity']),
    ...lightParams(LIGHTS[3]!),
  ]
}
