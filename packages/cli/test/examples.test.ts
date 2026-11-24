import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseObjectFile, parseSceneFile } from '@zee-tool/engine'
import { describe, expect, it } from 'vitest'

const here = path.dirname(fileURLToPath(import.meta.url))
const dir = path.resolve(here, '../../../examples/zee/objects')
const sceneDir = path.resolve(here, '../../../examples/zee/scenes')
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.object.json'))
const sceneFiles = fs.readdirSync(sceneDir).filter((f) => f.endsWith('.scene.json'))

describe('example objects', () => {
  it('finds the examples', () => {
    expect(files).toEqual(expect.arrayContaining(['csg-bracket.object.json', 'hero-stylized.object.json', 'runner-videogame.object.json', 'twisted-column.object.json', 'spinning-gem.object.json']))
  })
  for (const file of files) {
    it(`${file} passes parseObjectFile`, () => {
      const parsed = parseObjectFile(JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')))
      expect(parsed.id).toBe(file.replace('.object.json', ''))
    })
  }
})

describe('example scenes', () => {
  it('finds the examples', () => {
    expect(sceneFiles).toEqual(expect.arrayContaining(['showcase.scene.json', 'product-shot.scene.json', 'walk-cycle.scene.json']))
  })
  for (const file of sceneFiles) {
    it(`${file} passes parseSceneFile and references existing objects`, () => {
      const full = path.join(sceneDir, file)
      const parsed = parseSceneFile(JSON.parse(fs.readFileSync(full, 'utf8')), file)
      expect(parsed.id).toBe(file.replace('.scene.json', ''))
      expect(parsed.instances.length).toBeGreaterThan(0)
      for (const inst of parsed.instances) {
        expect(fs.existsSync(path.resolve(sceneDir, inst.object)), `${file}: missing object ${inst.object}`).toBe(true)
      }
    })
  }
})
