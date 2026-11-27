// Style fit data of `screentone`: see StyleFit in ./types.ts. Distilled from docs/superpowers/research/2026-11-27-look-references.md.
import { fit } from './types.js'

export const screentoneFit = fit({
  geometry: {
    roundness: 0.3,
    bevelRadius: 0.01,
    segments: 'medium',
    minFeature: 0.01,
    normals: 'smooth',
    separateParts: false,
    notes: [
      'The style keeps the authored materials: model what the object needs, with no style-specific constraints.',
    ],
  },
  palette: {
    maxColors: 16,
    names: ['illustration'],
    notes: [
      'Keep the authored colours.',
    ],
  },
  scene: {
    projection: 'perspective',
    elevation: 25,
    azimuth: 35,
    focalLength: 50,
    margin: 0.12,
    ground: 'as authored',
    background: 'as authored',
    notes: [
      'Nothing is forced; the scene lighting and environment apply.',
    ],
  },
  adapt: [],
  avoid: [
    'Starting a style-specific adaptation: pick another style first.',
  ],
})
