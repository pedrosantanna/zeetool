import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Box3, type Mesh, type Object3D, Vector3 } from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { hasModuleImports } from '../src/model/moduleSource.js'
import { createKit, KIT_SEGMENTS, MINI_SCALE } from '../src/model/kit.js'
import { buildModel, loadModelFromSource, MODEL_EMPTY_WARNING, MODEL_IMPORT_MESSAGE, ModelModuleError } from '../src/model/loadModel.js'
import { ILLUSTRATION_BACKGROUNDS, INK, PALETTE, RAMP_STEPS, illustrationBackground } from '../src/model/palette.js'
import { LOOK_DARK_ON_DARK, LOOK_INK, lookSchema } from '../src/schema/look.js'
import { parseObjectFile } from '../src/schema/object.js'
import * as root from '../src/index.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const ILLUSTRATIONS = path.resolve(here, '../../../examples/zee/objects/illustrations')

const close = (a: Vector3, b: [number, number, number]) => {
  expect(a.x).toBeCloseTo(b[0], 6)
  expect(a.y).toBeCloseTo(b[1], 6)
  expect(a.z).toBeCloseTo(b[2], 6)
}
const worldBox = (o: Object3D) => {
  o.updateMatrixWorld(true)
  return new Box3().setFromObject(o)
}
const meshes = (o: Object3D) => {
  const out: Mesh[] = []
  o.traverse((n) => {
    if ((n as Mesh).isMesh) out.push(n as Mesh)
  })
  return out
}

describe('illustration palette', () => {
  it('has the reference ramps with ten #RRGGBB steps each', () => {
    for (const hue of ['indigo', 'peach', 'pistachio', 'butter', 'lavender'] as const) {
      expect(Object.keys(PALETTE[hue]).map(Number)).toEqual([...RAMP_STEPS])
      for (const c of Object.values(PALETTE[hue])) expect(c).toMatch(/^#[0-9A-F]{6}$/)
    }
  })

  it('keeps the reference values', () => {
    expect(PALETTE.indigo[400]).toBe('#96A2FF')
    expect(PALETTE.indigo[900]).toBe('#222169')
    expect(PALETTE.peach[300]).toBe('#FFB59E')
    expect(PALETTE.butter[100]).toBe('#FFE7A0')
    expect(PALETTE.lavender[300]).toBe('#CDBDFF')
    expect(PALETTE.pistachio[200]).toBe('#C9EBA2')
    expect(PALETTE.biscuit).toMatchObject({ bg: '#F4F1ED', card: '#FFFFFF', muted: '#E5E2DE', darkMuted: '#323334' })
    expect(INK).toBe('#1a1714')
    expect(ILLUSTRATION_BACKGROUNDS[0]).toEqual({ id: 'indigo400', name: 'Indigo 400', color: '#96A2FF', dark: '#222169' })
  })

  it('shares the ink and dark tones with the look (one source of truth), each background a valid look.background', () => {
    expect(INK).toBe(LOOK_INK)
    expect(ILLUSTRATION_BACKGROUNDS.find((b) => b.id === 'dark')!.dark).toBe(LOOK_DARK_ON_DARK)
    for (const b of ILLUSTRATION_BACKGROUNDS) {
      expect(lookSchema.parse({ background: illustrationBackground(b.id) }).background).toEqual({ color: b.color, dark: b.dark })
    }
    expect(illustrationBackground('nope')).toBeUndefined()
  })

  it('is frozen and exported from the engine root', () => {
    expect(Object.isFrozen(PALETTE.indigo)).toBe(true)
    expect(root.PALETTE).toBe(PALETTE)
    expect(root.hasModuleImports).toBe(hasModuleImports)
    expect(root.MODEL_MODULE_SUFFIX).toBe('.model.js')
  })
})

describe('model kit', () => {
  const k = createKit()

  it('box is centred on pos, block stands on it', () => {
    close(worldBox(k.box(2, 1, 4, '#ff0000', [1, 2, 3])).min, [0, 1.5, 1])
    const b = worldBox(k.block(2, 1, 4, '#ff0000', [1, 2, 3]))
    close(b.min, [0, 2, 1])
    close(b.max, [2, 3, 5])
  })

  it('tags colour, part, shadow and ground flags', () => {
    const m = k.block(1, 1, 1, '#ABCDEF', [0, 0, 0], { part: 'tape', noShadow: true })
    expect(m.userData).toMatchObject({ color: '#abcdef', part: 'tape', noShadow: true })
    expect(m.castShadow).toBe(false)
    expect((m.material as { color: { getHexString(): string } }).color.getHexString()).toBe('abcdef')
    const g = k.block(1, 1, 1, '#000000', [0, 0, 0], { ground: true })
    expect(g.userData).toMatchObject({ ground: true, noShadow: true })
    expect(g.receiveShadow).toBe(true)
  })

  it('uses 64 radial segments unless seg is given', () => {
    const c = k.cyl(1, 1, 1, '#000000', [0, 0, 0])
    expect((c.geometry as unknown as { parameters: { radialSegments: number } }).parameters.radialSegments).toBe(KIT_SEGMENTS)
    const s = k.sphere(1, '#000000', [0, 0, 0], { seg: 12 })
    expect((s.geometry as unknown as { parameters: { widthSegments: number; heightSegments: number } }).parameters).toMatchObject({ widthSegments: 12, heightSegments: 6 })
  })

  it('disc faces its axis', () => {
    const z = worldBox(k.disc(1, 0.1, '#000000', [0, 0, 0], 'z'))
    expect(z.max.z - z.min.z).toBeCloseTo(0.1, 5)
    const x = worldBox(k.disc(1, 0.1, '#000000', [0, 0, 0], 'x'))
    expect(x.max.x - x.min.x).toBeCloseTo(0.1, 5)
    const y = worldBox(k.disc(1, 0.1, '#000000', [0, 0, 0], 'y'))
    expect(y.max.y - y.min.y).toBeCloseTo(0.1, 5)
  })

  it('capsule spans its two points', () => {
    const c = k.capsule(k.V(0, 0, 0), k.V(2, 0, 0), 0.1, '#000000')
    close(c.position, [1, 0, 0])
    const b = worldBox(c)
    expect(b.min.x).toBeCloseTo(-0.1, 2)
    expect(b.max.x).toBeCloseTo(2.1, 2)
    expect(b.max.y).toBeCloseTo(0.1, 2)
  })

  it('lathe revolves [radius, y] pairs', () => {
    const b = worldBox(k.lathe([[0.5, 0], [1, 1], [0.2, 2]], '#000000', [0, 1, 0]))
    expect(b.min.y).toBeCloseTo(1, 5)
    expect(b.max.y).toBeCloseTo(3, 5)
    expect(b.max.x).toBeCloseTo(1, 2)
  })

  it('extrude is centred on its depth; profile runs along x', () => {
    const s = new k.THREE.Shape()
    s.moveTo(0, 0)
    s.lineTo(1, 0)
    s.lineTo(1, 1)
    s.lineTo(0, 1)
    const e = worldBox(k.extrude(s, 0.4, '#000000'))
    expect(e.min.z).toBeCloseTo(-0.2, 6)
    expect(e.max.z).toBeCloseTo(0.2, 6)
    const p = worldBox(k.profile([[0, 0], [0.3, -0.1], [0.3, -0.2], [0, -0.05]], 2, '#000000', [0, 1, 0]))
    expect(p.max.x - p.min.x).toBeCloseTo(2, 6)
    expect(p.max.z - p.min.z).toBeCloseTo(0.3, 6)
    expect(p.max.y).toBeCloseTo(1, 6)
  })

  it('group places children; collect tags entry delays; mini scales', () => {
    const a = k.box(1, 1, 1, '#000000', [0, 0, 0])
    const g = k.group([a], [0, 2, 0], { delay: 0.5 })
    close(g.position, [0, 2, 0])
    expect(g.userData.entryDelay).toBe(0.5)
    const root = new k.THREE.Group()
    const b = k.box(1, 1, 1, '#000000', [0, 0, 0])
    const parts = k.collect(root, [[g, 0.1], [b, 0.3]])
    expect(parts.map((p) => p.delay)).toEqual([0.1, 0.3])
    expect(g.userData.entryDelay).toBe(0.1)
    expect(b.parent).toBe(root)
    expect(a.frustumCulled).toBe(false)
    const m = k.mini([k.box(1, 1, 1, '#000000', [0, 0, 0])])
    expect(m.children[0]!.scale.x).toBe(MINI_SCALE)
  })
})

describe('loadModelFromSource', () => {
  it('builds a module with params', async () => {
    const src = `export default function build(kit, params) {
      const g = kit.group([kit.block(params.w, 1, 1, kit.palette.peach[300], [0, 0, 0])])
      g.userData.idle = (o, t) => { o.rotation.y = t }
      return g
    }`
    const obj = await loadModelFromSource(src, { module: './a.model.js', params: { w: 3 } })
    expect(obj.name).toBe('model')
    expect(worldBox(obj).max.x).toBeCloseTo(1.5, 6)
    expect(meshes(obj)[0]!.userData.color).toBe('#ffb59e')
  })

  it('rejects a module with imports without running it', async () => {
    const src = `import * as THREE from 'three'\nexport default function build() { return new THREE.Group() }`
    await expect(loadModelFromSource(src, { module: './a.model.js' })).rejects.toThrow(MODEL_IMPORT_MESSAGE)
    await expect(loadModelFromSource('export default () => import("x")')).rejects.toBeInstanceOf(ModelModuleError)
  })

  it('rejects a bad default export, a non-group result and a throwing build', async () => {
    await expect(loadModelFromSource('export const x = 1')).rejects.toThrow('default export must be a function')
    await expect(loadModelFromSource('export default () => 42')).rejects.toThrow('must return a THREE.Group')
    await expect(loadModelFromSource('export default () => { throw new Error("boom") }', { module: './b.model.js' })).rejects.toThrow('./b.model.js: boom')
    await expect(loadModelFromSource('export default (')).rejects.toBeInstanceOf(ModelModuleError)
  })

  it('warns on an empty model and freezes params', () => {
    const obj = buildModel({ default: (kit: { THREE: { Group: new () => Object3D } }, params: object) => {
      expect(Object.isFrozen(params)).toBe(true)
      return new kit.THREE.Group()
    } })
    expect(obj.userData.zeeWarnings).toEqual([MODEL_EMPTY_WARNING])
  })
})

describe('loadMesh (model)', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('rejects a fetched module with imports; binds kit colours otherwise', async () => {
    const { loadMesh, MeshLoadError } = await import('../src/stage/loadMesh.js')
    const sources: Record<string, string> = {
      'http://x/objects/bad.model.js': `import a from './a.js'\nexport default () => a`,
      'http://x/objects/ok.model.js': `export default (kit) => kit.group([kit.box(1,1,1,'#112233',[0,0,0]), kit.box(1,1,1,'#112233',[2,0,0])])`,
    }
    const seen: string[] = []
    vi.stubGlobal('fetch', async (url: string) => {
      seen.push(url)
      const key = url.split('?')[0]!
      return key in sources ? new Response(sources[key]) : new Response('', { status: 404 })
    })
    await expect(loadMesh({ kind: 'model', module: './bad.model.js' }, 'http://x/objects/')).rejects.toThrow(MODEL_IMPORT_MESSAGE)
    await expect(loadMesh({ kind: 'model', module: './gone.model.js' }, 'http://x/objects/')).rejects.toBeInstanceOf(MeshLoadError)
    await loadMesh({ kind: 'model', module: './ok.model.js' }, 'http://x/objects/')
    expect(seen.at(-1)).toBe('http://x/objects/ok.model.js')
    const obj = await loadMesh({ kind: 'model', module: './ok.model.js' }, 'http://x/objects/', { modelVersion: 7 })
    expect(seen.at(-1)).toBe('http://x/objects/ok.model.js?v=7')
    const [a, b] = meshes(obj)
    expect((a!.material as { isNodeMaterial?: boolean }).isNodeMaterial).toBe(true)
    expect(a!.material).toBe(b!.material)
    expect((a!.material as unknown as { color: { getHexString(): string } }).color.getHexString()).toBe('112233')
  })
})

describe('example illustrations', () => {
  const objects = fs.readdirSync(ILLUSTRATIONS).filter((f) => f.endsWith('.object.json'))

  it('ports the whole reference library', () => {
    expect(objects.length).toBe(33)
    expect(fs.readdirSync(ILLUSTRATIONS).filter((f) => f.endsWith('.model.js')).length).toBe(32)
  })

  for (const file of objects) {
    it(`${file} builds in Node with meshes, finite bounds and a deterministic idle`, async () => {
      const parsed = parseObjectFile(JSON.parse(fs.readFileSync(path.join(ILLUSTRATIONS, file), 'utf8')), file)
      expect(parsed.id).toBe(file.replace('.object.json', ''))
      // Props keep the kit's per-part colours; a material override is allowed (the mannequin example has one).
      expect(Array.isArray(parsed.materials)).toBe(true)
      if (parsed.mesh.kind !== 'model') throw new Error('expected a model mesh')
      const source = fs.readFileSync(path.resolve(ILLUSTRATIONS, parsed.mesh.module), 'utf8')
      expect(hasModuleImports(source)).toBe(false)
      const obj = await loadModelFromSource(source, { module: parsed.mesh.module, params: parsed.mesh.params })
      const list = meshes(obj)
      expect(list.length).toBeGreaterThan(0)
      for (const m of list) expect(m.userData.color).toMatch(/^#[0-9a-f]{6}$/)
      const box = worldBox(obj)
      for (const v of [box.min, box.max]) for (const c of v.toArray()) expect(Number.isFinite(c)).toBe(true)
      expect(box.getSize(new Vector3()).length()).toBeGreaterThan(0.05)
      const entries: number[] = []
      obj.traverse((o) => {
        if (typeof o.userData.entryDelay === 'number') entries.push(o.userData.entryDelay)
      })
      expect(entries.length).toBeGreaterThan(0)
      const idle = obj.userData.idle as ((o: Object3D, t: number) => void) | undefined
      if (idle) {
        const snapshot = () => {
          obj.updateMatrixWorld(true)
          return list.map((m) => m.matrixWorld.toArray().map((x) => x.toFixed(6)).join(','))
        }
        idle(obj, 1.7)
        const a = snapshot()
        idle(obj, 4.2)
        idle(obj, 1.7)
        expect(snapshot()).toEqual(a)
      }
    })
  }
})
