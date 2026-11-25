// Style fit data of `hatch`: see StyleFit in ./types.ts. Distilled from docs/superpowers/research/2026-11-24-styles.md.
import { fit } from './types.js'

export const hatchFit = fit({
  geometry: {
    roundness: 0.35,
    bevelRadius: 0.015,
    segments: 'medium',
    minFeature: 0.025,
    normals: 'smooth',
    separateParts: true,
    notes: [
      'Clean exaggerated forms with consistent, unstretched UVs (hatching follows UV); 2-8k triangles per character.',
      'Smooth normals on organic surfaces so the terminator is a clean curve; hard edges only where the real object has them.',
      'Separate cloth, skin and hair materials so each gets its own hatch angle (15, 60, 105 degrees).',
    ],
  },
  palette: {
    maxColors: 6,
    names: ['hatch-comic'],
    notes: [
      'Flat saturated fills, 4-6 colours, black ink.',
    ],
  },
  scene: {
    projection: 'perspective',
    elevation: 10,
    azimuth: 30,
    focalLength: 65,
    margin: 0.1,
    ground: 'plane with hatched shadow',
    background: 'paper or flat colour with halftone vignette',
    notes: [
      'Low-ish dramatic angle (fov 30-40), strong key, clear silhouettes.',
    ],
  },
  adapt: [{ op: 'smooth', creaseAngle: 40 }],
  avoid: [
    'Soft gradients and specular.',
    'Hatch thinner than 1.2 px.',
    'Many light sources (the hatch tone turns to mush).',
  ],
})
