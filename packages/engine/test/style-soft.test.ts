// Runtime tests of the soft lit styles (subsurface, vinyl, clay): rigs from catalog defaults, every parameter reaches a
// uniform or a rebuild path, materials keep maps and are not rebuilt by parameter changes, passes switch structurally.
import { Box3, BoxGeometry, DataTexture, DirectionalLight, HemisphereLight, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene } from 'three'
import { pass } from 'three/tsl'
import { describe, expect, it } from 'vitest'
import { createStyleFrameUniforms } from '../src/post/pipeline.js'
import { resolveLook } from '../src/schema/look.js'
import { createLookUniforms } from '../src/shaders/lookUniforms.js'
import { resolveLookStyle, STYLE_CATALOG } from '../src/styles/catalog.js'
import { lightState, resolveStyleParams, styleParamId, type StyleParamValues } from '../src/styles/params.js'
import '../src/styles/runtime/index.js'
import { getStyleFactory } from '../src/styles/runtime/registry.js'
import { styleSource } from '../src/styles/runtime/shared/material.js'
import { SoftShadingMaterial } from '../src/styles/runtime/subsurface/shading.js'
import type { SoftStyleRuntime } from '../src/styles/runtime/subsurface/softStyle.js'
import type { PostInput, StyleContext, StyleEnv } from '../src/styles/runtime/types.js'

const IDS = ['subsurface', 'vinyl', 'clay'] as const

function make(id: (typeof IDS)[number], params: Record<string, unknown> = {}) {
  const def = STYLE_CATALOG[id]
  const look = resolveLook({ style: id, params } as never)
  const values = resolveStyleParams(def, look).values
  const eff = resolveLookStyle(look).effective
  const env: StyleEnv = { effective: eff, background: { color: '#ffffff', dark: '#000000', auto: false } }
  const calls = { post: 0, materials: 0 }
  const ctx: StyleContext = {
    id,
    def,
    params: values,
    look,
    env,
    uniforms: createLookUniforms(),
    frame: createStyleFrameUniforms(),
    quality: 'normal',
    backend: 'webgl2',
    invalidatePost: () => void calls.post++,
    invalidateMaterials: () => void calls.materials++,
    warn: () => {},
  }
  const rt = getStyleFactory(id)!(ctx) as SoftStyleRuntime
  return { def, rt, values, env, look, calls, ctx }
}

function postInput(): PostInput {
  const scenePass = pass(new Scene(), new PerspectiveCamera())
  const ids = pass(new Scene(), new PerspectiveCamera())
  return {
    color: scenePass.getTextureNode(),
    scenePass,
    depth: scenePass.getTextureNode('depth'),
    ids: ids.getTextureNode('output'),
    idsDepth: ids.getTextureNode('depth'),
    frame: createStyleFrameUniforms(),
    camera: scenePass.camera as PerspectiveCamera,
  }
}

function sources() {
  const map = new DataTexture(new Uint8Array([255, 0, 0, 255]), 1, 1)
  const plain = new MeshStandardMaterial({ color: '#ff8800' })
  const textured = new MeshStandardMaterial({ color: '#ffffff', map })
  const mesh = new Mesh(new BoxGeometry(), [plain, textured])
  return { map, mesh, plain: styleSource(mesh, plain, 0), outfit: styleSource(mesh, textured, 1) }
}

describe.each(IDS)('%s style', (id) => {
  it('registers a runtime whose light rig matches the catalog defaults', () => {
    const { def, rt, values } = make(id)
    expect(def.lights!.length).toBeGreaterThanOrEqual(3)
    for (const spec of def.lights!) {
      const light = rt.rig.light(spec.id)!
      const s = lightState(spec, values)
      expect(light, spec.id).toBeDefined()
      expect(light.intensity).toBe(spec.intensity)
      expect(light.visible).toBe(true)
      if (spec.kind === 'hemisphere') expect(light).toBeInstanceOf(HemisphereLight)
      else {
        expect(light).toBeInstanceOf(DirectionalLight)
        expect(light.castShadow).toBe(s.shadow)
      }
    }
    // The key is a soft shadow-casting light, and the rig feeds the soft shadow catcher.
    expect(def.lights!.find((l) => l.id === 'key')!.kind).toBe('soft')
    expect(rt.rig.castsShadow).toBe(true)
    expect(rt.groundShadow.currentMode).toBe('soft')
    expect(rt.backgroundNode).toBeTruthy()
    rt.dispose()
  })

  it('uses every parameter (uniform, rig, background, ground or rebuild switch)', () => {
    const { def, rt, values } = make(id)
    const s = sources()
    rt.materialFor(s.plain)
    rt.materialFor(s.outfit)
    rt.post!(postInput())
    const outline = new Set(['outline.on', 'outline.width', 'outline.crease', 'outline.color']) // drawn by the Stage
    const unused = def.params.map(styleParamId).filter((p) => !rt.uniforms.used.has(p) && !outline.has(p))
    expect(unused).toEqual([])
    expect(Object.keys(values).length).toBe(def.params.length)
    rt.dispose()
  })

  it('keeps maps, shares materials per source and never rebuilds them on parameter changes', () => {
    const { rt, env, look, calls } = make(id)
    const s = sources()
    const a = rt.materialFor(s.plain) as SoftShadingMaterial
    const b = rt.materialFor(s.outfit) as SoftShadingMaterial
    expect(a).toBeInstanceOf(SoftShadingMaterial)
    expect(rt.materialFor(s.plain)).toBe(a)
    const nodes: unknown[] = []
    ;(b.colorNode as unknown as { traverse(cb: (n: unknown) => void): void }).traverse((n) => nodes.push(n))
    expect(nodes.some((n) => (n as { value?: unknown }).value === s.map)).toBe(true)
    const next: StyleParamValues = { ...make(id).values, 'material.roughness': 0.1, 'light:key.intensity': 7 }
    rt.update(next, look, env)
    expect(rt.materialFor(s.plain)).toBe(a)
    expect(rt.rig.light('key')!.intensity).toBe(7)
    expect(rt.uniforms.float('material.roughness').value).toBeCloseTo(0.1)
    expect(calls.materials).toBe(0)
    expect(calls.post).toBe(0)
    rt.dispose()
  })

  it('switching a post pass or the quality rebuilds the post graph; disposal frees everything', () => {
    const { rt, values, env, look, calls } = make(id)
    rt.post!(postInput())
    rt.attach!({ roots: [], groundY: 0, bounds: new Box3().setFromArray([-1, 0, -1, 1, 1, 1]), mode: 'object' })
    const pass = id === 'clay' ? 'post:ao.on' : 'post:bloom.on'
    rt.update({ ...values, [pass]: !values[pass] }, look, env)
    expect(calls.post).toBe(1)
    rt.update({ ...values, [pass]: !values[pass] }, look, env)
    expect(calls.post).toBe(1)
    rt.update(values, look, env)
    expect(calls.post).toBe(2)
    rt.dispose()
    expect(rt.lights).toHaveLength(0)
    expect(rt.ground!.parent).toBeNull()
  })
})

describe('vinyl specifics', () => {
  it('bounce light follows the background gradient', () => {
    const { rt, values, env, look } = make('vinyl')
    rt.update({ ...values, 'background.color': '#00ff00', 'background.color2': '#0000ff' }, look, env)
    const sky = rt.rig.light('bounce') as HemisphereLight
    expect(sky.groundColor.getHexString()).toBe('0000ff')
    expect(sky.color.g).toBeGreaterThan(sky.color.r)
    rt.dispose()
  })

  it('outfit slots get their own (weave) material; draft quality drops depth of field', () => {
    const { rt, calls } = make('vinyl')
    const s = sources()
    const plainOutfit = styleSource(s.mesh, s.plain, 1)
    expect(rt.materialFor(plainOutfit)).not.toBe(rt.materialFor(s.plain))
    rt.post!(postInput())
    rt.setQuality('low')
    expect(calls.post).toBe(1)
    rt.dispose()
  })
})
