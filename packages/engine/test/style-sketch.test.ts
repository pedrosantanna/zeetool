import { readFileSync } from 'node:fs'
import { Box3, BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, SphereGeometry, Texture } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { WebGPURenderer } from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { PostPipeline } from '../src/post/pipeline.js'
import { resolveLook } from '../src/schema/look.js'
import { createLookUniforms } from '../src/shaders/lookUniforms.js'
import { resolveLookStyle, STYLE_CATALOG } from '../src/styles/catalog.js'
import { SKETCH_INK, SKETCH_PAPER } from '../src/styles/catalog/sketch.js'
import { checkParamValue, styleParamId } from '../src/styles/params.js'
import '../src/styles/runtime/index.js'
import { buildConstructionGeometry, constructionSegments } from '../src/styles/runtime/sketch/construction.js'
import { sketchLineRadius } from '../src/styles/runtime/sketch/lines.js'
import { perceivedLightness, sketchScore, sketchToneIndex, sketchTones } from '../src/styles/runtime/sketch/tones.js'
import type { StyleEnv } from '../src/styles/runtime/types.js'
import { MaterialBinder } from '../src/stage/materialBinding.js'
import { StyleBinding } from '../src/stage/styleBinding.js'

const def = STYLE_CATALOG.sketch
const defaults = Object.fromEntries(def.params.map((p) => [styleParamId(p), p.default]))
const toSrgb = (c: number) => Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055))

function host() {
  const canvas = { style: {}, addEventListener() {}, removeEventListener() {} } as unknown as HTMLCanvasElement
  const scene = new Scene()
  const post = new PostPipeline(new WebGPURenderer({ canvas }), scene, new PerspectiveCamera())
  const binder = new MaterialBinder({ builtinBaseUrl: 'http://x/b/', loadTexture: async () => new Texture(), look: createLookUniforms() })
  const binding = new StyleBinding({ scene, post, lookUniforms: createLookUniforms(), backend: 'webgl2', binders: () => [binder] })
  return { scene, binder, binding }
}
const envOf = (look: ReturnType<typeof resolveLook>): StyleEnv => {
  const eff = resolveLookStyle(look).effective
  const bg = eff.background === 'auto' ? { color: '#ffffff', dark: '#000000' } : eff.background
  return { effective: eff, background: { ...bg, auto: false } }
}

describe('sketch: catalog', () => {
  it('valid defaults, primaries, a cobalt ink on white paper and the layout preset', () => {
    expect(def.params.length).toBeGreaterThan(30)
    for (const p of def.params) expect(checkParamValue(p, p.default), styleParamId(p)).not.toBeNull()
    expect(def.params.filter((p) => p.primary).length).toBeGreaterThanOrEqual(4)
    const r = resolveLookStyle(resolveLook({ style: 'sketch' }))
    expect(r.effective.background).toEqual({ color: SKETCH_PAPER, dark: SKETCH_INK })
    expect(r.effective.outline.enabled).toBe(false) // the look draws its own lines
    expect(r.effective.shadow).toBe('flat')
    const ids = new Set(def.params.map(styleParamId))
    for (const preset of def.presets ?? []) {
      for (const [k, v] of Object.entries(preset.params)) {
        expect(ids.has(k), `${preset.id}: ${k}`).toBe(true)
        expect(checkParamValue(def.params.find((p) => styleParamId(p) === k)!, v), `${preset.id}: ${k}`).not.toBeNull()
        expect(v, `${preset.id}: ${k} equals the default`).not.toEqual(defaults[k])
      }
    }
    const layout = def.presets!.find((p) => p.id === 'layout')!
    expect(layout.params['post:construction.amount']).toBe(0)
    expect(layout.params['post:line.silhouette'] as number).toBeLessThan(2)
  })

  it('every own parameter reaches the runtime (uniform or rebuild path)', () => {
    const src = ['../src/styles/runtime/sketch.ts', '../src/styles/runtime/sketch/tones.ts'].map((f) => readFileSync(new URL(f, import.meta.url), 'utf8')).join('\n')
    for (const p of def.params) {
      const pid = styleParamId(p)
      if (p.group === 'background' || pid === 'shadow.type' || pid === 'light:key.azimuth' || pid === 'light:key.elevation' || pid === 'light:key.follow') continue // Stage / env / StyleFloor
      expect(src.includes(`'${pid}'`), `${pid} is not read by the runtime`).toBe(true)
    }
  })
})

describe('sketch: tones (CPU mirror)', () => {
  it('tints are paper → wash mixes in sRGB; the dark step goes toward the ink; the shadow follows strength', () => {
    const t = sketchTones(defaults, '#ffffff')
    const s = t.ladder.map((c) => c.map(toSrgb))
    expect(s[0]).toEqual([255, 255, 255])
    // Light tint near the reference wash (#94c8fc ± a little), mid darker, dark darker still.
    expect(Math.abs(s[1]![0] - 157)).toBeLessThanOrEqual(3)
    for (let i = 1; i < 4; i++) for (let c = 0; c < 3; c++) expect(s[i]![c]!).toBeLessThanOrEqual(s[i - 1]![c]!)
    expect(t.shadow.map(toSrgb)).toEqual(s[2]) // default shadow = mid tint
    const grey = sketchTones({ ...defaults, ...def.presets![0]!.params }, '#ffffff')
    const g = grey.ladder.map((c) => c.map(toSrgb))
    expect(g[1]![0]).toBe(g[1]![2]) // neutral
    expect(Math.abs(g[1]![0] - 208)).toBeLessThanOrEqual(4) // S12 shade grey
    expect(Math.abs(grey.shadow.map(toSrgb)[0]! - 183)).toBeLessThanOrEqual(4) // S12 ground / shadow grey
  })

  it('tone selection: faces toward the light stay paper, tops take the light tint, faces away the mid tint', () => {
    const az = (35 * Math.PI) / 180
    const el = (40 * Math.PI) / 180
    const L: [number, number, number] = [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)]
    const sky = defaults['material.sky'] as number
    const idx = (n: [number, number, number], lightness = 1) => sketchToneIndex(sketchScore(n, L, sky), lightness, defaults)
    expect(idx([0, 0, 1])).toBe(0) // front face, toward the key
    expect(idx([0, 1, 0])).toBe(1) // top face
    expect(idx([-1, 0, 0])).toBe(2) // side away
    // A dark part is one step darker; a mid-grey part only slightly.
    expect(idx([0, 0, 1], 0.1)).toBeCloseTo(1 + 0.9 * 0.25, 5)
    expect(idx([0, 0, 1], 0.6)).toBeCloseTo(0.1, 5)
    expect(idx([-1, 0, 0], 0.05)).toBe(3)
    expect(perceivedLightness([1, 1, 1])).toBeCloseTo(1, 5)
  })

  it('line widths are output px: the same at 1× and in a supersampled render', () => {
    expect(sketchLineRadius(5, 1.8, 1)).toEqual({ sil: 2.5, inner: 0.9, radius: 3 })
    const r2 = sketchLineRadius(5, 1.8, 2)
    expect(r2.sil).toBeCloseTo(5, 6)
    expect(r2.radius).toBe(5)
    expect(sketchLineRadius(40, 1, 4).radius).toBe(12)
  })
})

describe('sketch: construction lines', () => {
  it('a box: its 12 edges, each chained across subdivisions into one segment', () => {
    const { segments } = constructionSegments(new BoxGeometry(1, 1, 1, 3, 3, 3), 50, 0.1)
    const edges = segments.filter((s) => s.kind === 0)
    expect(edges.length).toBe(12)
    for (const s of edges) expect(s.a.distanceTo(s.b)).toBeCloseTo(1, 5)
    // Centre lines: two per face (12) plus the six through the volume, which the depth test hides.
    const centres = segments.filter((s) => s.kind === 1)
    expect(centres.length).toBe(18)
    for (const s of centres) expect(Math.max(Math.abs(s.a.x), Math.abs(s.a.y), Math.abs(s.a.z))).toBeCloseTo(0.5, 5)
  })
  it('a rounded box: each bevel strip folds into one segment along the edge', () => {
    const { segments } = constructionSegments(new RoundedBoxGeometry(1, 1, 1, 4, 0.05), 50, 0.1)
    const edges = segments.filter((s) => s.kind === 0)
    expect(edges.length).toBe(12)
    for (const s of edges) expect(s.a.distanceTo(s.b)).toBeGreaterThan(0.85)
  })
  it('curved forms get none: a sphere and a cylinder side', () => {
    expect(constructionSegments(new SphereGeometry(0.5, 64, 32), 50, 0.1).segments.length).toBe(0)
    const cyl = constructionSegments(new CylinderGeometry(0.3, 0.3, 1, 32), 50, 0.1)
    expect(cyl.segments.length).toBe(0) // the cap rims are curves, the side folds are 11° apart
  })
  it('ribbon geometry: four vertices per segment, direction in `normal`, ends and sides in `zeeLine`', () => {
    const { geometry, segments } = buildConstructionGeometry(new BoxGeometry(1, 1, 1), 50, 0.1)
    expect(geometry!.getAttribute('position').count).toBe(segments.length * 4)
    expect(geometry!.index!.count).toBe(segments.length * 6)
    const line = geometry!.getAttribute('zeeLine')
    expect([line.getX(0), line.getY(0), line.getX(3), line.getY(3)]).toEqual([-1, -1, 1, 1])
    expect(line.getZ(0)).toBeCloseTo(1, 5)
    expect(buildConstructionGeometry(new SphereGeometry(0.5, 32, 16), 50, 0.1).geometry).toBeNull()
  })
})

describe('sketch: runtime', () => {
  it('restyles, updates in place, adds one layer per straight-edged mesh and leaves nothing behind', async () => {
    const { scene, binder, binding } = host()
    const root = new Group()
    const mat = new MeshStandardMaterial({ color: '#e4572e' })
    const mesh = new Mesh(new BoxGeometry(1, 1, 1, 2, 2, 2), mat)
    root.add(mesh)
    root.updateMatrixWorld(true)
    binder.attach(root, 'http://x/')
    await binder.apply([])
    const baseline = scene.children.length
    const look = resolveLook({ style: 'sketch' })
    expect(binding.apply(look, envOf(look)).filter((w) => w.includes('no runtime') || w.includes('failed'))).toEqual([])
    binding.setContent({ roots: [root], groundY: -0.5, bounds: new Box3().setFromObject(root), mode: 'object' })
    const styled = mesh.material
    expect(styled).not.toBe(mat)
    expect(mesh.children.length).toBe(1)
    expect(mesh.children[0]!.userData.zeeHelper).toBe(true)
    const runtime = binding.current
    // Uniform-only change keeps the runtime, the materials and the layer.
    const next = resolveLook({ style: 'sketch', params: { 'material.mid': 0.6, 'post:construction.amount': 0.3, 'post:line.silhouette': 3 } as never })
    binding.apply(next, envOf(next))
    expect(binding.current).toBe(runtime)
    expect(mesh.material).toBe(styled)
    const layer = mesh.children[0]
    // A geometry change rebuilds the layer.
    const rebuilt = resolveLook({ style: 'sketch', params: { 'post:construction.crease': 100 } as never })
    binding.apply(rebuilt, envOf(rebuilt))
    expect(mesh.children[0]).not.toBe(layer)
    binding.apply(null, null)
    expect(mesh.material).toBe(mat)
    expect(scene.children.length).toBe(baseline)
    expect(mesh.children.length).toBe(0)
    binder.dispose()
    binding.dispose()
  })
})
