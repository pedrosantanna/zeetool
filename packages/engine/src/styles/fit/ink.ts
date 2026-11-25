// Style fit data of `ink`: see StyleFit in ./types.ts. Distilled from docs/superpowers/research/2026-11-24-styles.md.
import { fit } from './types.js'

export const inkFit = fit({
  geometry: {
    roundness: 0.2,
    bevelRadius: 0.01,
    segments: 'medium',
    minFeature: 0.015,
    normals: 'smooth',
    separateParts: true,
    notes: [
      'Hard-surface parts with consistent bevels (0.5-1.5% of the part size, 1-2 segments) so edges catch an outline and a highlight sliver.',
      'Cylinders 24-32 segments, smooth along the sweep and split at the cap edges.',
      'Flat panels as separate bodies so id edges draw the panel lines.',
    ],
  },
  palette: {
    maxColors: 2,
    names: ['ink-brown'],
    notes: [
      'Paper plus one ink.',
    ],
  },
  scene: {
    projection: 'orthographic',
    elevation: 35.264,
    azimuth: 45,
    margin: 0.1,
    ground: 'white plane with ink shadow only',
    background: 'paper',
    notes: [
      'Isometric (45, 35.264) or cabinet oblique projection; no depth of field.',
    ],
  },
  adapt: [{ op: 'smooth', creaseAngle: 30 }, { op: 'snapColors', palette: 'ink-brown' }],
  avoid: [
    'Gradients and specular.',
    'Colour variety.',
    'Perspective.',
    'Soft shadows.',
  ],
})
