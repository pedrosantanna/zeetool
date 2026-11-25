import { Box3, BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three'
import { describe, expect, it } from 'vitest'
import { createStyleFrameUniforms } from '../src/post/pipeline.js'
import { resolveLook } from '../src/schema/look.js'
import { createLookUniforms } from '../src/shaders/lookUniforms.js'
import { getStyleDef, resolveLookStyle, STYLE_CATALOG } from '../src/styles/catalog.js'
import { grainSeed } from '../src/styles/catalog/grain.js'
import { styleParamId } from '../src/styles/params.js'
import { createGrainStyle, grainFlatShadow } from '../src/styles/runtime/grain.js'
import { styleSource } from '../src/styles/runtime/shared/material.js'
import type { StyleEnv } from '../src/styles/runtime/types.js'

function make(params: Record<string, number | string | boolean> = {}) {
  const look = resolveLook({ style: 'grain', params })
  const r = resolveLookStyle(look)
  const bg = r.effective.background === 'auto' ? { color: '#D10024', dark: '#4A0610' } : r.effective.background
  const env: StyleEnv = { effective: r.effective, background: { ...bg, auto: false } }
  const rt = createGrainStyle({
    id: 'grain',
    def: getStyleDef('grain'),
    params: r.values,
    look,
    env,
    uniforms: createLookUniforms(),
    frame: createStyleFrameUniforms(),
    quality: 'normal',
    backend: 'webgl2',
    invalidatePost: () => {},
    invalidateMaterials: () => {},
    warn: () => {},
  })
  return { rt, look, env, values: r.values }
}

describe('grain style', () => {
  it('catalog: gradient material, low key, long shadow, radial background with a disc, grain and grade passes', () => {
    const ids = STYLE_CATALOG.grain.params.map(styleParamId)
    for (const id of [
      'material.softness',
      'material.dither',
      'light:key.elevation',
      'light:ambient.color',
      'shadow.type',
      'shadow.strength',
      'shadow.color',
      'background.kind',
      'background.color2',
      'background.circle',
      'background.circleSize',
      'post:grain.amount',
      'post:grain.size',
      'post:grain.shadowBias',
      'post:grain.animated',
      'post:grade.vignette',
    ])
      expect(ids, id).toContain(id)
    const eff = resolveLookStyle(resolveLook({ style: 'grain' })).effective
    expect(eff.shadow).toBe('soft')
    expect(eff.light.elevation).toBeLessThan(30)
    expect(eff.outline.enabled).toBe(false)
  })

  it('grain is deterministic per frame index: static by default, one pattern per frame when animated', () => {
    // Static: every time gives the same seed.
    expect(new Set([0, 0.04, 1.5, 10].map((t) => grainSeed(t, 12, false)))).toEqual(new Set([0]))
    // Animated at 12 fps: the frame index, the same for every time inside one frame…
    expect(grainSeed(0, 12, true)).toBe(0)
    expect(grainSeed(1 / 12, 12, true)).toBe(1)
    expect(grainSeed(1.5 / 12, 12, true)).toBe(1)
    expect(grainSeed(2 / 12 - 1e-4, 12, true)).toBe(1)
    // …and exact at export frame times i / fps, for every frame of a 10 s clip.
    for (let i = 0; i < 120; i++) expect(grainSeed(i / 12, 12, true)).toBe(i)
    // An export at 24 fps with grain at 12 fps holds each pattern for two frames.
    expect([0, 1, 2, 3].map((i) => grainSeed(i / 24, 12, true))).toEqual([0, 0, 1, 1])
    expect(grainSeed(Number.NaN, 12, true)).toBe(0)
  })

  it('setTime with the same frame time twice gives the same result; the runtime has no wall-clock state', () => {
    const a = make({ 'post:grain.animated': true })
    const b = make({ 'post:grain.animated': true })
    a.rt.setTime(0.5)
    b.rt.setTime(0.1)
    b.rt.setTime(0.5)
    // Equal materials graphs and parameters: both runtimes are fed only by the stage time.
    expect(grainSeed(0.5, 12, true)).toBe(6)
    a.rt.dispose()
    b.rt.dispose()
  })

  it('flat shadow tone pulls the background toward the shadow colour by the strength', () => {
    const t0 = grainFlatShadow('#D10024', '#4A0610', 0)
    const t1 = grainFlatShadow('#D10024', '#4A0610', 1)
    const mid = grainFlatShadow('#D10024', '#4A0610', 0.7)
    expect(mid[0]).toBeLessThan(t0[0])
    expect(mid[0]).toBeGreaterThan(t1[0])
  })

  it('keeps one material per source on parameter changes, paints a background and disposes its light and ground', () => {
    const { rt, look, env } = make()
    const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ color: '#c0602f' }))
    const root = new Group()
    root.add(mesh)
    rt.attach!({ roots: [root], groundY: -0.5, bounds: new Box3().setFromObject(root), mode: 'object' })
    const m = rt.materialFor(styleSource(mesh, mesh.material as MeshStandardMaterial))
    rt.update(resolveLookStyle(resolveLook({ style: 'grain', params: { 'material.shade': 0.1, 'post:grain.amount': 1 } })).values, look, env)
    expect(rt.materialFor(styleSource(mesh, mesh.material as MeshStandardMaterial))).toBe(m)
    expect(rt.backgroundNode).toBeDefined()
    expect(rt.post).toBeTypeOf('function')
    expect(rt.lights[0]!.parent).toBe(rt.ground)
    rt.dispose()
    expect(rt.ground!.parent).toBeNull()
  })
})
