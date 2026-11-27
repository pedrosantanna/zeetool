// Style fit data of `screentone`: see StyleFit in ./types.ts. Distilled from docs/superpowers/research/2026-11-27-look-references.md (S05).
import { fit } from './types.js'

export const screentoneFit = fit({
  geometry: {
    roundness: 0.3,
    bevelRadius: 0.012,
    segments: 'smooth',
    minFeature: 0.015,
    normals: 'smooth',
    separateParts: true,
    notes: [
      'Smooth, bevelled product-like forms (kettle, bottle, cabinet): broad gradients need smooth normals and a small bevel that catches a crisp highlight.',
      'Mix glossy and matte parts through material roughness: matte parts get a smaller, fainter highlight.',
      'Keep parts separate so the stacked shadow shapes read on each one.',
    ],
  },
  palette: {
    maxColors: 12,
    names: ['illustration'],
    notes: [
      'Muted neutrals (warm greys, mauves) with two or three small saturated accents (red, blue, ochre); the style mutes everything else.',
      'Keep more than half of the frame dark: the object is the light.',
    ],
  },
  scene: {
    projection: 'perspective',
    elevation: 50,
    azimuth: 35,
    focalLength: 24,
    margin: 0.04,
    ground: 'dark warm floor catching the hard dotted shadow',
    background: 'deep green-black to dark teal gradient',
    notes: [
      'About 24 mm from high above with visible convergence, cropped tight.',
    ],
  },
  adapt: [],
  avoid: [
    'Pure white or pure black albedo (the style supplies both through highlight and shadow).',
    'Tiny shadow-casting details: they turn into stipple noise.',
  ],
})
