// Style fit data of `riso`: see StyleFit in ./types.ts. Distilled from docs/superpowers/research/2026-11-24-styles.md.
import { fit } from './types.js'

export const risoFit = fit({
  geometry: {
    roundness: 0.5,
    bevelRadius: 0.02,
    segments: 'medium',
    minFeature: 0.04,
    normals: 'smooth',
    separateParts: true,
    notes: [
      'Simple graphic rounded shapes with strong silhouettes, 1-3k triangles per object; shading becomes dot density.',
      'Split objects by ink assignment (which ink fills which part).',
      'Use big soft lighting gradients so the dot screen has something to modulate.',
    ],
  },
  palette: {
    maxColors: 4,
    names: ['riso-coral-navy-plum', 'riso-blue-yellow-red', 'riso-teal-orange-black'],
    notes: [
      '3-4 inks at most; overlaps provide extra colours.',
    ],
  },
  scene: {
    projection: 'orthographic',
    elevation: 25,
    azimuth: 30,
    margin: 0.12,
    ground: 'none, or a cast shadow printed in the darkest ink',
    background: 'paper colour only',
    notes: [
      'Flat frontal or three-quarter view, centred, margins around.',
    ],
  },
  adapt: [{ op: 'smooth', creaseAngle: 60 }, { op: 'snapColors', palette: 'riso-coral-navy-plum' }],
  avoid: [
    'Realistic AO and specular.',
    'Many ink colours.',
    'High-resolution smooth gradients.',
    'Dot cells below 4 px.',
  ],
})
