import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import ts from 'typescript'

const src = path.resolve(import.meta.dirname, '../src')
const appSrc = path.resolve(import.meta.dirname, '../../app/src')

function resolve(from: string, spec: string): string | null {
  let base: string
  if (spec.startsWith('.')) base = path.resolve(path.dirname(from), spec)
  else if (spec.startsWith('@zee-app/')) base = path.join(appSrc, spec.slice(9))
  else if (spec.startsWith('@/')) base = path.join(src, spec.slice(2))
  else return null // external package: a leaf
  for (const c of [base, base + '.ts', base + '.tsx', path.join(base, 'index.ts'), path.join(base, 'index.tsx')]) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) return c
  }
  return null
}

describe('render entry', () => {
  it('RenderView import graph has no toolcraft path', () => {
    const entry = resolve(path.join(src, 'main.tsx'), '@zee-app/RenderView')!
    expect(entry).toBeTruthy()
    const seen = new Set<string>()
    const stack = [entry]
    while (stack.length) {
      const f = stack.pop()!
      if (seen.has(f)) continue
      seen.add(f)
      const info = ts.preProcessFile(fs.readFileSync(f, 'utf8'), true, true)
      for (const i of info.importedFiles) {
        const r = resolve(f, i.fileName)
        if (r && /\.(tsx?)$/.test(r)) stack.push(r)
      }
    }
    const bad = [...seen].filter((f) => f.startsWith(path.join(src, 'toolcraft')))
    expect(bad).toEqual([])
    // main.tsx loads the shell only through a dynamic import in its non-render branch.
    expect(fs.readFileSync(path.join(src, 'main.tsx'), 'utf8')).toMatch(/has\('render'\)/)
  })
})
