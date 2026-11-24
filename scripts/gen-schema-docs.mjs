// Generates skills/zee-object/references/object-schema.md from the zod schema.
// Usage: pnpm docs:schema (builds the engine first).
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

function typeOf(s) {
  if (s === undefined) return 'any'
  if (s.const !== undefined) return JSON.stringify(s.const)
  if (s.enum) return s.enum.map((v) => JSON.stringify(v)).join(' | ')
  if ((s.anyOf ?? s.oneOf)?.every((v) => v.type === 'object')) return 'object (see the mesh tables)'
  if (s.anyOf || s.oneOf) return (s.anyOf ?? s.oneOf).map(typeOf).join(' | ')
  if (s.type === 'array') {
    if (Array.isArray(s.prefixItems)) return `[${s.prefixItems.map(typeOf).join(', ')}]`
    return `${typeOf(s.items)}[]`
  }
  if (s.type === 'object') return 'object'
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

function table(title, schema, lines, pending) {
  lines.push(`## ${title}`, '')
  if (schema.description) lines.push(schema.description, '')
  lines.push('| Field | Type | Required | Default | Description |', '| --- | --- | --- | --- | --- |')
  const required = new Set(schema.required ?? [])
  for (const [name, prop] of Object.entries(schema.properties ?? {})) {
    const isReq = required.has(name) && prop.default === undefined
    lines.push(
      `| \`${name}\` | ${cell(typeOf(prop))} | ${isReq ? 'yes' : 'no'} | ${defaultOf(prop)} | ${cell((prop.description ?? '') + constraints(prop))} |`,
    )
    if (prop.type === 'object' && prop.properties) pending.push([name, prop])
  }
  lines.push('')
}

export function renderObjectSchemaDoc(jsonSchema) {
  const lines = [
    '# Object file schema',
    '',
    'Generated from the zod schema by `pnpm docs:schema`. Do not edit by hand.',
    '',
  ]
  const pending = []
  table('ObjectFile (`*.object.json`)', jsonSchema, lines, pending)
  const mesh = jsonSchema.properties?.mesh
  const variants = mesh?.oneOf ?? mesh?.anyOf ?? []
  for (const v of variants) {
    const kind = v.properties?.kind?.const
    table(`mesh (kind \`${kind}\`)`, v, lines, pending)
  }
  for (const [title, schema] of pending) table(title, schema, lines, [])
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
