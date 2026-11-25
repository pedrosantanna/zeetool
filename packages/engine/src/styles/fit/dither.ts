// Style fit data of `dither`: see StyleFit in ./types.ts. Distilled from docs/superpowers/research/2026-11-24-styles.md.
import { fit } from './types.js'

export const ditherFit = fit({
  geometry: {
    roundness: 0.3,
    bevelRadius: 0.01,
    segments: 'medium',
    minFeature: 0.05,
    normals: 'smooth',
    separateParts: true,
    notes: [
      'Anime-proportioned low/mid-poly heads (3-6k triangles) with clean stylised planes.',
      'Hair as 6-10 chunky separate clumps; faces nearly flat with eyes as separate flat-colour meshes.',
      'Smooth normals on skin and cloth so band thresholds fall in clean arcs, faceted on hair clump tips.',
      'Design shapes to read at 320 px wide; features under 2 low-res pixels vanish.',
    ],
  },
  palette: {
    maxColors: 16,
    names: ['pc98-16'],
    notes: [
      '16 colours shared by the whole scene (skin 3 tones, hair 3, cloth 3, outline, white, 2 background); assign materials to palette indices.',
    ],
  },
  scene: {
    projection: 'orthographic',
    elevation: 10,
    azimuth: 25,
    margin: 0.12,
    ground: 'minimal',
    background: 'flat-painted plane with a dithered gradient',
    notes: [
      'Frontal three-quarter bust or full figure; snap the camera to the pixel grid.',
    ],
  },
  adapt: [{ op: 'smooth', creaseAngle: 50 }, { op: 'snapColors', palette: 'pc98-16' }],
  avoid: [
    'PBR and full-resolution gradients.',
    'More than 16 colours.',
    'Outlines thicker than one low-res pixel.',
    'Sub-pixel camera motion.',
  ],
})
