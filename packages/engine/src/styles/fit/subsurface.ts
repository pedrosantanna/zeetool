// Style fit data of `subsurface`: see StyleFit in ./types.ts. Distilled from docs/superpowers/research/2026-11-24-styles.md.
import { fit } from './types.js'

export const subsurfaceFit = fit({
  geometry: {
    roundness: 0.7,
    bevelRadius: 0.04,
    segments: 'smooth',
    minFeature: 0.05,
    normals: 'smooth',
    separateParts: false,
    notes: [
      'Translucency needs volume: closed, rounded, fairly thick forms; minimum thickness about 5% of the size (thin tips glow most).',
      '5-20k triangles, smooth normals, consistent winding, clean topology.',
      'No coplanar interior faces (they corrupt back-face depth).',
    ],
  },
  palette: {
    maxColors: 5,
    names: ['subsurface-warm'],
    notes: [
      'One warm hue family plus a dark neutral.',
    ],
  },
  scene: {
    projection: 'perspective',
    elevation: 15,
    azimuth: 30,
    focalLength: 60,
    margin: 0.15,
    ground: 'soft shadow',
    background: 'dark neutral gradient',
    notes: [
      'Subject at two-thirds view, strong light behind and slightly above.',
    ],
  },
  adapt: [{ op: 'smooth', creaseAngle: 180 }, { op: 'round', amount: 0.3 }],
  avoid: [
    'Open meshes.',
    'Intersecting parts.',
    'Uniform-thickness slabs (no glow variation).',
    'Many overlapping translucent objects.',
  ],
})
