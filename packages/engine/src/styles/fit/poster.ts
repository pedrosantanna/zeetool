// Style fit data of `poster`: see StyleFit in ./types.ts. Distilled from docs/superpowers/research/2026-11-24-styles.md.
import { fit } from './types.js'

export const posterFit = fit({
  geometry: {
    roundness: 0.1,
    bevelRadius: 0.008,
    segments: 'lowpoly',
    minFeature: 0.02,
    normals: 'facet',
    separateParts: true,
    notes: [
      'Hard-surface, low-poly, chunky objects: straight planes, rounded parts as 12-20 sided prisms.',
      'A single chamfer (1 segment) so edges create a thin lighter tone strip.',
      'Each part a separate colour so palette assignment is clear; no screws or labels unless bold.',
    ],
  },
  palette: {
    maxColors: 16,
    names: ['poster-5x3'],
    notes: [
      '5 hues x 3 tones plus black; one hue per object, cream for neutrals; adjacent faces differ in tone, adjacent objects differ in hue.',
    ],
  },
  scene: {
    projection: 'perspective',
    elevation: 30,
    azimuth: 35,
    focalLength: 35,
    margin: 0.04,
    ground: 'none, or a black plane',
    background: 'black or cream',
    notes: [
      'Three-quarter high angle or axonometric, a tight crop filling the frame with overlapping objects.',
    ],
  },
  adapt: [{ op: 'facet' }, { op: 'snapColors', palette: 'poster-5x3' }],
  avoid: [
    'Gradients and ambient occlusion.',
    'Outlines and specular.',
    'Smooth normals and soft shadows.',
    'Too many hues per object.',
  ],
})
