import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const ledger = fs.readFileSync(path.join(root, 'FORK.md'), 'utf8')

function section(title: string): string {
  const m = ledger.match(new RegExp(`## ${title}[^\\n]*\\n([\\s\\S]*?)(?=\\n## |$)`))
  return m?.[1] ?? ''
}

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) walk(p, out)
    else if (/\.(tsx?|mts|mjs|css)$/.test(e.name)) out.push(p)
  }
  return out
}

const markers = new Map<string, Set<string>>() // id -> files
for (const f of walk(path.join(root, 'src/toolcraft'))) {
  for (const m of fs.readFileSync(f, 'utf8').matchAll(/zee-fork: (E\d+)/g)) {
    if (!markers.has(m[1]!)) markers.set(m[1]!, new Set())
    markers.get(m[1]!)!.add(path.relative(path.join(root, 'src/toolcraft'), f))
  }
}

const edits = section('Edits')
  .split('\n')
  .filter((l) => /^\| E\d+ /.test(l))
  .map((l) => {
    const cells = l.split('|').map((c) => c.trim())
    return { id: cells[1]!, files: [...cells[2]!.matchAll(/`([^`]+)`/g)].map((m) => m[1]!) }
  })

describe('fork ledger', () => {
  it('every zee-fork marker has a FORK.md row', () => {
    const ids = new Set(edits.map((e) => e.id))
    for (const id of markers.keys()) expect(ids.has(id), `${id} has no row`).toBe(true)
  })

  it('every edit row has a marker in its files', () => {
    for (const e of edits) {
      const files = markers.get(e.id)
      expect(files, `${e.id} has no marker`).toBeDefined()
      for (const f of e.files) {
        const rel = f.replace(/^runtime\//, 'runtime/').replace(/^(?!runtime\/|ui\/)/, '')
        expect([...files!].some((x) => x === rel || x.endsWith(rel)), `${e.id}: no marker in ${f}`).toBe(true)
      }
    }
  })

  it('deleted paths are gone', () => {
    const rows = section('Deleted').split('\n').filter((l) => /^\| `/.test(l))
    expect(rows.length).toBeGreaterThan(20)
    for (const l of rows) {
      const p = l.split('|')[1]!.trim().replace(/`/g, '')
      if (p.startsWith('starter:')) continue
      expect(fs.existsSync(path.join(root, p)), `${p} still exists`).toBe(false)
    }
  })
})
