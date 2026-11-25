// Shared harness of the print style tests (riso, ink, hatch): builds a runtime in Node (no GPU) with instrumented
// parameters, uniforms and frame uniforms, so tests can check that every parameter is used and that nothing reads
// the stage time (the patterns cannot shimmer between frames at a fixed camera).
import { Box3, BoxGeometry, Color, Group, Mesh, MeshStandardMaterial, PerspectiveCamera, Texture, Vector2, Vector3, Vector4 } from 'three'
import { texture } from 'three/tsl'
import { vi } from 'vitest'
import { createStyleFrameUniforms } from '../src/post/pipeline.js'
import { resolveLook } from '../src/schema/look.js'
import { createLookUniforms } from '../src/shaders/lookUniforms.js'
import { STYLE_CATALOG } from '../src/styles/catalog.js'
import type { StyleId } from '../src/styles/ids.js'
import { effectiveLook, resolveStyleParams, styleParamId, type StyleParamValues } from '../src/styles/params.js'
import { getStyleFactory } from '../src/styles/runtime/registry.js'
import '../src/styles/runtime/index.js'
import { styleSource } from '../src/styles/runtime/shared/material.js'
import { StyleUniforms } from '../src/styles/runtime/shared/uniforms.js'
import type { StyleContext, StyleFrame, StyleRuntime } from '../src/styles/runtime/types.js'

export interface Harness {
  runtime: StyleRuntime
  /** Parameter ids the runtime read (uniform lookups and CPU reads, not the blanket `StyleUniforms.write`). */
  used: Set<string>
  /** Frame uniforms the runtime read (by name). */
  frameReads: Set<string>
  /** Every uniform the runtime looked up, for snapshots. */
  uniforms: { value: unknown }[]
  values: StyleParamValues
  params(extra?: Record<string, unknown>): StyleParamValues
  env(values: StyleParamValues): StyleContext['env']
  mesh: Mesh
  frame(time: number): StyleFrame
  restore(): void
}

export function makeHarness(id: StyleId, given: Record<string, unknown> = {}): Harness {
  const def = STYLE_CATALOG[id]
  const used = new Set<string>()
  const frameReads = new Set<string>()
  const uniforms: { value: unknown }[] = []
  let writing = false
  const origFloat = StyleUniforms.prototype.float
  const origColor = StyleUniforms.prototype.color
  const origWrite = StyleUniforms.prototype.write
  const spies = [
    vi.spyOn(StyleUniforms.prototype, 'float').mockImplementation(function (this: StyleUniforms, pid: string) {
      used.add(pid)
      const node = origFloat.call(this, pid)
      uniforms.push(node as unknown as { value: unknown })
      return node
    }),
    vi.spyOn(StyleUniforms.prototype, 'color').mockImplementation(function (this: StyleUniforms, pid: string) {
      used.add(pid)
      const node = origColor.call(this, pid)
      uniforms.push(node as unknown as { value: unknown })
      return node
    }),
    vi.spyOn(StyleUniforms.prototype, 'write').mockImplementation(function (this: StyleUniforms, v: StyleParamValues) {
      writing = true
      try {
        origWrite.call(this, v)
      } finally {
        writing = false
      }
    }),
  ]
  const track = (values: StyleParamValues): StyleParamValues =>
    new Proxy(values, {
      get(t, k) {
        if (typeof k === 'string' && !writing) used.add(k)
        return (t as Record<string | symbol, unknown>)[k]
      },
    })
  const paramsOf = (extra: Record<string, unknown> = {}) => {
    const look = resolveLook({ style: id, params: { ...given, ...extra } })
    return resolveStyleParams(def, look).values
  }
  const envOf = (values: StyleParamValues): StyleContext['env'] => {
    const look = resolveLook({ style: id, params: { ...given } })
    const effective = effectiveLook(def, values, look)
    const bg = effective.background === 'auto' ? { color: '#ffffff', dark: '#000000' } : effective.background
    return { effective, background: { ...bg, auto: false } }
  }
  const values = paramsOf()
  const frameUniforms = createStyleFrameUniforms()
  const frameProxy = new Proxy(frameUniforms, {
    get(t, k) {
      if (typeof k === 'string') frameReads.add(k)
      return (t as unknown as Record<string, unknown>)[k as string]
    },
  })
  const look = resolveLook({ style: id, params: given })
  const ctx: StyleContext = {
    id,
    def,
    params: track(values),
    look,
    env: envOf(values),
    uniforms: createLookUniforms(),
    frame: frameProxy,
    quality: 'normal',
    backend: 'webgl2',
    invalidatePost() {},
    invalidateMaterials() {},
    warn() {},
  }
  const runtime = getStyleFactory(id)!(ctx)
  const root = new Group()
  const map = new Texture()
  const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ color: '#ff6a5c', map }))
  root.add(mesh)
  root.updateMatrixWorld(true)
  runtime.materialFor(styleSource(mesh, mesh.material as MeshStandardMaterial))
  runtime.materialFor(styleSource(mesh, new MeshStandardMaterial({ color: '#223388' })))
  runtime.post?.({
    color: texture(new Texture()),
    scenePass: null,
    depth: texture(new Texture()),
    get ids() {
      throw new Error('print styles do not read the id pass')
    },
    get idsDepth() {
      throw new Error('print styles do not read the id pass')
    },
    frame: frameProxy,
    camera: new PerspectiveCamera(),
  })
  runtime.attach?.({ roots: [root], groundY: 0, bounds: new Box3().setFromObject(root), mode: 'object' })
  runtime.update(track(values), look, envOf(values))
  const camera = new PerspectiveCamera()
  camera.position.set(2, 2, 5)
  camera.lookAt(0, 0.5, 0)
  camera.updateMatrixWorld()
  const frame = (time: number): StyleFrame => ({ camera, keyDirection: [-0.4, 0.75, 0.5], cameraAzimuth: 20, time, transparent: false, width: 800, height: 600, pixelScale: 1 })
  return {
    runtime,
    used,
    frameReads,
    uniforms,
    values,
    params: paramsOf,
    env: envOf,
    mesh,
    frame,
    restore: () => {
      for (const s of spies) s.mockRestore()
    },
  }
}

/** Ids every print style leaves to the Stage (outline drawing, shadow mode/strength via `env.effective`, dark tone). */
export const STAGE_OWNED = (pid: string) => pid.startsWith('outline.') || pid === 'shadow.type' || pid === 'shadow.strength' || pid === 'background.dark'

/** Comparable copy of every uniform value (colours, vectors, numbers). */
export function snapshot(list: { value: unknown }[]): string {
  return JSON.stringify(
    list.map(({ value: v }) => (v instanceof Color ? v.toArray() : v instanceof Vector2 || v instanceof Vector3 || v instanceof Vector4 ? v.toArray() : v)),
  )
}

export { styleParamId }
