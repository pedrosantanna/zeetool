// Style fit data of `grain`: see StyleFit in ./types.ts. Distilled from docs/superpowers/research/2026-11-24-styles.md.
import { fit } from './types.js'

export const grainFit = fit({
  geometry: {
    roundness: 0.5,
    bevelRadius: 0.02,
    segments: 'medium',
    minFeature: 0.03,
    normals: 'smooth',
    separateParts: false,
    notes: [
      'Long simplified volumes: limbs as tubes of about 16 radial segments, blocks for garments, caps for heads; 3-10k triangles.',
      'Smooth normals so the gradient shading flows.',
      'Big readable shapes (minimum feature 3% of the height): grain eats detail.',
      'Exaggerate near-camera hands and feet.',
    ],
  },
  palette: {
    maxColors: 6,
    names: ['grain-poster'],
    notes: [
      '5-6 colours, 2-3 of them neutral (white, black, skin); a dominant background colour; shadow colours hue-shifted.',
    ],
  },
  scene: {
    projection: 'perspective',
    elevation: 12,
    azimuth: 20,
    focalLength: 35,
    margin: 0.1,
    ground: 'a plane at the bottom edge catching a long hard shadow',
    background: 'gradient with a large back shape',
    notes: [
      'Low camera angle with strong foreshortening, subject offset against a large flat circle.',
    ],
  },
  adapt: [{ op: 'smooth', creaseAngle: 180 }],
  avoid: [
    'Realistic ambient occlusion or specular.',
    'Soft shadows (the shadow is long and hard).',
    'Balanced symmetric centred composition.',
  ],
})
