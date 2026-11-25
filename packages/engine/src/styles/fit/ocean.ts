// Style fit data of `ocean`: see StyleFit in ./types.ts. Distilled from docs/superpowers/research/2026-11-24-styles.md.
import { fit } from './types.js'

export const oceanFit = fit({
  geometry: {
    roundness: 0.5,
    bevelRadius: 0.02,
    segments: 'medium',
    minFeature: 0.03,
    normals: 'smooth',
    separateParts: false,
    notes: [
      'The water plane is built by the style; model floating objects with their waterline slightly overlapping the surface (foam comes from the depth difference).',
      'Boats and rocks as closed, simply shaped hulls.',
    ],
  },
  palette: {
    maxColors: 6,
    names: ['ocean-teal'],
    notes: [
      'Deep teal or navy water, warm sun, desaturated sky.',
    ],
  },
  scene: {
    projection: 'perspective',
    elevation: 10,
    azimuth: 30,
    focalLength: 35,
    margin: 0.1,
    ground: 'the animated water plane',
    background: 'sky',
    notes: [
      'Low camera (3-15 degrees above the horizon) for long glints, horizon at the upper third; sun at 2-30 degrees elevation.',
    ],
  },
  adapt: [{ op: 'smooth', creaseAngle: 40 }],
  avoid: [
    'A near-white sun over flat-coloured water (blows out; use an exposure of 0.1-0.5).',
    'Visible normal-map tiling.',
  ],
})
