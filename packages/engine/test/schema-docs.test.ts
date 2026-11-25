import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { objectFileSchema } from '../src/schema/object.js'
import { sceneFileSchema, TRACK_TARGET_PATTERN, EASES } from '../src/schema/scene.js'
import { LIGHTING_PRESETS } from '../src/lighting/presets.js'
import { VIDEO_PRESETS } from '../src/render/videoPresets.js'
import { MAX_MESH_OP_DEPTH, MAX_MESH_OP_NODES, meshOpSchema } from '../src/schema/meshOps.js'
import { BUILTIN_TEXTURES, PRESET_LABELS, PRESET_PARAMS } from '../src/shaders/params.js'
import { MAX_RENDER_DIMENSION, RENDER_PRESETS, effectiveSupersample } from '../src/render/presets.js'
import { HUMANOID_PARENT, requiredBonesMissing } from '../src/rig/humanoid.js'
import { LOOP_DURATIONS } from '../src/rig/loops.js'
import { mannequinProportions } from '../src/rig/mannequin.js'
import { CHARACTER_STYLES, HUMANOID_BONES, LOOP_IDS } from '../src/schema/object.js'
import { STYLE_CATALOG, STYLE_IDS } from '../src/styles/catalog.js'
import { STYLE_FIT } from '../src/styles/fit.js'
import { NAMED_PALETTES } from '../src/model/palette.js'
import { ANIMATION_UNSUPPORTED, EXPORT_FORMATS, USDZ_STATIC_WARNING } from '../src/export/formats.js'
// @ts-expect-error plain .mjs script without type declarations
import { buildDocJobs } from '../../../scripts/gen-schema-docs.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '../../..')

const jobs: { out: string; render: () => string }[] = buildDocJobs({
  z,
  objectFileSchema,
  sceneFileSchema,
  TRACK_TARGET_PATTERN,
  EASES,
  LIGHTING_PRESETS,
  VIDEO_PRESETS,
  meshOpSchema,
  MAX_MESH_OP_DEPTH,
  MAX_MESH_OP_NODES,
  RENDER_PRESETS,
  MAX_RENDER_DIMENSION,
  effectiveSupersample,
  PRESET_PARAMS,
  PRESET_LABELS,
  BUILTIN_TEXTURES,
  HUMANOID_BONES,
  HUMANOID_PARENT,
  requiredBonesMissing,
  LOOP_IDS,
  LOOP_DURATIONS,
  CHARACTER_STYLES,
  mannequinProportions,
  EXPORT_FORMATS,
  ANIMATION_UNSUPPORTED,
  USDZ_STATIC_WARNING,
  STYLE_IDS,
  STYLE_CATALOG,
  STYLE_FIT,
  NAMED_PALETTES,
})

describe('generated skill references', () => {
  for (const out of [
    'skills/zee-object/references/object-schema.md',
    'skills/zee-mesh/references/mesh-ops.md',
    'skills/zee-render/references/render-presets.md',
    'skills/zee-shader/references/presets.md',
    'skills/zee-shader/references/styles.md',
    'skills/zee-scene/references/scene-schema.md',
    'skills/zee-scene/references/lighting-and-video.md',
    'skills/zee-rig/references/humanoid-bones.md',
    'skills/zee-animate/references/loops-and-deformers.md',
    'skills/zee-character/references/character-params.md',
    'skills/zee-export/references/formats.md',
    'skills/zee-style/references/styles.md',
  ]) {
    it(`${out} is up to date`, () => {
      const job = jobs.find((j) => j.out === out)
      expect(job, `no generator job for ${out}`).toBeDefined()
      const committed = fs.readFileSync(path.join(root, out), 'utf8')
      expect(committed, `${out} is stale: run \`pnpm docs:schema\``).toBe(job!.render())
    })
  }
})
