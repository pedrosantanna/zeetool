// Style fit data of `toon`: see StyleFit in ./types.ts. Distilled from docs/superpowers/research/2026-11-24-styles.md.
import { fit } from './types.js'

export const toonFit = fit({
  geometry: {
    roundness: 0.35,
    bevelRadius: 0.015,
    segments: 'medium',
    minFeature: 0.025,
    normals: 'smooth',
    separateParts: true,
    notes: [
      'Simple convex volumes with a clean silhouette and no interior noise; 2-5k triangles; sharp bevels only where wanted.',
      'Smooth, consistent normals so the outline hull stays closed at hard edges.',
      'Separate parts (face, hair, clothes) so the outline segments them.',
    ],
  },
  palette: {
    maxColors: 6,
    names: ['toon-6'],
    notes: [
      '3-6 base colours, each with a matching shade tone.',
    ],
  },
  scene: {
    projection: 'perspective',
    elevation: 10,
    azimuth: 30,
    focalLength: 60,
    margin: 0.12,
    ground: 'soft contact shadow',
    background: 'solid or plain gradient',
    notes: [
      'Slightly low angle, centred subject with margin (fov 35-50).',
    ],
  },
  adapt: [{ op: 'smooth', creaseAngle: 45 }],
  avoid: [
    'Thin geometry (the outline swallows it).',
    'Open meshes with an outline hull.',
    'Heavy textures.',
  ],
})
