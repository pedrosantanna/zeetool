// Generates the reference files under skills/*/references/ from engine data (see buildDocJobs).
// Usage: pnpm docs:schema (builds the engine first).
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

// Names for `$ref` targets, filled the first time a reference is met: ref -> section base name.
let refNames = new Map()

function typeOf(s) {
  if (s === undefined) return 'any'
  if (s.$ref) return `object, same shape as \`${refNames.get(s.$ref) ?? 'definition'}\` (see its tables)`
  if (s.const !== undefined) return JSON.stringify(s.const)
  if (s.enum) return s.enum.map((v) => JSON.stringify(v)).join(' | ')
  const variants = s.anyOf ?? s.oneOf
  if (variants?.every((v) => v.type === 'object' || v.$ref)) return 'one of the variant tables below'
  if (variants) return variants.map(typeOf).join(' | ')
  if (s.type === 'array') {
    if (Array.isArray(s.prefixItems)) return `[${s.prefixItems.map(typeOf).join(', ')}]`
    return typeOf(s.items).startsWith('one of') ? 'array of the variant tables below' : `${typeOf(s.items)}[]`
  }
  if (s.type === 'object') return 'object'
  if (Array.isArray(s.type)) return s.type.join(' | ')
  return s.type ?? 'any'
}

function cell(text) {
  return String(text ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ')
}

function defaultOf(s) {
  return s.default === undefined ? '' : '`' + JSON.stringify(s.default) + '`'
}

function constraints(s) {
  const out = []
  if (s.pattern) out.push(`pattern \`${s.pattern}\``)
  if (s.minimum !== undefined) out.push(`min ${s.minimum}`)
  if (s.minLength !== undefined) out.push(`min length ${s.minLength}`)
  return out.length ? ` (${out.join(', ')})` : ''
}

// Label that tells the variants of an anyOf/oneOf apart: a const or enum property, else a key
// that only this variant has.
function variantLabel(v, all) {
  const props = Object.entries(v.properties ?? {})
  for (const [k, p] of props) {
    if (p.const !== undefined) return `${k} \`${p.const}\``
  }
  for (const [k, p] of props) {
    if (p.enum) return `${k} ${p.enum.map((e) => `\`${e}\``).join(' | ')}`
  }
  const unique = props.map(([k]) => k).filter((k) => all.filter((o) => o.properties?.[k]).length === 1)
  return unique.length ? `has \`${unique.join('`, `')}\`` : 'variant'
}

// Queue the tables a schema node needs: objects, union variants and `$ref` targets.
function collect(path, node, ctx) {
  if (!node) return
  if (node.$ref) {
    if (refNames.has(node.$ref)) return
    refNames.set(node.$ref, path)
    collect(path, ctx.defs[node.$ref.replace('#/$defs/', '')], ctx)
    return
  }
  if (node.type === 'array') return collect(`${path}[]`, node.items, ctx)
  const variants = node.anyOf ?? node.oneOf
  if (variants?.every((v) => v.type === 'object')) {
    for (const v of variants) ctx.pending.push([`${path} (${variantLabel(v, variants)})`, v])
    return
  }
  if (node.type === 'object' && node.properties) ctx.pending.push([path, node])
}

function table(title, schema, lines, ctx) {
  lines.push(`## ${title}`, '')
  if (schema.description) lines.push(schema.description, '')
  lines.push('| Field | Type | Required | Default | Description |', '| --- | --- | --- | --- | --- |')
  const required = new Set(schema.required ?? [])
  const rows = []
  for (const [name, prop] of Object.entries(schema.properties ?? {})) {
    rows.push([name, prop])
  }
  for (const [name, prop] of rows) {
    const isReq = required.has(name) && prop.default === undefined
    lines.push(
      `| \`${name}\` | ${cell(typeOf(prop))} | ${isReq ? 'yes' : 'no'} | ${defaultOf(prop)} | ${cell((prop.description ?? '') + constraints(prop))} |`,
    )
  }
  lines.push('')
}

export function renderObjectSchemaDoc(jsonSchema, opts = {}) {
  const { heading = 'Object file schema', rootTitle = 'ObjectFile (`*.object.json`)' } = opts
  refNames = new Map()
  const lines = [
    `# ${heading}`,
    '',
    'Generated from the zod schema by `pnpm docs:schema`. Do not edit by hand.',
    '',
  ]
  const ctx = { defs: jsonSchema.$defs ?? {}, pending: [] }
  // Breadth-first so the output order is stable: the root table, then each nested table in the
  // order its parent lists the field.
  const queue = [[rootTitle, jsonSchema]]
  const seen = new Set()
  while (queue.length) {
    const [title, schema] = queue.shift()
    if (seen.has(schema)) continue
    seen.add(schema)
    // Collect first: it registers `$ref` names that the type column below refers to.
    ctx.pending = []
    for (const [name, prop] of Object.entries(schema.properties ?? {})) {
      const base = title === rootTitle ? name : `${title.replace(/ \(.*$/, '')}.${name}`
      collect(base, prop, ctx)
    }
    queue.push(...ctx.pending)
    table(title, schema, lines, ctx)
  }
  return lines.join('\n').replace(/\n+$/, '') + '\n'
}

const HEADER_NOTE = 'Generated from the engine by `pnpm docs:schema`. Do not edit by hand.'

export function renderMeshOpsDoc(jsonSchema, limits) {
  // A recursive schema comes out as `$ref` to a definition whose children point back with `$ref: "#"`.
  const root = jsonSchema.$ref ? jsonSchema.$defs[jsonSchema.$ref.replace('#/$defs/', '')] : jsonSchema
  const variants = root.anyOf ?? [root]
  refNames = new Map([['#', 'MeshOp']])
  const lines = [
    '# Mesh op reference',
    '',
    HEADER_NOTE,
    '',
    `A procedural mesh is \`{ "kind": "procedural", "root": <MeshOp> }\`. A \`MeshOp\` is one of the ${variants.length} node shapes below, told apart by \`op\`. Fields typed \`MeshOp\` hold a nested node. A tree may be at most ${limits.depth} levels deep and have at most ${limits.nodes} nodes (every op counts as one node).`,
    '',
  ]
  for (const v of variants) table(`MeshOp (${variantLabel(v, variants)})`, v, lines, {})
  return lines.join('\n').replace(/\n+$/, '') + '\n'
}

export function renderRenderPresetsDoc(presets, effectiveSupersample, maxDimension) {
  const lines = [
    '# Render presets',
    '',
    HEADER_NOTE,
    '',
    `Use the \`id\` with \`npx zee-tool render <id|path> --preset <id>\`. Width and height are in pixels (maximum ${maxDimension}). Effective supersample is the factor actually used: the largest of 4, 2 and 1 that does not exceed the preset's supersample and keeps the internal render within ${maxDimension} px.`,
    '',
    '| id | Label | Group | Size | Format | Transparent | Supersample | Effective supersample | Quality |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
  ]
  for (const p of presets) {
    lines.push(
      `| \`${p.id}\` | ${cell(p.label)} | ${p.group} | ${p.width}x${p.height} | ${p.format} | ${p.transparent ? 'yes' : 'no'} | ${p.supersample} | ${effectiveSupersample(p)} | ${p.quality ?? ''} |`,
    )
  }
  return lines.join('\n') + '\n'
}

export function renderPresetsDoc(presetParams, presetLabels, builtinTextures) {
  const lines = [
    '# Shader presets',
    '',
    HEADER_NOTE,
    '',
    'Use a preset in an object file as `{ "id": "<kebab-id>", "preset": "<preset>", "params": { ... } }`. Missing params use the defaults below. Numbers outside their range are clamped (integers are rounded), and unknown keys are ignored, each with a warning.',
    '',
    'Texture params take a path relative to the object file (`./wood.png`) or a built-in ref:',
    '',
    ...builtinTextures.map((t) => `- \`${t.ref}\` (${t.label})`),
    '',
  ]
  for (const [preset, defs] of Object.entries(presetParams)) {
    lines.push(`## ${presetLabels[preset]} (\`${preset}\`)`, '')
    lines.push('| Param | Label | Type | Default | Range | Step |', '| --- | --- | --- | --- | --- | --- |')
    for (const d of defs) {
      const range = d.min !== undefined || d.max !== undefined ? `${d.min ?? ''} to ${d.max ?? ''}${d.integer ? ' (integer)' : ''}` : ''
      lines.push(
        `| \`${d.key}\` | ${cell(d.label)} | ${d.type} | \`${JSON.stringify(d.default)}\` | ${range} | ${d.step ?? ''} |`,
      )
    }
    lines.push('')
  }
  return lines.join('\n').replace(/\n+$/, '') + '\n'
}

export function renderLightingAndVideoDoc(lighting, video) {
  const lines = [
    '# Lighting and video presets',
    '',
    HEADER_NOTE,
    '',
    '## Lighting presets',
    '',
    'Use the id in `lighting.preset`. Intensities are for physically based lights and are multiplied by `lighting.intensity`.',
    '',
    '| id | Label | Lights |',
    '| --- | --- | --- |',
  ]
  for (const [id, p] of Object.entries(lighting)) {
    const lights = p.lights.length
      ? p.lights.map((l) => `${l.type} ${l.intensity}${l.position ? ` at [${l.position.join(', ')}]` : ''}${l.angle ? ` angle ${l.angle}` : ''}${l.castShadow ? ' shadow' : ''}`).join('; ')
      : 'no lights'
    lines.push(`| \`${id}\` | ${cell(p.label)} | ${cell(lights)} |`)
  }
  lines.push(
    '',
    '## Video presets',
    '',
    'Use the id with `npx zee-tool render <scene-id|path> --preset <id>`. Output goes to `zee/renders/<sceneId>-<presetId>.<container>`. Bitrate is in megabits per second.',
    '',
    '| id | Label | Group | Size | FPS | Container | Codec | Bitrate | Max colors |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
  )
  for (const p of video) {
    lines.push(
      `| \`${p.id}\` | ${cell(p.label)} | ${p.group} | ${p.width}x${p.height} | ${p.fps} | ${p.container} | ${p.codec ?? ''} | ${p.bitrateMbps ?? ''} | ${p.maxColors ?? ''} |`,
    )
  }
  return lines.join('\n') + '\n'
}

export function renderSceneSchemaDoc(jsonSchema, trackPattern, eases) {
  const base = renderObjectSchemaDoc(jsonSchema, { heading: 'Scene file schema', rootTitle: 'SceneFile (`*.scene.json`)' })
  return (
    base +
    [
      '',
      '## Track targets and eases',
      '',
      `A track \`target\` must match \`${trackPattern.source}\`. Targets ending in \`.position\`, \`.rotation\`, \`.scale\` or \`.target\` take \`[x, y, z]\` values; all others take a number.`,
      '',
      `Eases: ${eases.map((e) => `\`${e}\``).join(', ')}.`,
      '',
    ].join('\n')
  )
}

/**
 * Every generated reference file as `{ out, render }`, `out` relative to the repo root.
 * To add one (for example `skills/zee-shader/references/presets.md`), push another job here.
 */
export function buildDocJobs(api) {
  const { z } = api
  return [
    {
      out: 'skills/zee-object/references/object-schema.md',
      render: () => renderObjectSchemaDoc(z.toJSONSchema(api.objectFileSchema)),
    },
    {
      out: 'skills/zee-mesh/references/mesh-ops.md',
      render: () =>
        renderMeshOpsDoc(z.toJSONSchema(api.meshOpSchema), { depth: api.MAX_MESH_OP_DEPTH, nodes: api.MAX_MESH_OP_NODES }),
    },
    {
      out: 'skills/zee-render/references/render-presets.md',
      render: () => renderRenderPresetsDoc(api.RENDER_PRESETS, api.effectiveSupersample, api.MAX_RENDER_DIMENSION),
    },
    {
      out: 'skills/zee-shader/references/presets.md',
      render: () => renderPresetsDoc(api.PRESET_PARAMS, api.PRESET_LABELS, api.BUILTIN_TEXTURES),
    },
    {
      out: 'skills/zee-scene/references/scene-schema.md',
      render: () =>
        renderSceneSchemaDoc(z.toJSONSchema(api.sceneFileSchema), api.TRACK_TARGET_PATTERN, api.EASES),
    },
    {
      out: 'skills/zee-scene/references/lighting-and-video.md',
      render: () => renderLightingAndVideoDoc(api.LIGHTING_PRESETS, api.VIDEO_PRESETS),
    },
  ]
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href
if (isMain) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
  const engine = await import('../packages/engine/dist/index.js')
  // zod is a dependency of the engine, not of the repo root: resolve it from there.
  const requireFromEngine = createRequire(path.join(root, 'packages/engine/package.json'))
  const { z } = await import(pathToFileURL(requireFromEngine.resolve('zod')).href)
  for (const job of buildDocJobs({ ...engine, z })) {
    const out = path.join(root, job.out)
    fs.mkdirSync(path.dirname(out), { recursive: true })
    fs.writeFileSync(out, job.render())
    console.log(`wrote ${job.out}`)
  }
}
