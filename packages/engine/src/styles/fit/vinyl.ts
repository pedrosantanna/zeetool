// Style fit data of `vinyl`: see StyleFit in ./types.ts. Distilled from docs/superpowers/research/2026-11-24-styles.md.
import { fit } from './types.js'

export const vinylFit = fit({
  geometry: {
    roundness: 0.8,
    bevelRadius: 0.05,
    segments: 'smooth',
    minFeature: 0.03,
    normals: 'smooth',
    separateParts: true,
    notes: [
      'Oversized head (head to body 1:2.5-3), simplified features (dot eyes as separate smooth meshes), bevelled ears and hands; 20-50k triangles.',
      'Keep real thickness on ears and nose (3-5% of the head) for the glow.',
      'Clothes with thickness (a shell offset of 1-2% from the body), seams, buttons and pockets sculpted, not textured.',
    ],
  },
  palette: {
    maxColors: 4,
    names: ['vinyl-coral'],
    notes: [
      '3-4 colours per image (skin, hair, red, white) on a saturated coral background.',
    ],
  },
  scene: {
    projection: 'perspective',
    elevation: 5,
    azimuth: 15,
    focalLength: 85,
    margin: 0.12,
    ground: 'soft contact shadow',
    background: 'saturated vertical gradient',
    notes: [
      'Portrait framing at chest level, slightly off-axis, subject about 65% of the height.',
    ],
  },
  adapt: [{ op: 'smooth', creaseAngle: 180 }, { op: 'inflate', amount: 0.01 }, { op: 'round', amount: 0.4 }],
  avoid: [
    'Sharp specular hotspots on skin.',
    'Subsurface on every material (only skin, ears, bubble).',
    'Flat lighting with no rim.',
  ],
})
