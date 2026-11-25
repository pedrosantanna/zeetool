// Style fit data of `pixel`: see StyleFit in ./types.ts. Distilled from docs/superpowers/research/2026-11-24-styles.md.
import { fit } from './types.js'

export const pixelFit = fit({
  geometry: {
    roundness: 0.15,
    bevelRadius: 0.01,
    segments: 'lowpoly',
    minFeature: 0.04,
    normals: 'facet',
    separateParts: true,
    notes: [
      'Chunky simple primitives, lightly bevelled (1-2 segments).',
      'Minimum feature = 1.5x the pixel size in world units (features smaller than 1-2 low-res pixels vanish).',
      'Faceted normals on crystals, smooth on soft shapes: the normal-edge pass lights every crease.',
      'Separate parts into distinct meshes so depth and normal edges delineate them.',
    ],
  },
  palette: {
    maxColors: 16,
    names: ['pixel-16'],
    notes: [
      '8-16 colours; textures 16-64 px with nearest filtering.',
    ],
  },
  scene: {
    projection: 'orthographic',
    elevation: 30,
    azimuth: 45,
    margin: 0.2,
    ground: 'checker or flat tile; soft shadow',
    background: 'flat colour',
    notes: [
      'Pixel-aligned orthographic isometric; the subject fills about 60% of the frame.',
    ],
  },
  adapt: [{ op: 'simplify', ratio: 0.5 }, { op: 'snapColors', palette: 'pixel-16' }],
  avoid: [
    'Perspective cameras.',
    'Mipmaps and linear filtering.',
    'Subpixel camera motion.',
    'Tiny geometry and high-frequency textures (shimmer).',
  ],
})
