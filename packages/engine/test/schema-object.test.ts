import { describe, expect, it } from 'vitest'
import { defaultObjectFile, parseObjectFile, serializeObjectFile } from '../src/schema/object.js'
import { SchemaError } from '../src/schema/errors.js'

const minimal = () => ({
  version: 1,
  id: 'hero',
  name: 'Hero',
  mesh: { kind: 'primitive', primitive: 'box' },
})

describe('ObjectFile schema v2', () => {
  it('parses a minimal primitive object and fills defaults', () => {
    const f = parseObjectFile(minimal(), 'hero.object.json')
    expect(f.transform).toEqual({ position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] })
    expect(f.materials).toEqual([])
    expect(f.deformers).toEqual([])
    expect(f.animations).toEqual([])
    expect(f.rig).toBeNull()
  })

  it('parses a glb object', () => {
    const f = parseObjectFile({ ...minimal(), mesh: { kind: 'glb', src: './hero.glb' } }, 'hero.object.json')
    expect(f.mesh).toEqual({ kind: 'glb', src: './hero.glb' })
  })

  it('rejects version 99 with a SchemaError whose issues[0].path is "version"', () => {
    try {
      parseObjectFile({ ...minimal(), version: 99 }, 'x.object.json')
      expect.unreachable()
    } catch (e) {
      expect(e).toBeInstanceOf(SchemaError)
      expect((e as SchemaError).issues[0].path).toBe('version')
    }
  })

  it('rejects id "Hero Mesh" (spaces, uppercase)', () => {
    expect(() => parseObjectFile({ ...minimal(), id: 'Hero Mesh' }, 'x.object.json')).toThrow(SchemaError)
  })

  it('rejects rotation with 2 components', () => {
    const bad = { ...minimal(), transform: { position: [0, 0, 0], rotation: [0, 0], scale: [1, 1, 1] } }
    expect(() => parseObjectFile(bad, 'x.object.json')).toThrow(SchemaError)
  })

  it('serializeObjectFile round-trips through parseObjectFile and ends with a newline', () => {
    const f = defaultObjectFile('hero', 'Hero', { kind: 'primitive', primitive: 'sphere', segments: 16 })
    const s = serializeObjectFile(f)
    expect(s.endsWith('\n')).toBe(true)
    expect(parseObjectFile(JSON.parse(s), 'hero.object.json')).toEqual(f)
    expect(Object.keys(JSON.parse(s))).toEqual([
      'version', 'id', 'name', 'mesh', 'transform', 'materials', 'rig', 'deformers', 'animations',
    ])
  })

  it('SchemaError.path equals the filePath passed to parseObjectFile', () => {
    try {
      parseObjectFile({}, 'some/dir/bad.object.json')
      expect.unreachable()
    } catch (e) {
      expect((e as SchemaError).path).toBe('some/dir/bad.object.json')
      expect((e as SchemaError).name).toBe('SchemaError')
      expect((e as SchemaError).message.startsWith('some/dir/bad.object.json: ')).toBe(true)
    }
  })

  it('migrates a v1 file to v2 losslessly', () => {
    const v1 = { ...minimal(), transform: { position: [1, 2, 3], rotation: [0, 90, 0], scale: [2, 2, 2] } }
    const f = parseObjectFile(v1, 'hero.object.json')
    expect(f.version).toBe(2)
    expect(f.transform).toEqual({ position: [1, 2, 3], rotation: [0, 90, 0], scale: [2, 2, 2] })
    expect(f.materials).toEqual([])
    expect(f.mesh).toEqual({ kind: 'primitive', primitive: 'box' })
  })

  it('rejects an unknown top-level key "colour"', () => {
    expect(() => parseObjectFile({ ...minimal(), version: 2, colour: 'red' }, 'x.object.json')).toThrow(SchemaError)
  })

  it('parses a toon material spec', () => {
    const f = parseObjectFile(
      { ...minimal(), version: 2, materials: [{ id: 'main', preset: 'toon', params: { bands: 4 } }] },
      'x.object.json',
    )
    expect(f.materials).toEqual([{ id: 'main', preset: 'toon', params: { bands: 4 } }])
  })

  it('rejects a module material whose path does not end in .tsl.js', () => {
    expect(() =>
      parseObjectFile(
        { ...minimal(), version: 2, materials: [{ id: 'main', module: './x.js', params: {} }] },
        'x.object.json',
      ),
    ).toThrow(SchemaError)
  })

  it('parses a procedural mesh', () => {
    const mesh = {
      kind: 'procedural',
      root: {
        op: 'subtract',
        a: { op: 'primitive', primitive: 'box' },
        b: { op: 'primitive', primitive: 'sphere', size: [1.2, 1.2, 1.2] },
      },
    }
    const f = parseObjectFile({ ...minimal(), version: 2, mesh }, 'x.object.json')
    expect(f.mesh).toEqual(mesh)
  })

  it('rejects a procedural tree deeper than 16', () => {
    let root: unknown = { op: 'primitive', primitive: 'box' }
    for (let i = 0; i < 17; i++) root = { op: 'transform', of: root }
    try {
      parseObjectFile({ ...minimal(), version: 2, mesh: { kind: 'procedural', root } }, 'x.object.json')
      expect.unreachable()
    } catch (e) {
      expect(e).toBeInstanceOf(SchemaError)
      expect((e as SchemaError).issues[0].path).toBe('mesh.root')
      expect((e as SchemaError).issues[0].message).toContain('levels deep')
    }
  })

  it('serializeObjectFile writes version 2', () => {
    const f = defaultObjectFile('hero', 'Hero', { kind: 'primitive', primitive: 'box' })
    expect(JSON.parse(serializeObjectFile(f)).version).toBe(2)
  })
})
