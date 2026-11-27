import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseSceneFile } from '@zee-tool/engine'
import { describe, expect, it } from 'vitest'
import { runValidate } from '../src/commands/validate.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const repo = path.resolve(here, '../../..')
const template = path.join(repo, 'packages/cli/template')
const examples = path.join(repo, 'examples/zee')
const fixture = path.join(repo, 'packages/app/e2e/fixtures/workspace')

function list(dir: string, base = dir): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name)
    return e.isDirectory() ? list(full, base) : [path.relative(base, full)]
  }).sort()
}

describe('examples/zee', () => {
  it('examples/zee validates clean', async () => {
    const r = await runValidate({ cwd: repo, workspace: 'examples/zee' })
    expect(r.problems).toEqual([])
    expect(r.ok).toBe(true)
  })

  it('examples/zee matches the template', () => {
    const expected = list(template)
    // renders/.thumbs is a local cache (gitignored), everything else is a byte copy of the template.
    const actual = list(examples).filter((f) => !f.split(path.sep).join('/').startsWith('renders/.thumbs/'))
    expect(actual, 'run `pnpm --filter zee-tool build`, then rsync the template into examples/zee').toEqual(expected)
    for (const f of expected) {
      expect(fs.readFileSync(path.join(examples, f)).equals(fs.readFileSync(path.join(template, f))), f).toBe(true)
    }
  })
})

describe('fixture workspace', () => {
  it('fixture workspace validates clean', async () => {
    const r = await runValidate({ cwd: repo, workspace: 'packages/app/e2e/fixtures/workspace' })
    expect(r.problems).toEqual([])
    expect(r.ok).toBe(true)
    expect(r.objects).toBe(8)
    expect(r.scenes).toBe(2)
  })

  it('has scenes whose instances all point at existing objects', () => {
    const dir = path.join(fixture, 'scenes')
    const scenes = fs.readdirSync(dir).filter((f) => f.endsWith('.scene.json'))
    expect(scenes.sort()).toEqual(['showcase.scene.json', 'walk-cycle.scene.json'])
    for (const file of scenes) {
      const parsed = parseSceneFile(JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')), file)
      expect(parsed.id).toBe(file.replace('.scene.json', ''))
      expect(parsed.instances.length).toBeGreaterThan(0)
      for (const inst of parsed.instances) {
        expect(fs.existsSync(path.resolve(dir, inst.object)), `${file}: missing object ${inst.object}`).toBe(true)
      }
    }
  })
})
