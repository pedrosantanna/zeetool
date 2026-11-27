// Runtime tests of the duotone style: catalog defaults, every parameter reaches a uniform or a rebuild path, the
// post graph builds, passes switch structurally, and a CPU mirror of the gradient map.
import { Box3, BoxGeometry, DataTexture, HemisphereLight, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene } from 'three'
import { pass } from 'three/tsl'
import { describe, expect, it } from 'vitest'
import { createStyleFrameUniforms } from '../src/post/pipeline.js'
import { resolveLook } from '../src/schema/look.js'
import { createLookUniforms } from '../src/shaders/lookUniforms.js'
import { resolveLookStyle, STYLE_CATALOG } from '../src/styles/catalog.js'
import { resolveStyleParams, styleParamId } from '../src/styles/params.js'
import '../src/styles/runtime/index.js'
import { clayValue, gradientStops, mapPosition } from '../src/styles/runtime/duotone/math.js'
import type { DuotoneRuntime } from '../src/styles/runtime/duotone.js'
import { getStyleFactory } from '../src/styles/runtime/registry.js'
import { styleSource } from '../src/styles/runtime/shared/material.js'
import type { PostInput, StyleContext, StyleEnv } from '../src/styles/runtime/types.js'

function make() {
  const def = STYLE_CATALOG.duotone
  const look = resolveLook({ style: 'duotone' } as never)
  const values = resolveStyleParams(def, look).values
  const env: StyleEnv = { effective: resolveLookStyle(look).effective, background: { color: '#1a3646', dark: '#0d2029', auto: false } }
  const calls = { post: 0 }
  const ctx: StyleContext = {
    id: 'duotone', def, params: values, look, env, uniforms: createLookUniforms(), frame: createStyleFrameUniforms(),
    quality: 'normal', backend: 'webgl2', invalidatePost: () => void calls.post++, invalidateMaterials: () => {}, warn: () => {},
  }
  return { def, values, env, look, calls, rt: getStyleFactory('duotone')!(ctx) as DuotoneRuntime }
}

function postInput(): PostInput {
  const scenePass = pass(new Scene(), new PerspectiveCamera())
  const ids = pass(new Scene(), new PerspectiveCamera())
  return { color: scenePass.getTextureNode(), scenePass, depth: scenePass.getTextureNode('depth'), ids: ids.getTextureNode('output'), idsDepth: ids.getTextureNode('depth'), frame: createStyleFrameUniforms(), camera: scenePass.camera as PerspectiveCamera }
}

describe('duotone style', () => {
  it('has a valid catalog: outline on in the dark colour, a sun and a sky', () => {
    const { def, values } = make()
    expect(def.defaults.outline.enabled).toBe(true)
    expect(def.lights!.map((l) => l.id)).toEqual(['key', 'fill', 'sky'])
    expect(Object.keys(values).length).toBe(def.params.length)
    expect(values['post:gradient.dark']).toBe('#12303f')
    expect(values['post:gradient.light']).toBe('#efe7b6')
    make().rt.dispose()
  })

  it('builds a sun that casts shadows and a sky fill', () => {
    const { rt } = make()
    expect(rt.rig.castsShadow).toBe(true)
    expect(rt.rig.light('sky')).toBeInstanceOf(HemisphereLight)
    expect(rt.backgroundNode).toBeTruthy()
    rt.dispose()
  })

  it('uses every parameter and keeps materials per source', () => {
    const { def, rt } = make()
    const map = new DataTexture(new Uint8Array([255, 0, 0, 255]), 1, 1)
    const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ map }))
    const a = rt.materialFor(styleSource(mesh, mesh.material as MeshStandardMaterial, 0))
    expect(a).toBeTruthy()
    expect(rt.materialFor(styleSource(mesh, mesh.material as MeshStandardMaterial, 0))).toBe(a)
    rt.post!(postInput())
    const outline = new Set(['outline.on', 'outline.width', 'outline.crease', 'outline.color'])
    expect(def.params.map(styleParamId).filter((p) => !rt.uniforms.used.has(p) && !outline.has(p))).toEqual([])
    rt.dispose()
  })

  it('rebuilds the post graph only when a pass switches; disposal frees the base slab', () => {
    const { rt, values, env, look, calls } = make()
    rt.post!(postInput())
    rt.attach!({ roots: [], groundY: 0, bounds: new Box3().setFromArray([-1, 0, -1, 1, 1, 1]), mode: 'object' })
    expect(rt.base.object.visible).toBe(true)
    rt.update({ ...values, 'post:ao.on': false }, look, env)
    expect(calls.post).toBe(1)
    rt.update({ ...values, 'post:ao.on': false, 'post:gradient.contrast': 2 }, look, env)
    expect(calls.post).toBe(1)
    rt.dispose()
    expect(rt.base.object.parent).toBeNull()
  })

  it('CPU mirror: gradient map hits the stops and clay ignores albedo by default', () => {
    const dark = { r: 0.1, g: 0.2, b: 0.3 }, mid = { r: 0.4, g: 0.5, b: 0.6 }, light = { r: 0.9, g: 0.9, b: 0.7 }
    expect(gradientStops(0, dark, mid, light, 0.5)).toEqual(dark)
    expect(gradientStops(1, dark, mid, light, 0.5)).toEqual(light)
    expect(gradientStops(0.5, dark, mid, light, 0.5).g).toBeCloseTo(0.5)
    expect(mapPosition(0, 0, 1.7)).toBe(0)
    expect(mapPosition(1, 3, 1.7)).toBe(1)
    expect(clayValue(0, 0, 0.9)).toBeCloseTo(0.9)
    expect(clayValue(0, 0.15, 0.9)).toBeLessThan(0.9)
    expect(clayValue(1, 1, 0.9)).toBeCloseTo(0.9)
  })
})
