// Style fit data of `gradient`: see StyleFit in ./types.ts. Distilled from docs/superpowers/research/2026-11-27-look-references.md (S11).
import { fit } from './types.js'

export const gradientFit = fit({
  geometry: {
    roundness: 0.7,
    bevelRadius: 0.03,
    segments: 'smooth',
    minFeature: 0.03,
    normals: 'smooth',
    separateParts: true,
    notes: [
      'Rounded, sculpted, pillowy forms (crowns as lobes, trunks as tapered tubes) with smooth normals so the ramp flows.',
      'The ramp runs inside each mesh\'s own bounds: model every object (or part) as its own mesh, tall enough to carry a visible top-to-bottom ramp.',
      'No hard creases: there is no outline and no specular to describe an edge.',
    ],
  },
  palette: {
    maxColors: 12,
    names: ['illustration'],
    notes: [
      'Any saturated hue per object: the style shifts it warm at the top and cool at the bottom (orange to magenta, cyan to violet, green to teal).',
      'Brown is the neutral: keep the floor a mid-dark warm brown and let every object bring its own hue.',
      'Avoid near-white and near-black albedo: the ramp has nothing to shift.',
    ],
  },
  scene: {
    projection: 'perspective',
    elevation: 35,
    azimuth: 25,
    focalLength: 50,
    margin: 0.03,
    ground: 'a mid-dark warm brown floor (#7a4d3a) that fills the frame, a soft dark ellipse under each object',
    background: 'the floor colour, so no horizon shows from above',
    notes: [
      'Catalogue layout: many objects spread over the floor, none touching, about 35 degrees from the ground.',
    ],
  },
  adapt: [{ op: 'smooth', creaseAngle: 180 }],
  avoid: [
    'Specular highlights, outlines and hard cast shadows.',
    'Objects that are one flat colour with no height (a flat card has no ramp to show).',
    'A grey or cold floor: the warm brown is what lets every hue read.',
  ],
})
