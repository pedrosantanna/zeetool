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
