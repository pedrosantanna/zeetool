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
})

describe('generated skill references', () => {
  for (const out of [
    'skills/zee-object/references/object-schema.md',
    'skills/zee-mesh/references/mesh-ops.md',
    'skills/zee-render/references/render-presets.md',
    'skills/zee-shader/references/presets.md',
    'skills/zee-scene/references/scene-schema.md',
    'skills/zee-scene/references/lighting-and-video.md',
  ]) {
    it(`${out} is up to date`, () => {
      const job = jobs.find((j) => j.out === out)
      expect(job, `no generator job for ${out}`).toBeDefined()
      const committed = fs.readFileSync(path.join(root, out), 'utf8')
      expect(committed, `${out} is stale: run \`pnpm docs:schema\``).toBe(job!.render())
    })
  }
})
