// Generates skills/zee-object/references/object-schema.md from the zod schema.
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

export function renderObjectSchemaDoc(jsonSchema) {
  refNames = new Map()
  const lines = [
    '# Object file schema',
    '',
    'Generated from the zod schema by `pnpm docs:schema`. Do not edit by hand.',
    '',
  ]
  const ctx = { defs: jsonSchema.$defs ?? {}, pending: [] }
  // Breadth-first so the output order is stable: the root table, then each nested table in the
  // order its parent lists the field.
  const queue = [['ObjectFile (`*.object.json`)', jsonSchema]]
  const seen = new Set()
  while (queue.length) {
    const [title, schema] = queue.shift()
    if (seen.has(schema)) continue
    seen.add(schema)
    // Collect first: it registers `$ref` names that the type column below refers to.
    ctx.pending = []
    for (const [name, prop] of Object.entries(schema.properties ?? {})) {
      const base = title.startsWith('ObjectFile') ? name : `${title.replace(/ \(.*$/, '')}.${name}`
      collect(base, prop, ctx)
    }
    queue.push(...ctx.pending)
    table(title, schema, lines, ctx)
  }
  return lines.join('\n').replace(/\n+$/, '') + '\n'
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href
if (isMain) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
  const { objectFileSchema } = await import('../packages/engine/dist/index.js')
  // zod is a dependency of the engine, not of the repo root: resolve it from there.
  const requireFromEngine = createRequire(path.join(root, 'packages/engine/package.json'))
  const { z } = await import(pathToFileURL(requireFromEngine.resolve('zod')).href)
  const out = path.join(root, 'skills/zee-object/references/object-schema.md')
  fs.mkdirSync(path.dirname(out), { recursive: true })
  fs.writeFileSync(out, renderObjectSchemaDoc(z.toJSONSchema(objectFileSchema)))
  console.log(`wrote ${path.relative(root, out)}`)
}
