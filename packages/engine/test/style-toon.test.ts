import { readFileSync } from 'node:fs'
import { Box3, BoxGeometry, DataTexture, DirectionalLight, Group, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, Texture } from 'three'
import { MeshBasicNodeMaterial, WebGPURenderer } from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { PostPipeline } from '../src/post/pipeline.js'
import { resolveLook } from '../src/schema/look.js'
import { createLookUniforms } from '../src/shaders/lookUniforms.js'
import { getStyleDef, resolveLookStyle } from '../src/styles/catalog.js'
import { resolveStyleParams, styleParamId } from '../src/styles/params.js'
import '../src/styles/runtime/index.js'
import type { StyleEnv } from '../src/styles/runtime/types.js'
import { MaterialBinder } from '../src/stage/materialBinding.js'
import { StyleBinding } from '../src/stage/styleBinding.js'

const ID = 'toon'
const SOURCE = readFileSync(new URL('../src/styles/runtime/toon.ts', import.meta.url), 'utf8')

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

describe('toon style', () => {
  it('catalog: complete grouped parameters with valid defaults', () => {
    const def = getStyleDef(ID)
    expect(def.params.length).toBeGreaterThan(30)
    expect(resolveStyleParams(def, resolveLook({ style: ID })).warnings).toEqual([])
    for (const g of ['material', 'light:key', 'light:rim', 'shadow', 'background', 'outline', 'post:grade']) expect(def.params.some((p) => p.group === g)).toBe(true)
    expect(def.params.filter((p) => p.primary).length).toBeGreaterThanOrEqual(5)
    expect(def.defaults.outline.enabled).toBe(true)
  })

  it('every parameter reaches a uniform or a helper (rig, background, ground, Stage outline)', () => {
    const def = getStyleDef(ID)
    for (const p of def.params) {
      const id = styleParamId(p)
      const viaHelper = p.group.startsWith('light:') || p.group === 'outline' || ['background.kind', 'background.color', 'background.color2', 'background.angle', 'background.dark', 'shadow.type', 'shadow.strength'].includes(id)
      expect(viaHelper || SOURCE.includes(`'${id}'`), id).toBe(true)
    }
  })

  it('restyles own materials keeping maps; parameter changes are uniform writes; the key casts only for soft shadows', async () => {
    const { binder, binding, scene } = host()
    const root = new Group()
    const map = new DataTexture(new Uint8Array([255, 0, 0, 255]), 1, 1)
    const a = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ color: '#ff8800' }))
    const b = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ map }))
    root.add(a, b)
    binder.attach(root, 'http://x/')
    await binder.apply([])
    const look = resolveLook({ style: ID })
    binding.apply(look, envOf(look))
    binding.setContent({ roots: [root], groundY: 0, bounds: new Box3().setFromObject(root), mode: 'object' })
    expect(a.material).toBeInstanceOf(MeshBasicNodeMaterial)
    const nodes: unknown[] = []
    ;((b.material as MeshBasicNodeMaterial).colorNode as unknown as { traverse(cb: (n: unknown) => void): void }).traverse((n) => nodes.push(n))
    expect(nodes.some((n) => (n as { value?: unknown }).value === map)).toBe(true)
    const keyLight = () => scene.children.find((o) => o instanceof DirectionalLight && o.userData.zeeStyleLight === 'key') as DirectionalLight
    expect(keyLight().castShadow).toBe(false)
    const material = a.material
    const runtime = binding.current
    const next = resolveLook({ style: ID, params: { 'material.bands': 5, 'shadow.type': 'soft' } })
    binding.apply(next, envOf(next))
    expect(binding.current).toBe(runtime)
    expect(a.material).toBe(material)
    expect(keyLight().castShadow).toBe(true)
    expect(binding.state).toMatchObject({ active: ID, background: true, post: true })
    binding.apply(null, null)
    expect(scene.children.filter((o) => o instanceof DirectionalLight)).toHaveLength(0)
    binding.dispose()
    binder.dispose()
  })
})
