// Shared by the style-pixel / style-retro / style-dither tests (Task 7.3).
import { readFileSync } from 'node:fs'
import { Box3, BoxGeometry, DataTexture, Group, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, Texture } from 'three'
import { WebGPURenderer } from 'three/webgpu'
import { expect } from 'vitest'
import { createStyleFrameUniforms, PostPipeline } from '../src/post/pipeline.js'
import { resolveLook } from '../src/schema/look.js'
import { createLookUniforms } from '../src/shaders/lookUniforms.js'
import { resolveLookStyle, STYLE_CATALOG } from '../src/styles/catalog.js'
import type { StyleId } from '../src/styles/ids.js'
import { checkParamValue, styleParamId } from '../src/styles/params.js'
import '../src/styles/runtime/index.js'
import type { StyleEnv } from '../src/styles/runtime/types.js'
import { MaterialBinder } from '../src/stage/materialBinding.js'
import { StyleBinding } from '../src/stage/styleBinding.js'

export function host() {
  const canvas = { style: {}, addEventListener() {}, removeEventListener() {} } as unknown as HTMLCanvasElement
  const scene = new Scene()
  const post = new PostPipeline(new WebGPURenderer({ canvas }), scene, new PerspectiveCamera())
  const binder = new MaterialBinder({ builtinBaseUrl: 'http://x/b/', loadTexture: async () => new Texture(), look: createLookUniforms() })
  const binding = new StyleBinding({ scene, post, lookUniforms: createLookUniforms(), backend: 'webgl2', binders: () => [binder] })
  return { scene, post, binder, binding }
}

export const envOf = (look: ReturnType<typeof resolveLook>): StyleEnv => {
  const eff = resolveLookStyle(look).effective
  const bg = eff.background === 'auto' ? { color: '#f4f1ed', dark: '#1a1714' } : eff.background
  return { effective: eff, background: { ...bg, auto: eff.background === 'auto' } }
}

export function content() {
  const root = new Group()
  const map = new DataTexture(new Uint8Array([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 255, 255]), 2, 2)
  const a = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ color: '#ff8800' }))
  const b = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ color: '#ffffff', map }))
  b.position.x = 1.5
  root.add(a, b)
  root.updateMatrixWorld(true)
  return { root, a, b, map }
}

/** Catalog checks shared by the three styles. */
export function checkCatalog(id: StyleId) {
  const def = STYLE_CATALOG[id]
  expect(def.params.length).toBeGreaterThan(10)
  for (const p of def.params) expect(checkParamValue(p, p.default), styleParamId(p)).not.toBeNull()
  expect(def.params.filter((p) => p.primary).length).toBeGreaterThanOrEqual(3)
  // These styles draw their own pixel-exact edges: the Stage's look outline (and its FXAA) must stay off.
  expect(def.params.some((p) => p.group === 'outline')).toBe(false)
  expect(resolveLookStyle(resolveLook({ style: id })).effective.outline.enabled).toBe(false)
  expect(def.defaults.background).not.toBe('auto')
}

/**
 * Every parameter reaches the runtime: its id is read in the runtime (or its private helpers), or it belongs to a
 * group a shared helper consumes (lights → StyleLightRig, background → StyleBackground, shadow → GroundShadow).
 */
export function checkParamsReachRuntime(id: StyleId, files: string[], handledGroups: RegExp, extra: (paramId: string) => boolean = () => false) {
  const src = files.map((f) => readFileSync(new URL(`../src/styles/runtime/${f}`, import.meta.url), 'utf8')).join('\n')
  const missing = STYLE_CATALOG[id].params.map(styleParamId).filter((pid) => !src.includes(`'${pid}'`) && !handledGroups.test(pid) && !extra(pid))
  expect(missing).toEqual([])
}

/** Applies the style, attaches content, draws a frame, switches away; checks the stage is clean. */
export async function applyAndSwitch(id: StyleId, params: Record<string, unknown> = {}) {
  const { scene, post, binder, binding } = host()
  const c = content()
  binder.attach(c.root, 'http://x/')
  await binder.apply([])
  const before = scene.children.length
  const look = resolveLook({ style: id, params: params as never })
  const warnings = binding.apply(look, envOf(look))
  expect(warnings.filter((w) => w.includes('no runtime'))).toEqual([])
  expect(binding.state.active).toBe(id)
  expect(post.hasStylePost).toBe(true)
  binding.setContent({ roots: [c.root], groundY: -0.5, bounds: new Box3().setFromObject(c.root), mode: 'object' })
  const camera = new PerspectiveCamera(30, 1, 0.1, 100)
  camera.position.set(2, 2, 6)
  camera.lookAt(0, 0, 0)
  for (const transparent of [false, true]) {
    binding.frame({ camera, keyDirection: [0.3, 0.8, 0.5], cameraAzimuth: 20, time: 0.5, transparent, width: 200, height: 200, pixelScale: 2 })
  }
  const styled = c.a.material
  expect(styled).not.toBe(c.root.children[0])
  // A parameter change is an update in place (same runtime, same materials).
  const runtime = binding.current
  const next = resolveLook({ style: id, params: { ...(params as object), 'background.color': '#123456' } as never })
  binding.apply(next, envOf(next))
  expect(binding.current).toBe(runtime)
  expect(c.a.material).toBe(styled)
  const other = resolveLook({ style: 'source' })
  binding.apply(other, envOf(other))
  expect(post.hasStylePost).toBe(false)
  expect(scene.backgroundNode).toBeNull()
  expect(binding.replacesSceneLights).toBe(false)
  binding.apply(null, null)
  expect(scene.children.length).toBe(before)
  binder.dispose()
  binding.dispose()
  return { styled }
}

export const createFrameUniformsForTest = () => createStyleFrameUniforms()
