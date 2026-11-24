import { describe, expect, it } from 'vitest'
import { CHARACTER_STYLES, HUMANOID_BONES, LOOP_IDS, defaultObjectFile, parseObjectFile, serializeObjectFile } from '../src/schema/object.js'
import { SchemaError } from '../src/schema/errors.js'

const minimal = () => ({
  version: 1,
  id: 'hero',
  name: 'Hero',
  mesh: { kind: 'primitive', primitive: 'box' },
})

describe('ObjectFile schema v3', () => {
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
      'version', 'id', 'name', 'mesh', 'transform', 'materials', 'rig', 'deformers', 'animations', 'activeAnimation',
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

  it('migrates a v1 file to v3 losslessly', () => {
    const v1 = { ...minimal(), transform: { position: [1, 2, 3], rotation: [0, 90, 0], scale: [2, 2, 2] } }
    const f = parseObjectFile(v1, 'hero.object.json')
    expect(f.version).toBe(3)
    expect(f.transform).toEqual({ position: [1, 2, 3], rotation: [0, 90, 0], scale: [2, 2, 2] })
    expect(f.materials).toEqual([])
    expect(f.mesh).toEqual({ kind: 'primitive', primitive: 'box' })
  })

  it('rejects an unknown top-level key "colour"', () => {
    expect(() => parseObjectFile({ ...minimal(), version: 3, colour: 'red' }, 'x.object.json')).toThrow(SchemaError)
  })

  it('parses a toon material spec', () => {
    const f = parseObjectFile(
      { ...minimal(), version: 3, materials: [{ id: 'main', preset: 'toon', params: { bands: 4 } }] },
      'x.object.json',
    )
    expect(f.materials).toEqual([{ id: 'main', preset: 'toon', params: { bands: 4 } }])
  })

  it('rejects a module material whose path does not end in .tsl.js', () => {
    expect(() =>
      parseObjectFile(
        { ...minimal(), version: 3, materials: [{ id: 'main', module: './x.js', params: {} }] },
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
    const f = parseObjectFile({ ...minimal(), version: 3, mesh }, 'x.object.json')
    expect(f.mesh).toEqual(mesh)
  })

  it('rejects a procedural tree deeper than 16', () => {
    let root: unknown = { op: 'primitive', primitive: 'box' }
    for (let i = 0; i < 17; i++) root = { op: 'transform', of: root }
    try {
      parseObjectFile({ ...minimal(), version: 3, mesh: { kind: 'procedural', root } }, 'x.object.json')
      expect.unreachable()
    } catch (e) {
      expect(e).toBeInstanceOf(SchemaError)
      expect((e as SchemaError).issues[0].path).toBe('mesh.root')
      expect((e as SchemaError).issues[0].message).toContain('levels deep')
    }
  })

  it('serializeObjectFile writes version 3', () => {
    const f = defaultObjectFile('hero', 'Hero', { kind: 'primitive', primitive: 'box' })
    expect(JSON.parse(serializeObjectFile(f)).version).toBe(3)
  })

  describe('v3 additions', () => {
    const character = { kind: 'character', style: 'stylized' }
    const issues = (json: unknown) => {
      try {
        parseObjectFile(json, 'x.object.json')
      } catch (e) {
        return (e as SchemaError).issues
      }
      return []
    }
    const v3 = (extra: Record<string, unknown>) => ({ ...minimal(), version: 3, ...extra })

    it('re-exports the shared rig constants', () => {
      expect(HUMANOID_BONES).toHaveLength(22)
      expect(LOOP_IDS).toContain('walk')
      expect(CHARACTER_STYLES).toEqual(['stylized', 'realistic', 'videogame'])
    })

    it('migrates a v2 file to v3 losslessly (RF1)', () => {
      const v2 = {
        version: 2, id: 'hero', name: 'Hero', mesh: { kind: 'glb', src: './h.glb' },
        transform: { position: [1, 2, 3], rotation: [0, 45, 0], scale: [2, 2, 2] },
        materials: [{ id: 'main', preset: 'toon', params: { bands: 4 } }],
        rig: null, deformers: [], animations: [],
      }
      const f = parseObjectFile(v2, 'hero.object.json')
      expect(f.version).toBe(3)
      expect({ ...f, version: 2 }).toEqual({ ...v2, activeAnimation: null })
    })

    it('fills character defaults', () => {
      const f = parseObjectFile(v3({ mesh: character, rig: { kind: 'procedural' } }), 'x.object.json')
      expect(f.mesh).toEqual({
        kind: 'character', style: 'stylized',
        params: { height: 0.5, build: 0.5, genderPresentation: 0, headScale: 0.5, legLength: 0.5, shoulderWidth: 0.5 },
        skin: '#e8b996', outfit: '#3b5bdb',
      })
      expect(f.activeAnimation).toBeNull()
    })

    it('rejects a character mesh without a procedural rig', () => {
      const i = issues(v3({ mesh: character }))
      expect(i[0]).toEqual({ path: 'rig', message: 'character meshes need rig.kind "procedural"' })
      expect(issues(v3({ mesh: character, rig: { kind: 'glb', humanoid: 'auto' } }))[0]?.path).toBe('rig')
    })

    it('rejects out-of-range character params, bad style and bad colors', () => {
      expect(issues(v3({ mesh: { ...character, params: { height: 1.5 } }, rig: { kind: 'procedural' } }))[0]?.path).toBe('mesh.params.height')
      expect(issues(v3({ mesh: { ...character, params: { genderPresentation: -2 } }, rig: { kind: 'procedural' } }))[0]?.path).toBe('mesh.params.genderPresentation')
      expect(issues(v3({ mesh: { kind: 'character', style: 'cubist' }, rig: { kind: 'procedural' } }))[0]?.path).toBe('mesh.style')
      expect(issues(v3({ mesh: { ...character, skin: 'red' }, rig: { kind: 'procedural' } }))[0]?.path).toBe('mesh.skin')
    })

    it('parses glb rigs with auto and explicit maps, rejects unknown bones', () => {
      expect(parseObjectFile(v3({ rig: { kind: 'glb', humanoid: 'auto' } }), 'x').rig).toEqual({ kind: 'glb', humanoid: 'auto' })
      const map = { hips: 'Hips', head: 'Head' }
      expect(parseObjectFile(v3({ rig: { kind: 'glb', humanoid: map } }), 'x').rig).toEqual({ kind: 'glb', humanoid: map })
      expect(issues(v3({ rig: { kind: 'glb', humanoid: { tail: 'Tail' } } })).length).toBeGreaterThan(0)
    })

    it('parses every deformer variant', () => {
      const deformers = [
        { kind: 'bend', axis: 'y', angle: 30, center: 0, extent: 1 },
        { kind: 'twist', axis: 'z', angle: 90, extent: 2 },
        { kind: 'taper', axis: 'x', amount: -0.5, extent: 1 },
        { kind: 'lattice', resolution: [2, 2, 2], offsets: Array.from({ length: 8 }, () => [0, 0.1, 0]) },
      ]
      expect(parseObjectFile(v3({ deformers }), 'x').deformers).toEqual(deformers)
    })

    it('rejects taper amount outside -1..1 and bad axes', () => {
      expect(issues(v3({ deformers: [{ kind: 'taper', axis: 'x', amount: 2, extent: 1 }] }))[0]?.path).toBe('deformers.0.amount')
      expect(issues(v3({ deformers: [{ kind: 'bend', axis: 'w', angle: 1, center: 0, extent: 1 }] }))[0]?.path).toBe('deformers.0.axis')
    })

    it('requires lattice offsets to match the resolution product, each axis 2..6', () => {
      const bad = issues(v3({ deformers: [{ kind: 'lattice', resolution: [2, 2, 2], offsets: [[0, 0, 0]] }] }))
      expect(bad[0]).toEqual({ path: 'deformers.0.offsets', message: 'lattice offsets must have 8 entries (2x2x2), got 1' })
      expect(issues(v3({ deformers: [{ kind: 'lattice', resolution: [1, 2, 2], offsets: [] }] }))[0]?.path).toBe('deformers.0.resolution.0')
      expect(issues(v3({ deformers: [{ kind: 'lattice', resolution: [7, 2, 2], offsets: [] }] }))[0]?.path).toBe('deformers.0.resolution.0')
    })

    it('parses animations and validates speed and sources', () => {
      const animations = [
        { id: 'walk', source: { kind: 'loop', loop: 'walk' }, speed: 1, loop: true },
        { id: 'clip-a', source: { kind: 'glb', clip: 'Run' }, speed: 2, loop: false },
      ]
      const f = parseObjectFile(v3({ animations, activeAnimation: 'walk' }), 'x')
      expect(f.animations).toEqual(animations)
      expect(f.activeAnimation).toBe('walk')
      expect(issues(v3({ animations: [{ ...animations[0], speed: 5 }] }))[0]?.path).toBe('animations.0.speed')
      expect(issues(v3({ animations: [{ ...animations[0], speed: 0.05 }] }))[0]?.path).toBe('animations.0.speed')
      expect(issues(v3({ animations: [{ ...animations[0], source: { kind: 'loop', loop: 'moonwalk' } }] }))[0]?.path).toBe('animations.0.source.loop')
    })

    it('applies animation defaults and rejects duplicate ids', () => {
      const f = parseObjectFile(v3({ animations: [{ id: 'idle', source: { kind: 'loop', loop: 'idle' } }] }), 'x')
      expect(f.animations[0]).toMatchObject({ speed: 1, loop: true })
      const dup = { id: 'idle', source: { kind: 'loop', loop: 'idle' }, speed: 1, loop: true }
      expect(issues(v3({ animations: [dup, dup] }))[0]).toEqual({ path: 'animations.1.id', message: 'Duplicate animation id "idle"' })
    })

    it('requires activeAnimation to reference an animation id', () => {
      const i = issues(v3({ activeAnimation: 'ghost' }))
      expect(i[0]).toEqual({ path: 'activeAnimation', message: 'activeAnimation "ghost" does not match any animations[].id' })
    })

    it('rejects version 3 fields on the unsupported-version message', () => {
      expect(issues({ ...minimal(), version: 4 })[0]).toEqual({ path: 'version', message: 'Unsupported version 4; expected 1, 2 or 3' })
    })
  })
})
