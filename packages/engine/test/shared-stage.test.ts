// Shared stage plumbing of the styles: the helper-mesh predicate, the material cache order, the style environment
// override and the illustration swatch in the effective look. Node only; GPU behaviour is checked with the sheets.
import { BoxGeometry, DoubleSide, FrontSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, Scene, Texture } from 'three'
import { MeshBasicNodeMaterial, WebGPURenderer } from 'three/webgpu'
import { beforeAll, describe, expect, it } from 'vitest'
import { exportRoot } from '../src/export/exportObject.js'
import { assignOutlineIds } from '../src/post/outline.js'
import { PostPipeline } from '../src/post/pipeline.js'
import { illustrationBackground } from '../src/model/palette.js'
import { resolveLook } from '../src/schema/look.js'
import { createLookUniforms } from '../src/shaders/lookUniforms.js'
import { resolveLookStyle } from '../src/styles/catalog.js'
import '../src/styles/runtime/index.js'
import { registerStyle } from '../src/styles/runtime/registry.js'
import { styleSource, StyleMaterialCache } from '../src/styles/runtime/shared/material.js'
import type { StyleEnv, StyleRuntime } from '../src/styles/runtime/types.js'
import { isZeeHelper, MaterialBinder } from '../src/stage/materialBinding.js'
import { StyleBinding } from '../src/stage/styleBinding.js'

beforeAll(() => {
  if (typeof (globalThis as { FileReader?: unknown }).FileReader === 'undefined') {
    class NodeFileReader {
      result: ArrayBuffer | string | null = null
      onloadend: (() => void) | null = null
      readAsArrayBuffer(blob: Blob): void {
        void blob.arrayBuffer().then((b) => {
          this.result = b
          this.onloadend?.()
        })
      }
      readAsDataURL(blob: Blob): void {
        void blob.arrayBuffer().then((b) => {
          this.result = `data:${blob.type};base64,${Buffer.from(b).toString('base64')}`
          this.onloadend?.()
        })
      }
    }
    ;(globalThis as { FileReader?: unknown }).FileReader = NodeFileReader
  }
})

describe('isZeeHelper', () => {
  it('is true for toon shells, style extras and tagged objects only', () => {
    const named = (name: string) => Object.assign(new Mesh(), { name })
    expect(isZeeHelper(named('__zee_shell'))).toBe(true)
    expect(isZeeHelper(named('__zee_style_extra'))).toBe(true)
    const tagged = new Mesh()
    tagged.userData.zeeHelper = true
    expect(isZeeHelper(tagged)).toBe(true)
    expect(isZeeHelper(named('body'))).toBe(false)
    expect(isZeeHelper(new Mesh())).toBe(false)
    const flagOff = new Mesh()
    flagOff.userData.zeeHelper = false
    expect(isZeeHelper(flagOff)).toBe(false)
  })

  it('outline ids skip helpers', () => {
    const root = new Group()
    const body = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
    const extra = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
    extra.name = '__zee_style_extra'
    body.add(extra)
    root.add(body)
    expect(assignOutlineIds([root])).toBe(1)
    expect(typeof body.userData.zeeOutlineId).toBe('number')
    expect(extra.userData.zeeOutlineId).toBeUndefined()
  })

  it('the exporter drops style extras', async () => {
    const root = new Group()
    const body = new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial())
    body.name = 'body'
    const extra = new Mesh(new BoxGeometry(1.1, 1.1, 1.1), new MeshBasicMaterial())
    extra.name = '__zee_style_extra'
    body.add(extra)
    root.add(body)
    const { blob } = await exportRoot(root, 'gltf', { optimize: 'none' })
    const json = JSON.parse(await blob.text())
    expect(json.meshes).toHaveLength(1)
    expect(json.nodes.some((n: { name?: string }) => n.name === '__zee_style_extra')).toBe(false)
    expect(body.children).toContain(extra) // the live scene is untouched
  })
})

describe('StyleMaterialCache order', () => {
  const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ side: FrontSide }))
  const src = () => styleSource(mesh, mesh.material as MeshStandardMaterial)

  it('a state the build sets wins over the source; the rest follows the source', () => {
    const cache = new StyleMaterialCache((s) => {
      const m = new MeshBasicNodeMaterial()
      m.side = DoubleSide
      m.depthWrite = false
      return m
    })
    const source = src()
    source.opacity = 0.4
    source.transparent = true
    const m = cache.get(source)
    expect(m.side).toBe(DoubleSide)
    expect(m.depthWrite).toBe(false)
    expect(m.transparent).toBe(true)
    expect(m.opacity).toBeCloseTo(0.4)
    cache.clear()
  })

  it('a build that leaves the defaults takes the source state', () => {
    const cache = new StyleMaterialCache(() => new MeshBasicNodeMaterial())
    const authored = new MeshStandardMaterial({ side: DoubleSide, alphaTest: 0.3 })
    authored.name = 'leaf'
    const m = cache.get(styleSource(new Mesh(new BoxGeometry(), authored), authored))
    expect(m.side).toBe(DoubleSide)
    expect(m.alphaTest).toBeCloseTo(0.3)
    expect(m.name).toBe('leaf')
    cache.clear()
  })
})

describe('style environment', () => {
  function host() {
    const canvas = { style: {}, addEventListener() {}, removeEventListener() {} } as unknown as HTMLCanvasElement
    const scene = new Scene()
    const post = new PostPipeline(new WebGPURenderer({ canvas }), scene, new PerspectiveCamera())
    const binder = new MaterialBinder({ builtinBaseUrl: 'http://x/b/', loadTexture: async () => new Texture(), look: createLookUniforms() })
    const binding = new StyleBinding({ scene, post, lookUniforms: createLookUniforms(), backend: 'webgl2', binders: () => [binder] })
    return { scene, binding }
  }
  const envOf = (look: ReturnType<typeof resolveLook>): StyleEnv => {
    const eff = resolveLookStyle(look).effective
    return { effective: eff, background: { color: '#f4f1ed', dark: '#1a1714', auto: eff.background === 'auto' } }
  }
  const runtime = (environment?: () => Texture | null | undefined): StyleRuntime => ({
    materialFor: () => null,
    lights: [],
    ...(environment ? { environment } : {}),
    update: () => {},
    setTime: () => {},
    setQuality: () => {},
    dispose: () => {},
  })

  it('null clears scene.environment while the style is active and the scene environment comes back on switching', () => {
    const { scene, binding } = host()
    const sceneEnv = new Texture()
    binding.setSceneEnvironment(sceneEnv)
    expect(scene.environment).toBe(sceneEnv)
    registerStyle('wire', () => runtime(() => null))
    const look = resolveLook({ style: 'wire' })
    binding.apply(look, envOf(look))
    expect(scene.environment).toBeNull()
    // A scene file environment change while the style is active still respects the style.
    const next = new Texture()
    binding.setSceneEnvironment(next)
    expect(scene.environment).toBeNull()
    // Switching to a style without an opinion restores it.
    registerStyle('ink', () => runtime())
    const other = resolveLook({ style: 'ink' })
    binding.apply(other, envOf(other))
    expect(scene.environment).toBe(next)
    // Back to the overriding style, then remove the style altogether.
    binding.apply(look, envOf(look))
    expect(scene.environment).toBeNull()
    binding.apply(null, null)
    expect(scene.environment).toBe(next)
  })

  it('a texture replaces the scene environment; disposing restores it', () => {
    const { scene, binding } = host()
    const sceneEnv = new Texture()
    const own = new Texture()
    binding.setSceneEnvironment(sceneEnv)
    registerStyle('wire', () => runtime(() => own))
    const look = resolveLook({ style: 'wire' })
    binding.apply(look, envOf(look))
    expect(scene.environment).toBe(own)
    binding.dispose()
    expect(scene.environment).toBe(sceneEnv)
  })

  it('the soft styles (subsurface, vinyl, clay) switch the environment off', async () => {
    const { scene, binding } = host()
    binding.setSceneEnvironment(new Texture())
    const look = resolveLook({ style: 'subsurface' })
    binding.apply(look, envOf(look))
    expect(scene.environment).toBeNull()
  })
})

describe('effectiveLook swatch', () => {
  it('a swatch becomes the effective background colour and dark tone', () => {
    const swatch = illustrationBackground('indigo')!
    const eff = resolveLookStyle(resolveLook({ style: 'illustration', params: { 'background.swatch': 'indigo' } })).effective
    expect(eff.background).toEqual({ color: swatch.color, dark: swatch.dark })
  })

  it('canvas (the default) keeps the automatic background', () => {
    expect(resolveLookStyle(resolveLook({ style: 'illustration' })).effective.background).toBe('auto')
    expect(resolveLookStyle(resolveLook({ style: 'illustration', params: { 'background.swatch': 'canvas' } })).effective.background).toBe('auto')
  })

  it('canvas still follows an explicit colour, and a swatch wins over it', () => {
    const colored = resolveLookStyle(resolveLook({ style: 'illustration', params: { 'background.color': '#112233', 'background.swatch': 'canvas' } })).effective.background
    expect(colored).toMatchObject({ color: '#112233' })
    const both = resolveLookStyle(resolveLook({ style: 'illustration', params: { 'background.color': '#112233', 'background.swatch': 'biscuit' } })).effective.background
    expect(both).toEqual(illustrationBackground('biscuit'))
  })
})
