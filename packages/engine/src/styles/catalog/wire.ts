import { boolParam, colorParam, numParam, selectParam, type StyleDef } from '../params.js'

const PAPER = '#E3E021'
const INK = '#2E3324'

/**
 * Duotone wireframe: every mesh is a solid, unlit ink fill with its edges punched through in the paper (background)
 * colour as constant-width lines: quad wireframe (triangle diagonals of near-planar quads dropped), the full
 * triangle wireframe, or feature edges only (boundaries and creases above the crease angle). Hidden lines are
 * removed by the depth-tested fill; a silhouette line between parts keeps overlapping parts apart. No lights,
 * shadows or gradients. The exploded view that goes with it is `look.explode` (Task 7.10), not part of the style.
 */
export const wireStyle: StyleDef = {
  id: 'wire',
  label: 'Wire',
  description: 'Duotone: a solid ink fill with the mesh edges drawn as thin lines in the background colour.',
  defaults: {
    background: { color: PAPER, dark: INK },
    light: { azimuth: -40, elevation: 50, followCamera: false },
    shadow: 'none',
    outline: { enabled: false, width: 1.2, crease: 180, color: PAPER },
  },
  params: [
    colorParam('material', 'ink', 'Ink', INK, { primary: true, description: 'Fill colour.' }),
    numParam('material', 'shadeHint', 'Shade hint', 0, 0, 0.3, 0.01, { description: 'Faint per-face lightening toward the key light (0 = one flat ink).' }),
    numParam('material', 'opacity', 'Fill opacity', 1, 0, 1, 0.01, { description: 'Lets the background show through the fill (lines stay).' }),
    selectParam('material', 'mode', 'Wire', 'quad', [
      { value: 'quad', label: 'Quad wireframe' },
      { value: 'full', label: 'Triangle wireframe' },
      { value: 'feature', label: 'Feature edges' },
    ], { primary: true }),
    numParam('material', 'width', 'Wire width', 1, 0.2, 4, 0.05, { unit: 'px', primary: true }),
    numParam('material', 'minCell', 'Minimum cell', 6, 0, 24, 0.5, { unit: 'px', description: 'Wire lines fade where triangles are smaller than this on screen (keeps dense meshes legible); 0 never fades.' }),
    numParam('material', 'featureWidth', 'Feature-edge width', 1.5, 0.2, 6, 0.05, { unit: 'px' }),
    numParam('material', 'crease', 'Feature angle', 30, 1, 120, 1, { unit: 'deg', description: 'Dihedral angle above which an edge is a feature edge.' }),
    numParam('material', 'wireOpacity', 'Wire opacity', 1, 0, 1, 0.01),
    boolParam('material', 'linked', 'Lines use background colour', true),
    colorParam('material', 'lineColor', 'Line colour', PAPER, { description: 'Used when the lines are not linked to the background.' }),
    boolParam('post:silhouette', 'on', 'Part silhouettes', true, { description: 'Line where one part passes in front of another.' }),
    numParam('post:silhouette', 'width', 'Silhouette width', 1.5, 0.5, 4, 0.05, { unit: 'px' }),
    colorParam('background', 'color', 'Background', PAPER, { primary: true, description: 'Paper colour; the lines use it too while linked.' }),
  ],
}
