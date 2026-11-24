import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseObjectFile } from '@zee-tool/engine'
import { describe, expect, it } from 'vitest'

const here = path.dirname(fileURLToPath(import.meta.url))
const dir = path.resolve(here, '../../../examples/zee/objects')
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.object.json'))

describe('example objects', () => {
  it('finds the examples', () => {
    expect(files).toContain('csg-bracket.object.json')
  })
  for (const file of files) {
    it(`${file} passes parseObjectFile`, () => {
      const parsed = parseObjectFile(JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')))
      expect(parsed.id).toBe(file.replace('.object.json', ''))
    })
  }
})
