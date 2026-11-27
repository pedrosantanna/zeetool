// Style fit data of `duotone`: see StyleFit in ./types.ts. Distilled from docs/superpowers/research/2026-11-27-look-references.md (S08).
import { fit } from './types.js'

export const duotoneFit = fit({
  geometry: {
    roundness: 0.35,
    bevelRadius: 0.012,
    segments: 'medium',
    minFeature: 0.012,
    normals: 'smooth',
    separateParts: true,
    notes: [
      'Albedo is ignored: carry the design in form, bevels and separate parts, not in colour.',
      'Bevel every edge a little (about 1% of the height) so the line and the sun catch it.',
      'Leave small gaps between parts so occlusion and the line separate them.',
      'Dioramas and cutaway rooms read best: a floor and one or two walls give the sun something to cast onto.',
    ],
  },
  palette: {
    maxColors: 1,
    names: ['illustration'],
    notes: [
      'Colours are ignored (a faint trace stays at albedo 0.15); the gradient map supplies navy, teal and cream.',
    ],
  },
  scene: {
    projection: 'orthographic',
    elevation: 30,
    azimuth: 40,
    margin: 0.12,
    ground: 'a clay slab under the content; the sun casts long crisp shadows onto it',
    background: 'flat deep navy with a radial lift around the content, darker than the darkest object tone',
    notes: [
      'Near-orthographic isometric: orthographic, azimuth about 40 degrees, elevation about 30 degrees.',
    ],
  },
  adapt: [{ op: 'smooth', creaseAngle: 40 }],
  avoid: [
    'Relying on colour or texture to separate parts: albedo is ignored.',
    'Thin flat sheets with no thickness: they vanish against the field.',
    'A light background: the field must stay darker than the darkest object tone.',
  ],
})
