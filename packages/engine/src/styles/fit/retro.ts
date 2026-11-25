// Style fit data of `retro`: see StyleFit in ./types.ts. Distilled from docs/superpowers/research/2026-11-24-styles.md.
import { fit } from './types.js'

export const retroFit = fit({
  geometry: {
    roundness: 0.1,
    bevelRadius: 0,
    segments: 'lowpoly',
    minFeature: 0.04,
    normals: 'facet',
    separateParts: true,
    notes: [
      '300-1500 triangles for a human, quads and triangles visible, no subdivision.',
      'Limbs 6-8 sides, heads 12-16 sided spheres.',
      'Split long polygons (1-2 cuts on anything wider than 25% of the screen): affine warp and vertex snapping tear large triangles.',
      'Vertex colours instead of fancy materials; separate head, torso and limbs so a 12 fps vertex animation can step.',
    ],
  },
  palette: {
    maxColors: 16,
    names: ['retro-16'],
    notes: [
      '16-32 colours, textures 64-128 px with nearest filtering and baked shading.',
    ],
  },
  scene: {
    projection: 'perspective',
    elevation: 10,
    azimuth: 25,
    focalLength: 24,
    margin: 0.25,
    ground: 'flat tile with a low-res texture, or none',
    background: 'solid mid-grey',
    notes: [
      'Wide field of view (60-75 degrees), eye-level or slightly high; character at 40-60% of the frame.',
    ],
  },
  adapt: [{ op: 'simplify', triangles: 1200 }, { op: 'facet' }, { op: 'snapColors', palette: 'retro-16' }],
  avoid: [
    'Smooth high-poly normals.',
    'Normal maps and specular.',
    'Anti-aliasing and mipmaps.',
    'Strong saturation.',
  ],
})
