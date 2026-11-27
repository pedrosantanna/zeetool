import { readFileSync } from 'node:fs'
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, Texture } from 'three'
import { WebGPURenderer } from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { PostPipeline } from '../src/post/pipeline.js'
import { resolveLook } from '../src/schema/look.js'
import { createLookUniforms } from '../src/shaders/lookUniforms.js'
import { resolveLookStyle, STYLE_CATALOG } from '../src/styles/catalog.js'
import { checkParamValue, styleParamId } from '../src/styles/params.js'
import '../src/styles/runtime/index.js'
import type { StyleEnv } from '../src/styles/runtime/types.js'
import { MaterialBinder } from '../src/stage/materialBinding.js'
import { StyleBinding } from '../src/stage/styleBinding.js'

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
  return { effective: eff, background: { color: '#d9d9d9', dark: '#1a1714', auto: false } }
}

/** Parameters the runtime itself must read (light:*, background.* and outline.* go through the shared rig, background and Stage). */
function ownParamsReachRuntime(id: string, files: string[]) {
  const src = files.map((f) => readFileSync(new URL(f, import.meta.url), 'utf8')).join('\n')
  for (const p of STYLE_CATALOG[id as keyof typeof STYLE_CATALOG].params) {
    const pid = styleParamId(p)
    if (p.group.startsWith('light:') || p.group === 'background' || p.group === 'outline' || pid === 'shadow.type' || pid === 'shadow.strength') continue // the last two arrive as env.effective
    expect(src.includes(`'${pid}'`), `${id}: ${pid} is not read by the runtime`).toBe(true)
  }
}

async function applyAndSwitch(id: string, extra: Record<string, unknown>) {
  const { scene, binder, binding } = host()
  const root = new Group()
  const mat = new MeshStandardMaterial({ color: '#e4572e' })
  const mesh = new Mesh(new BoxGeometry(1, 1, 1, 2, 2, 2), mat)
  root.add(mesh)
  root.updateMatrixWorld(true)
  binder.attach(root, 'http://x/')
  await binder.apply([])
  const baseline = scene.children.length
  const look = resolveLook({ style: id })
  expect(binding.apply(look, envOf(look)).filter((w) => w.includes('no runtime') || w.includes('failed'))).toEqual([])
  expect(binding.state.active).toBe(id)
  binding.setContent({ roots: [root], groundY: -0.5, bounds: new (await import('three')).Box3().setFromObject(root), mode: 'object' })
  const styled = mesh.material
  expect(styled).not.toBe(mat)
  const runtime = binding.current
  const next = resolveLook({ style: id, params: extra as never })
  binding.apply(next, envOf(next))
  expect(binding.current).toBe(runtime)
  expect(mesh.material).toBe(styled)
  const childrenWhileStyled = mesh.children.length
  binding.apply(null, null)
  expect(mesh.material).toBe(mat)
  expect(scene.children.length).toBe(baseline)
  expect(mesh.children.length).toBe(0)
  binder.dispose()
  binding.dispose()
  return { childrenWhileStyled }
}

describe('style lowpoly: catalog', () => {
  it('has valid defaults, primary parameters and a runtime that reads its own parameters', () => {
    const def = STYLE_CATALOG['lowpoly']
    expect(def.params.length).toBeGreaterThan(10)
    for (const p of def.params) expect(checkParamValue(p, p.default), styleParamId(p)).not.toBeNull()
    expect(def.params.filter((p) => p.primary).length).toBeGreaterThanOrEqual(3)
    ownParamsReachRuntime('lowpoly', ['../src/styles/runtime/lowpoly.ts'])
  })
})

describe('style lowpoly: runtime', () => {
  it('restyles, updates in place and leaves nothing behind when removed', async () => {
    await applyAndSwitch('lowpoly', { 'material.threshold': 0.3, 'material.shadeHue': -10, 'shadow.type': 'flat' })
  })
})

describe('style lowpoly: look', () => {
  it('defaults to a light-grey ground, one hard-shadow key, no outline', () => {
    const r = resolveLookStyle(resolveLook({ style: 'lowpoly' }))
    expect(r.effective.background).toEqual({ color: '#d9d9d9', dark: '#3b3d63' })
    expect(r.effective.outline.enabled).toBe(false)
    expect(r.values['light:key.shadow']).toBe(true)
    expect(r.values['light:key.softness']).toBe(0)
    expect(STYLE_CATALOG.lowpoly.lights?.length).toBe(1)
  })
})

describe('style lowpoly: coarse facets', () => {
  it('maps facet size to a geodesic frequency and snaps directions to a finite set of triangle facets', async () => {
    const { facetFrequency, facetCount, snapNormalCpu, ICOSAHEDRON } = await import('../src/styles/runtime/lowpoly/coarse.js')
    expect(ICOSAHEDRON.length).toBe(20)
    expect(facetFrequency((22 * Math.PI) / 180)).toBe(3)
    expect(facetFrequency((30 * Math.PI) / 180)).toBe(2)
    expect(facetFrequency(Math.PI / 2)).toBe(1)
    for (const f of [1, 2, 3]) {
      const seen = new Set<string>()
      for (let i = 0; i < 20000; i++) {
        const y = 1 - (2 * (i + 0.5)) / 20000
        const r = Math.sqrt(1 - y * y)
        const t = i * 2.399963
        const d: [number, number, number] = [r * Math.cos(t), y, r * Math.sin(t)]
        const n = snapNormalCpu(d, f)
        expect(Math.hypot(...n)).toBeCloseTo(1, 5)
        expect(n[0] * d[0] + n[1] * d[1] + n[2] * d[2]).toBeGreaterThan(0.7)
        seen.add(n.map((v) => v.toFixed(4)).join())
      }
      expect(seen.size).toBe(facetCount(f))
    }
  }, 30000)

  it('a terminator can run along triangle edges: neighbouring facets differ', async () => {
    const { snapNormalCpu } = await import('../src/styles/runtime/lowpoly/coarse.js')
    const a = snapNormalCpu([0.3, 1, 0.1], 3)
    const b = snapNormalCpu([-0.3, 1, 0.1], 3)
    expect(a.join()).not.toBe(b.join())
  })

  it('detects already faceted geometry (adapt facet) and lets it keep its own faces', async () => {
    const { SphereGeometry } = await import('three')
    const { isFacetedGeometry } = await import('../src/styles/runtime/lowpoly/coarse.js')
    const smooth = new SphereGeometry(1, 24, 16)
    expect(isFacetedGeometry(smooth)).toBe(false)
    expect(isFacetedGeometry(smooth.toNonIndexed())).toBe(false)
    const faceted = smooth.toNonIndexed()
    faceted.computeVertexNormals()
    expect(isFacetedGeometry(faceted)).toBe(true)
    const src = readFileSync(new URL('../src/styles/runtime/lowpoly.ts', import.meta.url), 'utf8')
    expect(src).toContain('isFacetedGeometry(src.mesh.geometry)')
  })
})

describe('style lowpoly: preset sky', () => {
  it('only sets known parameters with valid values and switches to facet tones with a floor', () => {
    const def = STYLE_CATALOG['lowpoly']
    const sky = def.presets?.find((p) => p.id === 'sky')
    expect(sky).toBeDefined()
    for (const [k, v] of Object.entries(sky!.params)) {
      const p = def.params.find((d) => styleParamId(d) === k)
      expect(p, k).toBeDefined()
      expect(checkParamValue(p!, v), k).not.toBeNull()
      expect(v, `${k} must differ from the default`).not.toEqual(p!.default)
    }
    expect(sky!.params['material.tones']).toBe('facet')
    expect(sky!.params['background.floor']).toBe(true)
  })
})
