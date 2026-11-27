// Style fit data of `sprite`: see StyleFit in ./types.ts. Distilled from docs/superpowers/research/2026-11-27-look-references.md (S03).
import { fit } from './types.js'

export const spriteFit = fit({
  geometry: {
    roundness: 0.1,
    bevelRadius: 0.005,
    segments: 'lowpoly',
    minFeature: 0.05,
    normals: 'facet',
    separateParts: true,
    notes: [
      'Hard-edged, chunky forms: boxes, slabs and short cylinders with 8-12 radial segments; round things step through the tone ramp.',
      'Minimum feature = 2x the pixel size in world units: smaller details disappear or turn into noise.',
      'Separate parts into distinct meshes or tagged groups: the outline pass draws a one-pixel line between them.',
      'Top faces should be flat and horizontal: they take the lightest tone and the edge highlight.',
    ],
  },
  palette: {
    maxColors: 32,
    names: ['pixel-16'],
    notes: [
      'One or two hues and a neutral per object, at mid saturation; the look derives light, mid, dark and deep tones with a hue shift.',
      'Avoid pure white and pure black fills: the look clamps value into a ceiling and a floor.',
    ],
  },
  scene: {
    projection: 'orthographic',
    elevation: 30,
    azimuth: 45,
    margin: 0.08,
    ground: 'none (no ground, no cast shadow)',
    background: 'solid warm taupe (#968d80)',
    notes: [
      'Pixel isometric: orthographic, azimuth 45 degrees, elevation 30; the key light comes from the upper left of the camera.',
    ],
  },
  adapt: [],
  avoid: [
    'Perspective cameras (the 2:1 isometric grid needs parallel projection).',
    'Textures with fine detail (the grid keeps about 200-240 pixels across a render).',
    'A ground plane or soft shadows (the reference has none).',
  ],
})
