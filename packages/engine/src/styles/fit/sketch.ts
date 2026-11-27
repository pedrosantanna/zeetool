// Style fit data of `sketch`: see StyleFit in ./types.ts. Distilled from docs/superpowers/research/2026-11-27-look-references.md (S07, S12).
import { fit } from './types.js'

export const sketchFit = fit({
  geometry: {
    roundness: 0.15,
    bevelRadius: 0,
    segments: 'medium',
    minFeature: 0.03,
    normals: 'facet',
    separateParts: true,
    notes: [
      'Hard-surface forms with clear planes and long straight edges suit it best: every straight feature edge becomes a construction line that overshoots its corners.',
      'Keep planar faces flat (split normals at creases) so each face takes one tint; curved parts step through two tints.',
      'No bevels: a bevel turns one crisp edge into two short ones that draw no construction line.',
      'Separate parts get an inner line where they meet; details smaller than about 3% of the height read as noise.',
      'Curved organic forms (characters, plants) get few construction lines by design; their silhouette and tints carry them.',
    ],
  },
  palette: {
    maxColors: 6,
    names: ['lineart-blue', 'illustration'],
    notes: [
      'The look draws in one ink: authored colours only shift the tint (a dark part sits one step darker, a texture shows as a tint variation).',
      'Use light, mid and dark parts to separate materials; hue is ignored.',
    ],
  },
  scene: {
    projection: 'perspective',
    elevation: 35,
    azimuth: 35,
    focalLength: 35,
    margin: 0.08,
    ground: 'none: flat cast shadows in the shadow tint on the paper (the layout preset adds a grey ground plane)',
    background: 'paper white',
    notes: [
      'High three-quarter view with some convergence, like a design sketch (S07: about 35 mm, 35° elevation).',
      'Key light from the front right, about 40° high: faces toward it stay paper, tops take the light tint, faces away the mid tint.',
      'Layout preset (S12): 24 mm at eye level, two-point perspective.',
    ],
  },
  adapt: [{ op: 'smooth', creaseAngle: 30 }],
  avoid: [
    'Bevelled or subdivided hard-surface models (the construction lines need long straight edges).',
    'Relying on hue to separate parts: everything prints in one ink.',
    'Orthographic cameras for scenes: the sketch reads best with some convergence.',
  ],
})
