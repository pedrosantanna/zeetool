import { readFileSync } from 'node:fs'
import { Box3, BoxGeometry, DataTexture, Group, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, Texture } from 'three'
import { time as wallTime } from 'three/tsl'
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

const ID = 'hologram'
const SOURCE = readFileSync(new URL('../src/styles/runtime/hologram.ts', import.meta.url), 'utf8')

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


/** Every node reachable from the given roots. */
function nodesOf(...roots: unknown[]): unknown[] {
  const out: unknown[] = []
  for (const r of roots) if (r) (r as { traverse(cb: (n: unknown) => void): void }).traverse((n) => out.push(n))
  return out
}

describe('hologram style', () => {
  it('catalog: complete grouped parameters with valid defaults', () => {
    const def = getStyleDef(ID)
    expect(resolveStyleParams(def, resolveLook({ style: ID })).warnings).toEqual([])
    for (const g of ['material', 'background', 'outline', 'post:bloom', 'post:chroma', 'post:crt']) expect(def.params.some((p) => p.group === g)).toBe(true)
    expect(def.lights).toEqual([])
    expect(def.defaults.shadow).toBe('none')
  })

  it('every parameter reaches a uniform or a helper', () => {
    for (const p of getStyleDef(ID).params) {
      const id = styleParamId(p)
      const viaHelper = p.group === 'outline' || ['background.kind', 'background.color', 'background.color2', 'background.angle', 'background.dark'].includes(id)
      expect(viaHelper || SOURCE.includes(`'${id}'`), id).toBe(true)
    }
  })

  it('is a pure function of the stage time: graphs read the stage time uniform, never the wall clock', async () => {
    const { binder, binding, post, scene } = host()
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
    const m = a.material as MeshBasicNodeMaterial
    expect(m).toBeInstanceOf(MeshBasicNodeMaterial)
    expect(m.transparent && !m.depthWrite).toBe(true)
    const nodes = nodesOf(m.colorNode, m.opacityNode, m.positionNode)
    expect(nodes).toContain(post.styleFrame.time)
    expect(nodes).not.toContain(wallTime)
    // The texture survives as glow detail.
    expect(nodesOf((b.material as MeshBasicNodeMaterial).colorNode).some((n) => (n as { value?: unknown }).value === map)).toBe(true)
    const ground = binding.current!.ground as Mesh
    expect(nodesOf((ground.material as MeshBasicNodeMaterial).colorNode)).not.toContain(wallTime)
    binding.setTime(1.5)
    expect(post.styleFrame.time.value).toBe(1.5)
    const before = scene.children.length
    binding.apply(null, null)
    expect(scene.children.length).toBe(before - 1) // the grid floor
    binding.dispose()
    binder.dispose()
  })
})
