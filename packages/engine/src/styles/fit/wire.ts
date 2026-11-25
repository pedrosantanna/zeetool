// Style fit data of `wire`: see StyleFit in ./types.ts. Distilled from docs/superpowers/research/2026-11-24-styles.md.
import { fit } from './types.js'

export const wireFit = fit({
  geometry: {
    roundness: 0.2,
    bevelRadius: 0.01,
    segments: 'medium',
    minFeature: 0.03,
    normals: 'smooth',
    separateParts: true,
    notes: [
      'Each part a separate, closed, tidy quad mesh: an all-quad grid of 6-24 segments per face gives a legible wire.',
      'Bevels with 2 segments, cylinders 24-32 sides with even rings.',
      'Keep wire density uniform (8-20 px cell spacing at output): subdivide large flat panels, do not over-subdivide small parts.',
      'Internal parts (PCB, battery, screws) as distinct meshes stacked in assembly order for the exploded view.',
    ],
  },
  palette: {
    maxColors: 2,
    names: ['wire-duo'],
    notes: [
      'Exactly two colours plus an optional accent for one highlighted part.',
    ],
  },
  scene: {
    projection: 'orthographic',
    elevation: 30,
    azimuth: 45,
    margin: 0.2,
    ground: 'none',
    background: 'one flat saturated colour',
    notes: [
      'Axonometric, no depth of field, centred vertical stack with generous negative space; pairs with look.explode.',
    ],
  },
  adapt: [{ op: 'smooth', creaseAngle: 30 }],
  avoid: [
    'Gradients and lighting.',
    'Perspective.',
    'Uneven wire density.',
    'Triangle diagonals in the quad wire.',
    'Shadows.',
  ],
})
