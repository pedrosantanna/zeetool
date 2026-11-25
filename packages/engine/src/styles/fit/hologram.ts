// Style fit data of `hologram`: see StyleFit in ./types.ts. Distilled from docs/superpowers/research/2026-11-24-styles.md.
import { fit } from './types.js'

export const hologramFit = fit({
  geometry: {
    roundness: 0.4,
    bevelRadius: 0.01,
    segments: 'smooth',
    minFeature: 0.02,
    normals: 'smooth',
    separateParts: false,
    notes: [
      'A closed surface-rich shape (knots, crystals, character scans) with 20-100k triangles for smooth fresnel and ripples.',
      'Smooth normals (faceted normals show as fresnel facets).',
      'Glitch slices need at least 100 vertical rings; an optional inner mesh at 0.9 scale adds depth.',
    ],
  },
  palette: {
    maxColors: 4,
    names: ['hologram-cyan'],
    notes: [
      'One hue (cyan, green or magenta) plus a white-hot highlight.',
    ],
  },
  scene: {
    projection: 'perspective',
    elevation: -5,
    azimuth: 20,
    focalLength: 50,
    margin: 0.15,
    ground: 'none (a faint grid floor and fog help)',
    background: 'dark',
    notes: [
      'Slightly below the subject.',
    ],
  },
  adapt: [{ op: 'smooth', creaseAngle: 180 }],
  avoid: [
    'Opaque fill.',
    'Lighting-dependent shading (it is emissive).',
    'Dense wireframes that alias.',
    'Bright backgrounds (additive blending vanishes).',
  ],
})
