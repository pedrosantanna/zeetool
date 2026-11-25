import { readFileSync } from 'node:fs'
import { Box3, BoxGeometry, DirectionalLight, Group, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, Texture } from 'three'
import { time as wallTime } from 'three/tsl'
import { oceanBob } from '../src/styles/runtime/ocean.js'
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

const ID = 'ocean'
const SOURCE = readFileSync(new URL('../src/styles/runtime/ocean.ts', import.meta.url), 'utf8')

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

describe('ocean style', () => {
  it('catalog: complete grouped parameters with valid defaults', () => {
    const def = getStyleDef(ID)
    expect(resolveStyleParams(def, resolveLook({ style: ID })).warnings).toEqual([])
    for (const g of ['material', 'light:key', 'light:sky', 'light:fill', 'shadow', 'background', 'post:tone', 'post:bloom']) expect(def.params.some((p) => p.group === g)).toBe(true)
  })

  it('every parameter reaches a uniform or a helper', () => {
    for (const p of getStyleDef(ID).params) {
      const id = styleParamId(p)
      const viaHelper = p.group.startsWith('light:') || ['background.color', 'background.dark'].includes(id)
      expect(viaHelper || SOURCE.includes(`'${id}'`), id).toBe(true)
    }
  })

  it('bob is a pure function of time', () => {
    const v = resolveStyleParams(getStyleDef(ID), resolveLook({ style: ID })).values
    expect(oceanBob(0, v, 2)).toBeCloseTo(0)
    expect(oceanBob(1.5, v, 2)).toBe(oceanBob(1.5, v, 2))
    expect(oceanBob(1, v, 2)).toBeCloseTo(0.025 * 2)
    expect(oceanBob(1, { ...v, 'material.bob': false }, 2)).toBe(0)
  })

  it('keeps authored materials, sits the sea at the waterline, and reads only the stage time', async () => {
    const { binder, binding, post, scene } = host()
    const root = new Group()
    const authored = new MeshStandardMaterial({ color: '#ff8800' })
    const a = new Mesh(new BoxGeometry(1, 2, 1), authored)
    a.position.y = 1
    root.add(a)
    root.updateMatrixWorld(true)
    binder.attach(root, 'http://x/')
    await binder.apply([])
    const look = resolveLook({ style: ID })
    binding.apply(look, envOf(look))
    binding.setContent({ roots: [root], groundY: 0, bounds: new Box3().setFromObject(root), mode: 'object' })
    expect(a.material).toBe(authored)
    expect(scene.children.some((o) => o instanceof DirectionalLight && o.userData.zeeStyleLight === 'key')).toBe(true)
    const water = binding.current!.ground!.getObjectByName('__zee_style_water') as Mesh
    const contacts = binding.current!.ground!.getObjectByName('__zee_ocean_contacts')!
    expect(contacts.children).toHaveLength(1)
    const material = water.material as MeshBasicNodeMaterial
    expect(nodesOf(material.colorNode, scene.backgroundNode)).toContain(post.styleFrame.time)
    expect(nodesOf(material.colorNode, scene.backgroundNode)).not.toContain(wallTime)
    // Bounds radius ≈ 1.22 → 40× → ~98 units of sea.
    expect(water.scale.x).toBeGreaterThan(90)
    binding.setTime(0)
    expect(water.position.y).toBeCloseTo(0.12 * 2)
    expect(contacts.position.y).toBeGreaterThan(water.position.y)
    binding.setTime(1)
    const y1 = water.position.y
    binding.setTime(0)
    binding.setTime(1)
    expect(water.position.y).toBe(y1)
    expect(y1).toBeCloseTo(0.12 * 2 + 0.025 * 2)
    // The sky-only reflection swaps the water material; the mirror's reflector target goes away with it.
    const sky = resolveLook({ style: ID, params: { 'material.reflection': 'sky' } })
    binding.apply(sky, envOf(sky))
    expect(water.material).not.toBe(material)
    expect(water.children).toHaveLength(0)
    binding.apply(null, null)
    expect(binding.current).toBeNull()
    expect(scene.getObjectByName('__zee_style_water')).toBeUndefined()
    expect(scene.children.filter((o) => o instanceof DirectionalLight)).toHaveLength(0)
    binding.dispose()
    binder.dispose()
  })
})
