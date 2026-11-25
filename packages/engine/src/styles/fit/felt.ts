// Style fit data of `felt`: see StyleFit in ./types.ts. Distilled from docs/superpowers/research/2026-11-24-styles.md.
import { fit } from './types.js'

export const feltFit = fit({
  geometry: {
    roundness: 0.85,
    bevelRadius: 0.04,
    segments: 'smooth',
    minFeature: 0.03,
    normals: 'smooth',
    separateParts: true,
    notes: [
      'Soft, slightly lumpy forms: noise displacement of 2-5% of the head size; head 15-30k triangles with smooth normals.',
      'Hair as separate thick rope or clump meshes (twisted tubes, 8-12 radial segments) so shells grow along them.',
      'UVs without stretching and uniform texel density: fibre density depends on UV.',
      'Ears, nose and tongue as separate parts with a thin crease (1-2% of the size) where felt pieces join.',
      'Eyes smooth and glossy, teeth smooth matte.',
    ],
  },
  palette: {
    maxColors: 6,
    names: ['felt-warm'],
    notes: [
      'Muted but saturated local colours: a warm skin family, brown hair, one garment colour.',
    ],
  },
  scene: {
    projection: 'perspective',
    elevation: 5,
    azimuth: 20,
    focalLength: 70,
    margin: 0.1,
    ground: 'none; soft shadow',
    background: 'smooth warm gradient',
    notes: [
      'Slightly low three-quarter portrait, tight on head and shoulders.',
    ],
  },
  adapt: [{ op: 'smooth', creaseAngle: 180 }, { op: 'inflate', amount: 0.012 }, { op: 'round', amount: 0.5 }],
  avoid: [
    'Perfectly smooth hard-edged shapes.',
    'Uniform fibre length.',
    'Specular highlights on fibres.',
    'Tiny faces without shell LOD.',
  ],
})
