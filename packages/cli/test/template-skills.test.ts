import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const here = path.dirname(fileURLToPath(import.meta.url))
const source = path.resolve(here, '../../../skills/zee-object')
const copy = path.resolve(here, '../template/skills/zee-object')

function list(dir: string, base = dir): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name)
    return e.isDirectory() ? list(full, base) : [path.relative(base, full)]
  }).sort()
}

describe('template skills', () => {
  it('template/skills/zee-object equals skills/zee-object', () => {
    const files = list(source)
    expect(files).toContain('SKILL.md')
    expect(list(copy), 'run `pnpm --filter zee-tool build` to refresh the copy').toEqual(files)
    for (const f of files) {
      expect(fs.readFileSync(path.join(copy, f), 'utf8'), f).toBe(fs.readFileSync(path.join(source, f), 'utf8'))
    }
  })
})
