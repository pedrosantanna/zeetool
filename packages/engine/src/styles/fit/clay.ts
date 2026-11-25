// Style fit data of `clay`: see StyleFit in ./types.ts. Distilled from docs/superpowers/research/2026-11-24-styles.md.
import { fit } from './types.js'

export const clayFit = fit({
  geometry: {
    roundness: 0.9,
    bevelRadius: 0.045,
    segments: 'smooth',
    minFeature: 0.02,
    normals: 'smooth',
    separateParts: true,
    notes: [
      'Everything chunky and bevelled: bevel radius 3-6% of the part size, 3-4 segments, smooth normals.',
      'Minimum feature about 2% of the composition height.',
      'Tubes with 24-48 radial segments; consistent thickness across parts.',
      'Leave 1-2% gaps between parts so AO draws contact lines.',
    ],
  },
  palette: {
    maxColors: 7,
    names: ['pastel-clay'],
    notes: [
      '4-6 pastel hues plus one near-neutral; one colour per part with value variation of 5%.',
    ],
  },
  scene: {
    projection: 'perspective',
    elevation: 15,
    azimuth: 0,
    focalLength: 45,
    margin: 0.15,
    ground: 'none visible; a soft contact shadow catcher',
    background: 'flat grey-lilac',
    notes: [
      'Front or slightly top-down (10-20 degrees), centred poster composition.',
    ],
  },
  adapt: [{ op: 'smooth', creaseAngle: 180 }, { op: 'round', amount: 0.6 }, { op: 'inflate', amount: 0.008 }],
  avoid: [
    'Sharp 90 degree edges (dark or glinting lines).',
    'High-frequency textures and glossy highlights.',
    'Intersections without AO.',
  ],
})
