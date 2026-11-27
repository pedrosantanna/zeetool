import { BoxGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, Scene, Texture, Box3 } from 'three'
import { MeshBasicNodeMaterial, WebGPURenderer } from 'three/webgpu'
import { afterEach, describe, expect, it } from 'vitest'
import { PostPipeline } from '../src/post/pipeline.js'
import { assignOutlineIds } from '../src/post/outline.js'
import { lookSchema, resolveLook } from '../src/schema/look.js'
import { parseObjectFile, serializeObjectFile } from '../src/schema/object.js'
import { createLookUniforms } from '../src/shaders/lookUniforms.js'
import { compactLook, resolveLookStyle, STYLE_DEFS } from '../src/styles/catalog.js'
import { numParam, checkParamValue, styleParamId, type StyleDef } from '../src/styles/params.js'
import { PART_TAGS, partOf, partTag, SURFACE_KEY_PATTERN, surfaceEntriesFor } from '../src/styles/parts.js'
import { getStyleFactory, registerStyle, unregisterStyle } from '../src/styles/runtime/registry.js'
import '../src/styles/runtime/index.js'
import { styleSource } from '../src/styles/runtime/shared/material.js'
import type { StyleEnv, StyleFactory } from '../src/styles/runtime/types.js'
import { compactSurfaceParams, getSurfaceDef, resolveSurfaceParams, SURFACE_CATALOG, SURFACE_DEFS, SURFACE_IDS } from '../src/styles/surfaces/catalog.js'
import { getSurfaceFactory, registerSurface, unregisterSurface } from '../src/styles/surfaces/runtime/registry.js'
import { mergeSurfaceEntries, surfaceKeysFor, type SurfaceRecord } from '../src/styles/surfaces/runtime/router.js'
import type { SurfaceFactory } from '../src/styles/surfaces/runtime/types.js'
import type { SurfaceDef } from '../src/styles/surfaces/types.js'
import { MaterialBinder } from '../src/stage/materialBinding.js'
import { StyleBinding } from '../src/stage/styleBinding.js'

describe('part tags', () => {
  it('reads the tag before the colon and keeps the whole string as the part', () => {
    expect(partTag('garment:sweater')).toBe('garment')
    expect(partTag('skin')).toBe('skin')
    expect(partTag('tape')).toBeNull()
    expect(partTag('garmentx:a')).toBeNull()
    expect(partTag('')).toBeNull()
    expect(partTag(undefined)).toBeNull()
  })

  it('takes the nearest userData.part and lets a tagged slot name win', () => {
    const root = new Group()
    root.userData.part = 'garment:coat'
    const child = new Mesh(new BoxGeometry(), new MeshBasicMaterial())
    root.add(child)
    expect(partOf(child)).toEqual({ key: 'garment:coat', tag: 'garment' })
    child.userData.part = 'hair:fringe'
    expect(partOf(child)).toEqual({ key: 'hair:fringe', tag: 'hair' })
    expect(partOf(child, 'zee-skin')).toEqual({ key: 'skin', tag: 'skin' })
    expect(partOf(child, 'zee-outfit')).toEqual({ key: 'garment', tag: 'garment' })
    expect(partOf(new Mesh())).toEqual({ key: null, tag: null })
    const other = new Mesh()
    other.userData.part = 'label'
    expect(partOf(other)).toEqual({ key: 'label', tag: null })
  })

  it('style sources carry the part and the tag', () => {
    const mesh = new Mesh(new BoxGeometry(), new MeshBasicMaterial())
    mesh.userData.part = 'accessory:glasses'
    const src = styleSource(mesh, mesh.material as MeshBasicMaterial)
    expect(src.part).toBe('accessory:glasses')
    expect(src.tag).toBe('accessory')
  })

  it('tags do not change outline ids: parts with one tag and two names keep two ids', () => {
    const root = new Group()
    const shirt = new Mesh(new BoxGeometry(), new MeshBasicMaterial())
    const trousers = new Mesh(new BoxGeometry(), new MeshBasicMaterial())
    const cuff = new Mesh(new BoxGeometry(), new MeshBasicMaterial())
    shirt.userData.part = 'garment:shirt'
    cuff.userData.part = 'garment:shirt'
    trousers.userData.part = 'garment:trousers'
    root.add(shirt, trousers, cuff)
    expect(assignOutlineIds([root])).toBe(2)
    expect(shirt.userData.zeeOutlineId).toBe(cuff.userData.zeeOutlineId)
    expect(shirt.userData.zeeOutlineId).not.toBe(trousers.userData.zeeOutlineId)
  })

  it('accepts tags, default and named parts as surface keys', () => {
    for (const k of ['default', ...PART_TAGS, 'garment:sweater', 'hair:moustache-2']) expect(SURFACE_KEY_PATTERN.test(k), k).toBe(true)
    for (const k of ['Garment', 'tape', 'garment:', 'garment:Sweater', 'default:x', '']) expect(SURFACE_KEY_PATTERN.test(k), k).toBe(false)
  })

  it('lists the entries for a part most general first', () => {
    const record = { default: 'd', garment: 'g', 'garment:sweater': 's', hair: 'h' }
    expect(surfaceEntriesFor(record, { key: 'garment:sweater', tag: 'garment' })).toEqual(['d', 'g', 's'])
    expect(surfaceEntriesFor(record, { key: 'garment:cap', tag: 'garment' })).toEqual(['d', 'g'])
    expect(surfaceEntriesFor(record, { key: 'tape', tag: null })).toEqual(['d'])
    expect(surfaceEntriesFor({ hair: 'h' }, { key: null, tag: null })).toEqual([])
    expect(surfaceEntriesFor(null, { key: 'skin', tag: 'skin' })).toEqual([])
  })
})

describe('surface catalog', () => {
  it('has an entry for every id with valid, unique material parameters', () => {
    expect(SURFACE_DEFS.map((d) => d.id)).toEqual([...SURFACE_IDS])
    for (const def of SURFACE_DEFS) {
      expect(def.label.length, def.id).toBeGreaterThan(0)
      expect(def.description.length, def.id).toBeGreaterThan(0)
      expect(['physical', 'graphic']).toContain(def.family)
      const ids = def.params.map(styleParamId)
      expect(new Set(ids).size, `${def.id}: duplicate parameter`).toBe(ids.length)
      for (const p of def.params) {
        expect(p.group, `${def.id} ${p.key}`).toBe('material')
        expect(checkParamValue(p, p.default), `${def.id} ${styleParamId(p)} default`).not.toBeNull()
      }
      for (const preset of def.presets ?? []) {
        for (const [key, value] of Object.entries(preset.params)) {
          const param = def.params.find((p) => styleParamId(p) === key)
          expect(param, `${def.id}/${preset.id}: unknown parameter ${key}`).toBeDefined()
          expect(checkParamValue(param!, value)?.value, `${def.id}/${preset.id} ${key}`).toBe(value)
        }
      }
    }
  })

  it('a style that names its own surface names one of its family', () => {
    for (const def of STYLE_DEFS) {
      if (!def.surface) continue
      expect(def.family, def.id).toBeDefined()
      expect(SURFACE_CATALOG[def.surface].family, def.id).toBe(def.family)
    }
  })

  it('resolves, clamps and compacts surface parameters', () => {
    const def: SurfaceDef = { id: 'flat', label: 'x', description: 'x', family: 'graphic', params: [numParam('material', 'a', 'A', 1, 0, 2, 0.1), numParam('material', 'b', 'B', 5, 0, 10, 1)] }
    const r = resolveSurfaceParams(def, { 'material.a': 9, 'material.zzz': 1 })
    expect(r.values).toEqual({ 'material.a': 2, 'material.b': 5 })
    expect(r.warnings).toHaveLength(2)
    expect(compactSurfaceParams(def, { 'material.a': 1, 'material.b': 6 })).toEqual({ 'material.b': 6 })
    expect(getSurfaceDef('nope')).toBeUndefined()
  })
})

describe('surface entries', () => {
  it('merge most general first: the last surface wins and drops the parameters of another surface', () => {
    expect(mergeSurfaceEntries([{ surface: 'clay', params: { 'material.roughness': 0.9 } }, { params: { 'material.sheen': 0.1 } }])).toEqual({
      surface: 'clay',
      params: { 'material.roughness': 0.9, 'material.sheen': 0.1 },
    })
    expect(mergeSurfaceEntries([{ surface: 'clay', params: { 'material.roughness': 0.9 } }, { surface: 'knit' }])).toEqual({ surface: 'knit' })
    expect(mergeSurfaceEntries([{ surface: 'knit' }, { surface: 'knit', params: { 'material.scale': 2 } }])).toEqual({ surface: 'knit', params: { 'material.scale': 2 } })
    expect(mergeSurfaceEntries([])).toEqual({})
  })

  it('names the keys that apply to a part', () => {
    const record: SurfaceRecord = { default: {}, garment: {}, 'garment:sweater': {} }
    expect(surfaceKeysFor(record, { key: 'garment:sweater', tag: 'garment' })).toEqual(['default', 'garment', 'garment:sweater'])
    expect(surfaceKeysFor(record, { key: 'skin', tag: 'skin' })).toEqual(['default'])
    expect(surfaceKeysFor({ hair: {} }, { key: 'skin', tag: 'skin' })).toEqual([])
  })
})

// -------------------------------------------------------------------------------------------------
// Routing through the binding
// -------------------------------------------------------------------------------------------------

function host() {
  const canvas = { style: {}, addEventListener() {}, removeEventListener() {} } as unknown as HTMLCanvasElement
  const scene = new Scene()
  const post = new PostPipeline(new WebGPURenderer({ canvas }), scene, new PerspectiveCamera())
  const binder = new MaterialBinder({ builtinBaseUrl: 'http://x/b/', loadTexture: async () => new Texture(), look: createLookUniforms() })
  const binding = new StyleBinding({ scene, post, lookUniforms: createLookUniforms(), backend: 'webgl2', binders: () => [binder] })
  return { scene, post, binder, binding }
}

const envOf = (look: ReturnType<typeof resolveLook>): StyleEnv => {
  const eff = resolveLookStyle(look).effective
  return { effective: eff, background: { color: '#f4f1ed', dark: '#1a1714', auto: eff.background === 'auto' } }
}

function figure() {
  const root = new Group()
  const part = (name: string | null, color: string) => {
    const m = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ color }))
    if (name) m.userData.part = name
    root.add(m)
    return m
  }
  const head = part('skin', '#e0a984')
  const hat = part('garment:cap', '#00aa00')
  const sweater = part('garment:sweater', '#0000aa')
  const glasses = part('accessory:glasses', '#222222')
  const base = part(null, '#888888')
  root.updateMatrixWorld(true)
  return { root, head, hat, sweater, glasses, base }
}

const lookWith = (style: string, surfaces: SurfaceRecord | undefined) => resolveLook(surfaces ? { style, surfaces } : { style })

describe('look schema: surfaces and decals', () => {
  it('accepts tags, default and named parts; rejects other keys, surfaces and parameter ids', () => {
    const look = resolveLook({
      style: 'clay',
      surfaces: {
        default: { surface: 'clay' },
        garment: { surface: 'knit', params: { 'material.scale': 40 } },
        'garment:sweater': { pattern: { kind: 'stripes', colors: ['#ffffff', '#112233'] } },
      },
      decals: [{ on: 'skin', shape: 'dot', center: [0.3, 0.2], mirror: true }],
    })
    expect(look.surfaces!['garment:sweater']!.pattern).toEqual({ kind: 'stripes', colors: ['#ffffff', '#112233'], scale: 8, angle: 0, size: 0.5, mapping: 'limb', seed: 0 })
    expect(look.decals![0]).toEqual({ on: 'skin', shape: 'dot', side: 'front', center: [0.3, 0.2], size: [0.1, 0.1], rotation: 0, color: '#1a1714', stroke: 0.25, mirror: true })
    expect(lookSchema.safeParse({ surfaces: { tape: { surface: 'clay' } } }).success).toBe(false)
    expect(lookSchema.safeParse({ surfaces: { garment: { surface: 'velvet' } } }).success).toBe(false)
    expect(lookSchema.safeParse({ surfaces: { garment: { params: { 'light:key.on': true } } } }).success).toBe(false)
    expect(lookSchema.safeParse({ decals: [{ on: 'face', shape: 'dot' }] }).success).toBe(false)
    expect(resolveLook({ style: 'clay' }).surfaces).toBeUndefined()
    expect(resolveLook({ style: 'clay' }).decals).toBeUndefined()
  })

  it('compacts surface parameters against the surface defaults and drops empty entries', () => {
    const def = SURFACE_CATALOG.flat as { params: unknown[] }
    const saved = def.params
    def.params = [numParam('material', 'a', 'A', 1, 0, 2, 0.1)]
    const look = resolveLook({
      style: 'illustration',
      surfaces: { garment: { surface: 'flat', params: { 'material.a': 1 } }, hair: { surface: 'flat', params: { 'material.a': 2 } }, skin: {}, accessory: { params: { 'material.a': 1 } } },
      decals: [],
    })
    const compact = compactLook(look)
    def.params = saved
    expect(compact.surfaces).toEqual({ garment: { surface: 'flat' }, hair: { surface: 'flat', params: { 'material.a': 2 } }, accessory: { params: { 'material.a': 1 } } })
    expect(compact.decals).toBeUndefined()
    expect(compactLook(resolveLook({ style: 'clay', surfaces: { skin: {} } })).surfaces).toBeUndefined()
  })

  it('round-trips through an object file', () => {
    const file = parseObjectFile(
      { version: 3, id: 'a', name: 'A', mesh: { kind: 'primitive', primitive: 'box' }, look: { style: 'clay', surfaces: { hair: { surface: 'wool' } }, decals: [{ on: 'skin', shape: 'arc' }] } },
      'a.object.json',
    )
    const again = parseObjectFile(JSON.parse(serializeObjectFile(file)), 'a.object.json')
    expect(again.look!.surfaces).toEqual({ hair: { surface: 'wool' } })
    expect(again.look!.decals).toHaveLength(1)
    expect(serializeObjectFile(again)).toBe(serializeObjectFile(file))
  })
})

describe('surface routing', () => {
  const made: { id: string; params: Record<string, unknown>; disposed: boolean; attached: number; material: MeshBasicNodeMaterial }[] = []
  const fake = (label: string): SurfaceFactory => (ctx) => {
    const entry = { id: label, params: { ...ctx.params } as Record<string, unknown>, disposed: false, attached: 0, material: new MeshBasicNodeMaterial() }
    entry.material.name = `surface:${label}`
    made.push(entry)
    return {
      materialFor: () => entry.material,
      update: (params) => {
        entry.params = { ...params }
      },
      setTime: () => {},
      setQuality: () => {},
      attach: (_content, meshes) => {
        entry.attached = meshes.length
      },
      dispose: () => {
        entry.disposed = true
        entry.material.dispose()
      },
    }
  }
  // A physical test stage whose own material is tagged, so routed and unrouted slots can be told apart.
  const stage: StyleFactory = () => {
    const own = new MeshBasicNodeMaterial()
    own.name = 'stage'
    return { materialFor: () => own, lights: [], update: () => {}, setTime: () => {}, setQuality: () => {}, dispose: () => own.dispose() }
  }
  const saved = { clay: getStyleFactory('clay'), knit: getSurfaceFactory('knit'), plastic: getSurfaceFactory('plastic'), flat: getSurfaceFactory('flat') }
  const clayDef = STYLE_DEFS.find((d) => d.id === 'clay') as StyleDef & { family?: string; surface?: string }
  const savedDef = { family: clayDef.family, surface: clayDef.surface }

  const setup = async () => {
    made.length = 0
    registerStyle('clay', stage)
    registerSurface('knit', fake('knit'))
    registerSurface('plastic', fake('plastic'))
    registerSurface('flat', fake('flat'))
    clayDef.family = 'physical'
    delete clayDef.surface
    const h = host()
    const f = figure()
    h.binder.attach(f.root, 'http://x/')
    await h.binder.apply([])
    h.binding.setContent({ roots: [f.root], groundY: 0, bounds: new Box3().setFromObject(f.root), mode: 'object' })
    return { ...h, ...f }
  }
  afterEach(() => {
    if (saved.clay) registerStyle('clay', saved.clay)
    else unregisterStyle('clay')
    for (const id of ['knit', 'plastic', 'flat'] as const) {
      const f = saved[id]
      if (f) registerSurface(id, f)
      else unregisterSurface(id)
    }
    if (savedDef.family) clayDef.family = savedDef.family
    else delete clayDef.family
    if (savedDef.surface) clayDef.surface = savedDef.surface
    else delete clayDef.surface
  })
  const nameOf = (m: Mesh) => (m.material as MeshBasicNodeMaterial).name

  it('routes by named part, then tag, then default; unrouted slots keep the stage material', async () => {
    const t = await setup()
    const look = lookWith('clay', { garment: { surface: 'knit' }, 'garment:cap': { surface: 'plastic' } })
    expect(t.binding.apply(look, envOf(look))).toEqual([])
    expect(nameOf(t.sweater)).toBe('surface:knit')
    expect(nameOf(t.hat)).toBe('surface:plastic')
    expect(nameOf(t.head)).toBe('stage')
    expect(nameOf(t.glasses)).toBe('stage')
    expect(nameOf(t.base)).toBe('stage')
    expect(t.binding.state.surfaces).toBe(2)
    expect(made.find((m) => m.id === 'knit')!.attached).toBe(1)
    const all = lookWith('clay', { default: { surface: 'plastic' }, garment: { surface: 'knit' } })
    t.binding.apply(all, envOf(all))
    expect(nameOf(t.base)).toBe('surface:plastic')
    expect(nameOf(t.head)).toBe('surface:plastic')
    expect(nameOf(t.hat)).toBe('surface:knit')
    t.binding.dispose()
    t.binder.dispose()
  })

  it('refuses a surface of another family with a report line', async () => {
    const t = await setup()
    const look = lookWith('clay', { garment: { surface: 'flat' } })
    const warnings = t.binding.apply(look, envOf(look))
    expect(warnings.some((w) => w.includes('"flat"') && w.includes('graphic') && w.includes('physical'))).toBe(true)
    expect(nameOf(t.sweater)).toBe('stage')
    expect(t.binding.state.surfaces).toBe(0)
    t.binding.dispose()
    t.binder.dispose()
  })

  it('a style that shades with its own material ignores surfaces and says so', async () => {
    const t = await setup()
    delete clayDef.family
    const look = lookWith('clay', { garment: { surface: 'knit' } })
    const warnings = t.binding.apply(look, envOf(look))
    expect(warnings.some((w) => w.includes('look.surfaces is ignored'))).toBe(true)
    expect(nameOf(t.sweater)).toBe('stage')
    t.binding.dispose()
    t.binder.dispose()
  })

  it('a parameter edit updates the running surface; a structural edit swaps it; nothing leaks', async () => {
    const t = await setup()
    const a = lookWith('clay', { garment: { surface: 'knit' } })
    t.binding.apply(a, envOf(a))
    const knit = made.find((m) => m.id === 'knit')!
    const material = t.sweater.material
    const b = lookWith('clay', { garment: { surface: 'knit', params: { 'material.scale': 2 } } })
    t.binding.apply(b, envOf(b))
    // Same keys and surface: the runtime is updated in place and the material stays.
    expect(made.filter((m) => m.id === 'knit')).toHaveLength(1)
    expect(t.sweater.material).toBe(material)
    expect(knit.disposed).toBe(false)
    const d = lookWith('clay', { garment: { surface: 'plastic' } })
    t.binding.apply(d, envOf(d))
    expect(nameOf(t.sweater)).toBe('surface:plastic')
    expect(made.filter((m) => m.id === 'knit').every((m) => m.disposed)).toBe(true)
    expect(t.binding.state.surfaces).toBe(1)
    const none = lookWith('clay', undefined)
    t.binding.apply(none, envOf(none))
    expect(nameOf(t.sweater)).toBe('stage')
    expect(t.binding.state.surfaces).toBe(0)
    expect(made.every((m) => m.disposed)).toBe(true)
    t.binding.dispose()
    t.binder.dispose()
  })

  it('switching to another style or removing the look disposes every surface runtime', async () => {
    const t = await setup()
    const a = lookWith('clay', { garment: { surface: 'knit' }, accessory: { surface: 'plastic' } })
    t.binding.apply(a, envOf(a))
    expect(t.binding.state.surfaces).toBe(2)
    const other = resolveLook({ style: 'illustration' })
    t.binding.apply(other, envOf(other))
    expect(t.binding.state.surfaces).toBe(0)
    expect(made.every((m) => m.disposed)).toBe(true)
    t.binding.apply(a, envOf(a))
    expect(t.binding.state.surfaces).toBe(2)
    t.binding.apply(null, null)
    expect(t.binding.state.surfaces).toBe(0)
    expect(made.every((m) => m.disposed)).toBe(true)
    expect(t.sweater.material).toBeInstanceOf(MeshStandardMaterial)
    t.binding.dispose()
    t.binder.dispose()
  })

  it('parameters on a tag without a surface go to the stage surface when the style names one', async () => {
    const t = await setup()
    const a = lookWith('clay', { accessory: { params: { 'material.roughness': 0.1 } } })
    const warnings = t.binding.apply(a, envOf(a))
    expect(warnings.some((w) => w.includes('no surface of its own'))).toBe(true)
    expect(nameOf(t.glasses)).toBe('stage')
    clayDef.surface = 'plastic'
    t.binding.apply(null, null)
    t.binding.apply(a, envOf(a))
    expect(nameOf(t.glasses)).toBe('surface:plastic')
    t.binding.dispose()
    t.binder.dispose()
  })
})
