// Style fit data of `illustration`: see StyleFit in ./types.ts. Distilled from docs/superpowers/research/2026-11-24-styles.md.
import { fit } from './types.js'

export const illustrationFit = fit({
  geometry: {
    roundness: 0.4,
    bevelRadius: 0.012,
    segments: 'smooth',
    minFeature: 0.02,
    normals: 'smooth',
    separateParts: true,
    notes: [
      'Chunky bevelled solids with 48-64 radial segments so silhouettes stay smooth at 4x zoom.',
      'Give every sub-object its own part name (kit option `part`): the outline pass draws no line where meshes of one part meet.',
      'Bevel 1-1.5% of the height on hard-surface props; thin parts at least 2 px at output scale.',
    ],
  },
  palette: {
    maxColors: 10,
    names: ['illustration'],
    notes: [
      'Use the Snuffle ramps (indigo, peach, pistachio, butter, lavender) at steps 300-600; one colour per part.',
    ],
  },
  scene: {
    projection: 'orthographic',
    elevation: 35.264,
    azimuth: 45,
    margin: 0.1,
    ground: 'flat cast shadow on the background (look.shadow flat)',
    background: 'one of the illustration backgrounds (Indigo 400 default)',
    notes: [
      'True isometric: elevation 35.264, azimuth 45; render at 2x for crisp 1 px lines.',
    ],
  },
  adapt: [{ op: 'smooth', creaseAngle: 35 }, { op: 'snapColors', palette: 'illustration' }],
  avoid: [
    'Perspective cameras (the style expects isometric).',
    'Details under 3 px at output size (they turn into line clutter).',
    'Ambient occlusion and gradients.',
  ],
})
