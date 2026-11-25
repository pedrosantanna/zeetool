// Style fit data of `lineart`: see StyleFit in ./types.ts. Distilled from docs/superpowers/research/2026-11-24-styles.md.
import { fit } from './types.js'

export const lineartFit = fit({
  geometry: {
    roundness: 0.25,
    bevelRadius: 0.01,
    segments: 'medium',
    minFeature: 0.03,
    normals: 'smooth',
    separateParts: true,
    notes: [
      'CAD-like bevelled solids with a chamfer of 1-2% of the height (1-2 segments) on every edge, so a thin highlight remains.',
      'Every sub-object separate (ids drive the edges); cylinders 32 segments.',
      'Planar faces flat, rounded faces smooth (weighted normals) so only real creases draw lines.',
    ],
  },
  palette: {
    maxColors: 8,
    names: ['lineart-blue'],
    notes: [
      'White main body plus 6-8 saturated spot colours for props.',
    ],
  },
  scene: {
    projection: 'orthographic',
    elevation: 35.264,
    azimuth: 45,
    margin: 0.08,
    ground: 'none; a flat cast shadow tinted by the ink',
    background: 'background colour only',
    notes: [
      'Render at 2x and downsample for 1 px lines; subject centred with 8% margins.',
    ],
  },
  adapt: [{ op: 'smooth', creaseAngle: 30 }],
  avoid: [
    'Perspective.',
    'Ambient occlusion and gradients.',
    'Details smaller than 3 px.',
    'Coplanar surfaces without separate parts.',
  ],
})
