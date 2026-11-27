import { backgroundParams, colorParam, lightParams, numParam, outlineParams, selectParam, type StyleDef, type StyleLightSpec } from '../params.js'

const LIGHTS: StyleLightSpec[] = [
  { id: 'key', label: 'Key', kind: 'directional', color: '#ffffff', intensity: 1, azimuth: -40, elevation: 48, softness: 0, shadow: true },
]

const BG = '#d9d9d9'
const DARK = '#3b3d63'

/**
 * Flat low-poly: faceted normals from screen derivatives (smooth meshes facet too), exactly two flat tones per
 * surface split by a hard terminator, hard self-cast shadows (the key's shadow map thresholded to a crisp shape),
 * a hue-shifted shade tone (toward a target hue, darker, a touch more saturated, mixed toward the dark tone), no
 * outline, no gradients; a light-grey ground catching the hard shadow in the same two-tone logic.
 */
export const lowpolyStyle: StyleDef = {
  id: 'lowpoly',
  label: 'Low poly',
  description: 'Faceted flat colour: two tones per surface split by a hard terminator and hard self-shadows.',
  lights: LIGHTS,
  defaults: {
    background: { color: BG, dark: DARK },
    light: { azimuth: -40, elevation: 48, followCamera: false },
    shadow: 'soft',
    outline: { enabled: false, width: 1, crease: 40, color: '#2b2b33' },
  },
  params: [
    numParam('material', 'threshold', 'Terminator', 0.1, -0.5, 0.6, 0.01, { primary: true, description: 'N·L where light turns to shade; higher moves the terminator toward the light.' }),
    numParam('material', 'strength', 'Shade strength', 1, 0, 1, 0.01, { primary: true, description: '0 shows the lit tone everywhere.' }),
    numParam('material', 'shadeValue', 'Shade value', 0.66, 0.2, 1, 0.01, { description: 'Brightness of the shade tone relative to the lit tone.' }),
    numParam('material', 'shadeHue', 'Shade hue shift', 16, -60, 60, 1, { unit: 'deg', primary: true, description: 'How far the shade hue moves toward the target hue.' }),
    numParam('material', 'shadeTarget', 'Shade target hue', 245, 0, 360, 1, { unit: 'deg', description: 'Hue the shade moves toward (245 = blue-violet).' }),
    numParam('material', 'shadeSaturation', 'Shade saturation', 1.08, 0.5, 1.6, 0.01, { unit: 'x' }),
    numParam('material', 'shadeMix', 'Shade colour mix', 0.12, 0, 1, 0.01, { description: 'Mixes the shade toward the background dark tone.' }),
    numParam('material', 'selfShadow', 'Self-shadow strength', 1, 0, 1, 0.01, { description: 'How fully cast shadows on the object take the shade tone.' }),
    selectParam('material', 'facetMode', 'Facets', 'coarse', [
      { value: 'coarse', label: 'Coarse (any mesh)' },
      { value: 'mesh', label: 'Mesh faces' },
      { value: 'smooth', label: 'Smooth' },
    ], { primary: true, description: 'Coarse snaps smooth normals to the triangles of a low-poly ball (already faceted meshes keep their faces); Mesh faces uses the triangles.' }),
    numParam('material', 'facetAngle', 'Facet size', 22, 8, 90, 1, { unit: 'deg', primary: true, description: 'Angular width of a coarse facet: 22 gives a 294-facet ball, 30 gives 102 facets, 90 a cube.' }),
    numParam('material', 'facetTone', 'Facet tone', 0.2, 0, 0.5, 0.01, { primary: true, description: 'Flat brightness step between facets inside each tone, so big planes read; 0 keeps exactly two tones.' }),
    numParam('material', 'facet', 'Mesh facet blend', 1, 0, 1, 0.01, { description: 'Mesh faces mode: 1 = flat triangles; 0 = the mesh normals.' }),
    numParam('material', 'shadowMargin', 'Self-shadow margin', 0.35, 0, 0.8, 0.01, { description: 'Cast shadows only where the surface faces the light by more than this N·L; below it the facets decide.' }),
    colorParam('material', 'accent', 'Accent colour', '#e4572e', { description: 'Parts close to this colour get the accent boost.' }),
    numParam('material', 'accentBoost', 'Accent boost', 0, 0, 1, 0.01, { description: 'Saturation and value boost of the accent parts.' }),
    numParam('material', 'accentRange', 'Accent range', 0.25, 0.02, 1, 0.01),
    ...lightParams(LIGHTS[0]!, ['azimuth', 'elevation']),
    selectParam('shadow', 'type', 'Ground shadow', 'soft', [
      { value: 'soft', label: 'Cast (hard)' },
      { value: 'flat', label: 'Flat projection' },
      { value: 'none', label: 'None' },
    ]),
    numParam('shadow', 'strength', 'Ground shadow strength', 1, 0, 1, 0.01),
    numParam('shadow', 'tone', 'Ground shade value', 0.84, 0.3, 1, 0.01, { description: 'Ground shadow tone relative to the background.' }),
    ...backgroundParams({ kind: 'solid', color: BG, color2: '#c6c6c6', dark: DARK }, ['solid', 'linear', 'radial'], ['color']),
    ...outlineParams({ enabled: false, width: 1, crease: 40, color: '#2b2b33' }),
  ],
}
