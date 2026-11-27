// Style fit data of `lowpoly`: see StyleFit in ./types.ts. Distilled from docs/superpowers/research/2026-11-24-styles.md.
import { fit } from './types.js'

export const lowpolyFit = fit({
  geometry: {
    roundness: 0.05,
    bevelRadius: 0,
    segments: 'lowpoly',
    minFeature: 0.04,
    normals: 'facet',
    separateParts: true,
    notes: [
      'Large readable planes: 300-1500 triangles per character, limbs as 6-8 sided prisms, heads as 8-12 sided low spheres.',
      'Normals strictly faceted (no smoothing groups).',
      'Keep parts separated (head, torso, arms) so self-shadows read and joints bend on rigid pivots.',
      'Light-coloured parts need a visible shade tone: avoid pure white.',
      'Adapting existing geometry: simplify to about 400 triangles per mesh (a character keeps its skin/outfit groups), then facet; the style keeps faceted meshes\' own faces. Smooth meshes left unadapted get coarse shader facets instead.',
    ],
  },
  palette: {
    maxColors: 12,
    names: ['lowpoly-6'],
    notes: [
      'Two tones per surface; ground lit tone equals the background grey, shade about 12% darker.',
    ],
  },
  scene: {
    projection: 'perspective',
    elevation: 20,
    azimuth: 30,
    focalLength: 85,
    margin: 0.2,
    ground: 'a plain plane catching the hard shadow in the same two tones',
    background: 'plain light grey',
    notes: [
      'Longer lens (fov 25-35) or orthographic, three-quarter view slightly above eye level; frame the full body with generous empty space.',
    ],
  },
  adapt: [{ op: 'simplify', triangles: 400 }, { op: 'facet' }],
  avoid: [
    'Smooth normals, specular and gradients.',
    'Coplanar faces (z-fighting reads as noise).',
    'Tiny shadow-casting details (speckle).',
  ],
})
