import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const here = path.dirname(fileURLToPath(import.meta.url))
const skillsRoot = path.resolve(here, '../../../skills')
const targets = {
  template: path.resolve(here, '../template/skills'),
  'examples/zee/skills': path.resolve(here, '../../../examples/zee/skills'),
}

function list(dir: string, base = dir): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name)
    return e.isDirectory() ? list(full, base) : [path.relative(base, full)]
  }).sort()
}

const skills = fs.readdirSync(skillsRoot).filter((n) => n.startsWith('zee-') && fs.statSync(path.join(skillsRoot, n)).isDirectory())

describe('skill copies', () => {
  it('finds the skills', () => {
    expect(skills).toEqual(expect.arrayContaining(['zee-object', 'zee-mesh', 'zee-render', 'zee-rig', 'zee-animate', 'zee-character']))
  })
  for (const [label, target] of Object.entries(targets)) {
    it(`${label} has exactly the skills folders`, () => {
      const copied = fs.readdirSync(target).filter((n) => n.startsWith('zee-')).sort()
      expect(copied, 'run `pnpm --filter zee-tool build` (template) or copy skills/ (examples)').toEqual([...skills].sort())
    })
    for (const skill of skills) {
      it(`${label}/${skill} equals skills/${skill}`, () => {
        const source = path.join(skillsRoot, skill)
        const copy = path.join(target, skill)
        const files = list(source)
        expect(files).toContain('SKILL.md')
        expect(list(copy), 'run `pnpm --filter zee-tool build` (template) or copy skills/ (examples)').toEqual(files)
        for (const f of files) {
          expect(fs.readFileSync(path.join(copy, f), 'utf8'), f).toBe(fs.readFileSync(path.join(source, f), 'utf8'))
        }
      })
    }
  }
})
