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

export function renderHumanoidBonesDoc(bones, parents, requiredBones) {
  const required = new Set(requiredBones)
  const lines = [
    '# Humanoid bones',
    '',
    HEADER_NOTE,
    '',
    `Zee Tool uses the ${bones.length} VRM 1.0 humanoid bone names below. Parents are listed root-first (\`hips\` is the root). A rig is usable when every required bone is mapped; the others are optional.`,
    '',
    '| Bone | Parent | Required |',
    '| --- | --- | --- |',
  ]
  for (const b of bones) {
    lines.push(`| \`${b}\` | ${parents[b] ? '`' + parents[b] + '`' : 'none (root)'} | ${required.has(b) ? 'yes' : 'no'} |`)
  }
  lines.push(
    '',
    '## Bone detection (`humanoid: "auto"`)',
    '',
    '- Names are parsed into a side and a core name. Namespaces (`mixamorig:`), `DEF-` and VRoid `J_Bip_C_` / `J_Bip_L_` / `J_Bip_R_` prefixes are stripped. The side comes from a prefix or suffix: `LeftArm`, `upper_arm.L`, `UpperArmL`, `leg_left`.',
    '- Case, dots, dashes and underscores are ignored. Common aliases map to VRM names: `Pelvis` to `hips`, `Arm` to `UpperArm`, `Forearm` to `LowerArm`, `Thigh` to `UpperLeg`, `Shin` or `Calf` to `LowerLeg`, `Clavicle` to `Shoulder`, `Wrist` to `Hand`, `Ankle` to `Foot`, `Ball` or `Toe` to `Toes`.',
    '- Spine ordinals map root-first: `Spine` or `Spine0` is `spine`, `Spine1` is `chest`, `Spine2` is `upperChest`; higher ordinals are ignored. A rig with `Spine1` but no `Spine` leaves `spine` unmapped.',
    '- When several source bones match one target: the exact name beats an alias, then the shorter name wins, then the earlier bone in the file.',
    '- Sided bones need a side; central bones (hips, spine, chest, upperChest, neck, head) must have none.',
    '',
    '## Problem texts',
    '',
    '- `No humanoid bone map: <n> bones, none matched`: no bone name was recognized. Write the map by hand in `rig.humanoid`.',
    '- `Missing required humanoid bones: <list>`: the listed required bones were not found. Map them by hand.',
    '- `Humanoid map: bone "<name>" for <bone> not found`: a hand-written map names a bone that is not in the GLB.',
  )
  return lines.join('\n') + '\n'
}

const LOOP_DESCRIPTIONS = {
  idle: 'Standing breath and weight shift; arms relaxed.',
  walk: 'Walk cycle with opposite arm and leg swing and a small hip bob.',
  run: 'Run cycle with a faster, wider swing, bent elbows and a forward torso lean.',
  jump: 'One jump: crouch, take-off, air time with arms up, landing.',
  wave: 'Right arm raised and waving three times while standing.',
  dance: 'Rhythmic hip sway with bounce and alternating arm pumps.',
}

const DEFORMER_DESCRIPTIONS = {
  bend: 'Bends the part of the mesh from `center` to `center + extent` along `axis` through `angle` degrees; the mesh beyond that continues straight along the bend tangent.',
  twist: 'Rotates each slice around `axis` by `angle` times its position along the axis divided by `extent` (clamped 0 to 1), so the twist grows from 0 at the origin to the full angle at `extent`.',
  taper: 'Scales the two other axes by `1 + amount * t`, where `t` runs from 0 to 1 over `extent` along `axis`. A negative amount narrows the mesh toward the far end.',
  lattice: 'Free-form deformation: a grid of `resolution` points over the mesh bounding box, each moved by its `[x, y, z]` offset in `offsets` (x varies fastest, then y, then z); the mesh follows by trilinear interpolation.',
}

export function renderLoopsAndDeformersDoc(loopIds, durations, objectJsonSchema) {
  const lines = [
    '# Loops and deformers',
    '',
    HEADER_NOTE,
    '',
    '## Procedural loops',
    '',
    'Use a loop id in `animations[].source` as `{ "kind": "loop", "loop": "<id>" }`. Loops are authored against the humanoid bone names, so they work on generated characters and on GLB rigs with a bone map. Each loop returns exactly to its first pose at the end of its duration, so it repeats without a jump. `speed` divides the duration.',
    '',
    '| Loop | Duration (s) | What it does |',
    '| --- | --- | --- |',
  ]
  for (const id of loopIds) lines.push(`| \`${id}\` | ${durations[id]} | ${cell(LOOP_DESCRIPTIONS[id] ?? '')} |`)
  lines.push(
    '',
    '`style: "stylized"` characters exaggerate every motion by 30 percent.',
    '',
    '## Deformers',
    '',
    'Deformers are the `deformers` array of an object file. They reshape the mesh in array order, before any animation. Angles are in degrees. `axis` is `x`, `y` or `z` of the mesh before the object transform.',
    '',
  )
  const items = objectJsonSchema.properties?.deformers?.items ?? {}
  const variants = items.anyOf ?? items.oneOf ?? [items]
  for (const v of variants) {
    const kind = v.properties?.kind?.const
    if (kind && DEFORMER_DESCRIPTIONS[kind]) lines.push(`\`${kind}\`: ${DEFORMER_DESCRIPTIONS[kind]}`, '')
    table(`Deformer (${variantLabel(v, variants)})`, v, lines, {})
  }
  return lines.join('\n').replace(/\n+$/, '') + '\n'
}

const PARAM_NOTES = {
  height: 'Total height from 1.45 m (0) to 1.95 m (1); widths and limb thickness scale with it.',
  build: 'Slim to heavy: limb thickness (0.7x to 1.4x), neck thickness and hip width.',
  genderPresentation: 'Continuous body-shape axis, never a switch: negative values widen the shoulders and thin the hips; positive values narrow the shoulders and widen the hips and thighs.',
  headScale: 'Head height, up or down by 25 percent around the style default.',
  legLength: 'Where the hip joint sits: 45 percent (0) to 55 percent (1) of the height.',
  shoulderWidth: 'Distance between the shoulder joints; arms follow.',
}

export function renderCharacterParamsDoc(objectJsonSchema, styles, proportions) {
  const meshes = objectJsonSchema.properties?.mesh?.anyOf ?? objectJsonSchema.properties?.mesh?.oneOf ?? []
  const char = meshes.find((m) => m.properties?.kind?.const === 'character')
  const paramsSchema = char?.properties?.params ?? {}
  const defaults = Object.fromEntries(Object.entries(paramsSchema.properties ?? {}).map(([k, p]) => [k, p.default]))
  const r = (n) => Math.round(n * 1000) / 1000
  const metrics = {
    height: 'height',
    headHeight: 'head height',
    hipJointY: 'hip joint height',
    shoulderWidth: 'shoulder width',
    hipsWidth: 'hip width',
    limbScale: 'limb scale',
  }
  const lines = [
    '# Character parameters',
    '',
    HEADER_NOTE,
    '',
    'A character object has `mesh: { "kind": "character", "style", "params", "skin", "outfit" }` and `rig: { "kind": "procedural" }`. `skin` and `outfit` are `#rrggbb` colors. Omitted `params` use the defaults below. Values outside the range are rejected.',
    '',
    '## Params',
    '',
    '| Param | Range | Default | What it changes | Effect from min to max (meters, style stylized) |',
    '| --- | --- | --- | --- | --- |',
  ]
  for (const [key, p] of Object.entries(paramsSchema.properties ?? {})) {
    const lo = proportions('stylized', { ...defaults, [key]: p.minimum })
    const hi = proportions('stylized', { ...defaults, [key]: p.maximum })
    const effects = Object.entries(metrics)
      .filter(([m]) => r(lo[m]) !== r(hi[m]))
      .map(([m, label]) => `${label} ${r(lo[m])} to ${r(hi[m])}`)
      .join('; ')
    lines.push(
      `| \`${key}\` | ${p.minimum} to ${p.maximum} | \`${JSON.stringify(p.default)}\` | ${cell(PARAM_NOTES[key] ?? p.description ?? '')} | ${cell(effects)} |`,
    )
  }
  lines.push(
    '',
    '## Styles',
    '',
    'Heads tall is the body height divided by the head height at the default params. It is the main difference between styles.',
    '',
    '| Style | Heads tall | Height at defaults (m) | Look |',
    '| --- | --- | --- | --- |',
  )
  const looks = {
    stylized: 'Big head, thick limbs, large hands and feet, smooth 16-segment shapes, exaggerated animation.',
    realistic: 'Natural proportions and smooth 24-segment shapes.',
    videogame: 'Low-poly 6-segment shapes with flat shading.',
  }
  for (const s of styles) {
    const p = proportions(s, defaults)
    lines.push(`| \`${s}\` | ${r(p.height / p.headHeight)} | ${r(p.height)} | ${looks[s] ?? ''} |`)
  }
  lines.push(
    '',
    'The character faces +Z, stands on y = 0, and is built in a T-pose. The skin and outfit colors become two materials; `materials` on the object overrides them.',
  )
  return lines.join('\n') + '\n'
}

export function renderExportFormatsDoc(formats, animationWarning, usdzWarning) {
  const yn = (b) => (b ? 'yes' : 'no')
  const lines = [
    '# Export formats',
    '',
    HEADER_NOTE,
    '',
    'Use the `id` with `npx zee-tool export <id|path> --format <id> [--optimize none|web|max] [--out <file>]`. The default output is `zee/exports/<id>.<ext>`.',
    '',
    '| id | Label | Extension | MIME type | Animation and skinning | PBR materials |',
    '| --- | --- | --- | --- | --- | --- |',
  ]
  for (const f of formats) {
    lines.push(`| \`${f.id}\` | ${cell(f.label)} | \`.${f.extension}\` | \`${f.mime}\` | ${yn(f.animation)} | ${yn(f.materials)} |`)
  }
  lines.push(
    '',
    '## Warnings',
    '',
    'Warnings are printed after the export; the file is still written.',
    '',
    `- \`${animationWarning('<format>')}\`: the object has animation clips or a skin and the format cannot carry them (obj, stl, ply). The file holds the rest pose.`,
    `- \`${usdzWarning}\`: usdz never carries skinning or animation.`,
    '- `Texture resize skipped: no image decoder in this environment`: `--optimize max` could not shrink textures; the geometry is still optimized.',
    '',
    '## Optimize levels (glb and gltf)',
    '',
    '- `none`: no changes to geometry or textures.',
    '- `web`: prune, dedup, weld and quantize.',
    '- `max`: `web` plus meshopt compression and textures up to 2048 px.',
  )
  return lines.join('\n') + '\n'
}

/**
 * skills/zee-shader/references/styles.md: the style catalog as the material layer sees it: one summary table (what each
 * style is made of) and, per style, the `material.*` parameters that `look.params` can tune. Generated from STYLE_CATALOG.
 */
export function renderStyleCatalogDoc(ids, catalog) {
  const lines = [
    '# Style catalog',
    '',
    'Generated from the style catalog by `pnpm docs:schema`. Do not edit by hand.',
    '',
    'A style is `look.style`: a material, a light rig, a ground shadow, a background and post passes. The material layer only',
    'reaches meshes whose object has `materials: []` (see `../SKILL.md`). Fit data per style (geometry, palette, camera):',
    '`../../zee-style/references/styles.md`.',
    '',
    '| Style | Name | Lights | Post passes | Shadow | Outline | Material params | Description |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
  ]
  const groupOf = (def, g) => def.params.filter((p) => p.group === g)
  const posts = (def) => [...new Set(def.params.filter((p) => p.group.startsWith('post:')).map((p) => p.group.slice(5)))]
  for (const id of ids) {
    const d = catalog[id]
    const post = posts(d)
    lines.push(
      `| \`${id}\` | ${cell(d.label)} | ${(d.lights ?? []).length} | ${post.length ? post.map((x) => '`' + x + '`').join(', ') : 'none'} | ${d.defaults.shadow} | ${d.defaults.outline.enabled ? 'on' : 'off'} | ${groupOf(d, 'material').length} | ${cell(d.description)} |`,
    )
  }
  lines.push('')
  for (const id of ids) {
    const d = catalog[id]
    const mat = groupOf(d, 'material')
    lines.push(`## ${id}`, '')
    if (mat.length === 0) {
      lines.push('No material parameters: the style does not change the authored materials, or has nothing to tune there.', '')
      continue
    }
    lines.push('`look.params` key, then type, default and range.', '', '| Key | Name | Type | Default | Range | Description |', '| --- | --- | --- | --- | --- | --- |')
    for (const p of mat) {
      const range = p.type === 'number' ? `${p.min}–${p.max}${p.unit ? ' ' + p.unit : ''}` : p.type === 'select' ? (p.options ?? []).map((o) => '`' + o.value + '`').join(' \\| ') : ''
      lines.push(`| \`material.${p.key}\` | ${cell(p.label)} | ${p.type} | \`${JSON.stringify(p.default)}\` | ${range} | ${cell(p.description ?? '')} |`)
    }
    lines.push('')
  }
  return lines.join('\n').replace(/\n+$/, '') + '\n'
}

const list = (items) => items.map((x) => `- ${x}`)

/**
 * skills/zee-style/references/styles.md: per style, the catalog line and the fit data (geometry, palette, scene,
 * recommended adapt ops, avoid list) and the table of built-in palettes. Generated from STYLE_CATALOG + STYLE_FIT.
 */
export function renderStylesDoc(ids, catalog, fits, palettes) {
  const lines = [
    '# Style fit reference',
    '',
    'Generated from the style catalog and the style fit data by `pnpm docs:schema`. Do not edit by hand.',
    '',
    'Numbers are relative to the object height unless stated. `bevelRadius` 0.02 means a bevel of 2% of the height.',
    'The recipes in `../SKILL.md` say how to use them; `zee-tool style <target> --style <id> [--adapt]` applies the look, the scene camera and the adapt ops.',
    '',
    '| Style | Segments | Normals | Roundness | Bevel | Min feature | Colours | Projection | Elevation | Margin |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
  ]
  for (const id of ids) {
    const f = fits[id]
    lines.push(
      `| \`${id}\` | ${f.geometry.segments} | ${f.geometry.normals} | ${f.geometry.roundness} | ${f.geometry.bevelRadius} | ${f.geometry.minFeature} | ${f.palette.maxColors} | ${f.scene.projection} | ${f.scene.elevation} | ${f.scene.margin} |`,
    )
  }
  lines.push('')
  for (const id of ids) {
    const f = fits[id]
    const def = catalog[id]
    lines.push(`## ${id}: ${cell(def.label)}`, '', cell(def.description), '')
    lines.push(
      '### Geometry',
      '',
      ...list([
        `Segments \`${f.geometry.segments}\`, normals \`${f.geometry.normals}\`, roundness ${f.geometry.roundness}, bevel radius ${f.geometry.bevelRadius}, smallest feature ${f.geometry.minFeature}.`,
        `Separate parts: ${f.geometry.separateParts ? 'yes' : 'no'}.`,
        ...f.geometry.notes,
      ]),
      '',
    )
    lines.push(
      '### Palette',
      '',
      ...list([`At most ${f.palette.maxColors} colours. Built-in palettes: ${f.palette.names.map((n) => '`' + n + '`').join(', ')}.`, ...f.palette.notes]),
      '',
    )
    const sc = f.scene
    lines.push(
      '### Scene',
      '',
      ...list([
        `${sc.projection === 'orthographic' ? 'Orthographic' : 'Perspective' + (sc.focalLength ? ` ${sc.focalLength} mm` : '')}, elevation ${sc.elevation} deg, azimuth ${sc.azimuth} deg, margin ${sc.margin}.`,
        `Ground: ${sc.ground}. Background: ${sc.background}.`,
        ...sc.notes,
      ]),
      '',
    )
    lines.push('### Adapt ops (`--adapt`)', '', f.adapt.length ? '```json\n' + JSON.stringify(f.adapt) + '\n```' : 'None.', '')
    lines.push('### Avoid', '', ...(f.avoid.length ? list(f.avoid) : ['Nothing specific.']), '')
    if (def.presets?.length) {
      lines.push('### Presets', '', 'Named parameter sets of this style. To apply one, write its values into `look.params`.', '')
      for (const preset of def.presets) {
        lines.push(`**\`${preset.id}\`: ${cell(preset.label)}.** ${cell(preset.description)}`, '', '```json', JSON.stringify(preset.params, null, 2), '```', '')
      }
    }
  }
  lines.push('## Built-in palettes', '', 'Names for `adapt` `snapColors` and `kit.palette(style)`.', '', '| Name | Colours |', '| --- | --- |')
  for (const [name, colors] of Object.entries(palettes)) lines.push(`| \`${name}\` | ${colors.map((c) => '`' + c + '`').join(' ')} |`)
  return lines.join('\n').replace(/\n+$/, '') + '\n'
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
    {
      out: 'skills/zee-rig/references/humanoid-bones.md',
      render: () => renderHumanoidBonesDoc(api.HUMANOID_BONES, api.HUMANOID_PARENT, api.requiredBonesMissing({})),
    },
    {
      out: 'skills/zee-animate/references/loops-and-deformers.md',
      render: () =>
        renderLoopsAndDeformersDoc(api.LOOP_IDS, api.LOOP_DURATIONS, z.toJSONSchema(api.objectFileSchema)),
    },
    {
      out: 'skills/zee-character/references/character-params.md',
      render: () =>
        renderCharacterParamsDoc(z.toJSONSchema(api.objectFileSchema), api.CHARACTER_STYLES, api.mannequinProportions),
    },
    {
      out: 'skills/zee-style/references/styles.md',
      render: () => renderStylesDoc(api.STYLE_IDS, api.STYLE_CATALOG, api.STYLE_FIT, api.NAMED_PALETTES),
    },
    {
      out: 'skills/zee-shader/references/styles.md',
      render: () => renderStyleCatalogDoc(api.STYLE_IDS, api.STYLE_CATALOG),
    },
    {
      out: 'skills/zee-export/references/formats.md',
      render: () => renderExportFormatsDoc(api.EXPORT_FORMATS, api.ANIMATION_UNSUPPORTED, api.USDZ_STATIC_WARNING),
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
  const rig = await import('../packages/engine/dist/rig/index.js')
  for (const job of buildDocJobs({ ...engine, ...rig, z })) {
    const out = path.join(root, job.out)
    fs.mkdirSync(path.dirname(out), { recursive: true })
    fs.writeFileSync(out, job.render())
    console.log(`wrote ${job.out}`)
  }
}
