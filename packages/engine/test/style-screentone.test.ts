import { readFileSync } from 'node:fs'
import { BoxGeometry, Box3, Group, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, Texture } from 'three'
import { WebGPURenderer } from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { PostPipeline } from '../src/post/pipeline.js'
import { resolveLook } from '../src/schema/look.js'
import { createLookUniforms } from '../src/shaders/lookUniforms.js'
import { resolveLookStyle, STYLE_CATALOG } from '../src/styles/catalog.js'
import { checkParamValue, styleParamId } from '../src/styles/params.js'
import '../src/styles/runtime/index.js'
import { bandCoverageCpu, spotValueCpu, stippleDensityCpu } from '../src/styles/runtime/screentone/screen.js'
import type { StyleEnv } from '../src/styles/runtime/types.js'
import { MaterialBinder } from '../src/stage/materialBinding.js'
import { StyleBinding } from '../src/stage/styleBinding.js'

const FILES = ['../src/styles/runtime/screentone.ts', '../src/styles/runtime/screentone/shade.ts', '../src/styles/runtime/screentone/post.ts']

describe('style screentone: catalog', () => {
  it('has valid defaults, primary parameters and a runtime that reads its own parameters', () => {
    const def = STYLE_CATALOG['screentone']
    for (const p of def.params) expect(checkParamValue(p, p.default), styleParamId(p)).not.toBeNull()
    expect(def.params.filter((p) => p.primary).length).toBeGreaterThanOrEqual(4)
    const src = FILES.map((f) => readFileSync(new URL(f, import.meta.url), 'utf8')).join('\n')
    for (const p of def.params) {
      const id = styleParamId(p)
      if (p.group.startsWith('light:') || p.group === 'background' || p.group === 'outline' || id === 'shadow.type') continue
      expect(src.includes(`'${id}'`), `${id} is not read by the runtime`).toBe(true)
    }
  })
  it('defaults to a dark ground, a dark floor and no outline', () => {
    const r = resolveLookStyle(resolveLook({ style: 'screentone' }))
    expect(r.effective.outline.enabled).toBe(false)
    expect(r.values['background.floor']).toBe(true)
    expect(r.values['light:key.shadow']).toBe(true)
  })
})

describe('style screentone: patterns (CPU mirrors)', () => {
  it('the dot screen grows monotonically with coverage and is half inked at 0.5', () => {
    const area = (cov: number) => {
      let n = 0
      let ink = 0
      for (let y = 0; y < 60; y += 0.25) for (let x = 0; x < 60; x += 0.25) {
        n++
        if (spotValueCpu(x, y, 6, Math.PI / 4) > 1 - cov) ink++
      }
      return ink / n
    }
    expect(area(0.5)).toBeGreaterThan(0.46)
    expect(area(0.5)).toBeLessThan(0.54)
    expect(area(0.2)).toBeLessThan(area(0.5))
    expect(area(0.8)).toBeGreaterThan(area(0.5))
  })
  it('the band remap is exact at the extremes and 0.5 in the middle', () => {
    expect(bandCoverageCpu(0.5, 0.6)).toBeCloseTo(0.5)
    expect(bandCoverageCpu(0, 0.6)).toBe(0)
    expect(bandCoverageCpu(1, 0.6)).toBe(1)
  })
  it('stipple lives on the light side of the transition only', () => {
    expect(stippleDensityCpu(0, 1)).toBe(0)
    expect(stippleDensityCpu(0.3, 1)).toBeGreaterThan(0.8)
    expect(stippleDensityCpu(0.9, 1)).toBe(0)
  })
})

describe('style screentone: runtime', () => {
  it('restyles, updates in place and leaves nothing behind', async () => {
    const canvas = { style: {}, addEventListener() {}, removeEventListener() {} } as unknown as HTMLCanvasElement
    const scene = new Scene()
    const post = new PostPipeline(new WebGPURenderer({ canvas }), scene, new PerspectiveCamera())
    const binder = new MaterialBinder({ builtinBaseUrl: 'http://x/b/', loadTexture: async () => new Texture(), look: createLookUniforms() })
    const binding = new StyleBinding({ scene, post, lookUniforms: createLookUniforms(), backend: 'webgl2', binders: () => [binder] })
    const root = new Group()
    const mat = new MeshStandardMaterial({ color: '#e4572e' })
    const mesh = new Mesh(new BoxGeometry(1, 1, 1, 2, 2, 2), mat)
    root.add(mesh)
    root.updateMatrixWorld(true)
    binder.attach(root, 'http://x/')
    await binder.apply([])
    const baseline = scene.children.length
    const envOf = (l: ReturnType<typeof resolveLook>): StyleEnv => ({ effective: resolveLookStyle(l).effective, background: { color: '#16322f', dark: '#050d0c', auto: false } })
    const look = resolveLook({ style: 'screentone' })
    expect(binding.apply(look, envOf(look)).filter((w) => w.includes('no runtime') || w.includes('failed'))).toEqual([])
    binding.setContent({ roots: [root], groundY: -0.5, bounds: new Box3().setFromObject(root), mode: 'object' })
    expect(mesh.material).not.toBe(mat)
    const styled = mesh.material
    const next = resolveLook({ style: 'screentone', params: { 'material.mute': 0.8, 'shadow.type': 'flat' } as never })
    binding.apply(next, envOf(next))
    expect(mesh.material).toBe(styled)
    binding.apply(null, null)
    expect(mesh.material).toBe(mat)
    expect(scene.children.length).toBe(baseline)
    binder.dispose()
    binding.dispose()
  })
})
