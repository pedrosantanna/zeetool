import { Box3, BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three'
import { describe, expect, it } from 'vitest'
import { hexToLinear } from '../src/lighting/illustration.js'
import { createStyleFrameUniforms } from '../src/post/pipeline.js'
import { resolveLook } from '../src/schema/look.js'
import { createLookUniforms } from '../src/shaders/lookUniforms.js'
import { getStyleDef, resolveLookStyle, STYLE_CATALOG } from '../src/styles/catalog.js'
import { LINEART_INK, LINEART_PAPER } from '../src/styles/catalog/lineart.js'
import { styleParamId } from '../src/styles/params.js'
import { createLineartStyle, lineartTones } from '../src/styles/runtime/lineart.js'
import { silhouetteRadius } from '../src/styles/runtime/lineart/silhouette.js'
import { styleSource } from '../src/styles/runtime/shared/material.js'
import type { StyleEnv } from '../src/styles/runtime/types.js'

const toSrgb = (c: number) => Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055))

function make(params: Record<string, number | string | boolean> = {}) {
  const look = resolveLook({ style: 'lineart', params })
  const r = resolveLookStyle(look)
  const bg = r.effective.background === 'auto' ? { color: '#ffffff', dark: '#000000' } : r.effective.background
  const env: StyleEnv = { effective: r.effective, background: { ...bg, auto: false } }
  const rt = createLineartStyle({
    id: 'lineart',
    def: getStyleDef('lineart'),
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
  return { rt, values: r.values, env, look }
}

describe('lineart style', () => {
  it('catalog: blue ink, paper background, heavier silhouette, flat-colour switch, every group present', () => {
    const def = STYLE_CATALOG.lineart
    const ids = def.params.map(styleParamId)
    for (const id of ['material.flat', 'material.fill', 'material.shadeFaces', 'light:key.azimuth', 'light:key.elevation', 'light:key.shadow', 'shadow.type', 'shadow.strength', 'background.color', 'outline.color', 'outline.width', 'outline.silhouette']) expect(ids, id).toContain(id)
    const values = resolveLookStyle(resolveLook({ style: 'lineart' })).values
    expect(String(values['outline.color']).toUpperCase()).toBe(LINEART_INK)
    expect(values['outline.silhouette'] as number).toBeGreaterThan(values['outline.width'] as number)
    const eff = resolveLookStyle(resolveLook({ style: 'lineart' })).effective
    expect(eff.background).toEqual({ color: LINEART_PAPER, dark: expect.any(String) })
    expect(eff.outline.color.toUpperCase()).toBe(LINEART_INK)
  })

  it('the cast shadow is a pale tint of the ink on the paper (reference #CEDAFF on #F7FBFF)', () => {
    const { values } = make()
    const t = lineartTones(values, { color: LINEART_PAPER, dark: '#1a1714' })
    const rgb = t.shadow.map(toSrgb)
    const ref = [0xce, 0xda, 0xff]
    rgb.forEach((c, i) => expect(Math.abs(c - ref[i]!), `channel ${i}: ${rgb}`).toBeLessThanOrEqual(8))
    // A different ink gives a shadow of its hue.
    const red = lineartTones({ ...values, 'outline.color': '#D82B2B' }, { color: LINEART_PAPER, dark: '#1a1714' })
    expect(red.shadow[0]).toBeGreaterThan(red.shadow[2])
  })

  it('flat colour: the shadow pulls toward the dark tone (reference dark maroon on red)', () => {
    const { values } = make({ 'material.flat': true })
    const t = lineartTones(values, { color: '#FE5946', dark: '#2A1E1E' })
    const rgb = t.shadow.map(toSrgb)
    const ref = [0x52, 0x23, 0x2e]
    rgb.forEach((c, i) => expect(Math.abs(c - ref[i]!), `channel ${i}: ${rgb}`).toBeLessThanOrEqual(24))
    expect(t.ambient[0]).toBeCloseTo(1, 5)
    expect(t.dark).toEqual(hexToLinear('#2A1E1E'))
  })

  it('parameters are uniforms: switching flat colour or the ink keeps the materials', () => {
    const { rt, look, env } = make()
    const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ color: '#ff0000' }))
    const m = rt.materialFor(styleSource(mesh, mesh.material as MeshStandardMaterial))
    const next = resolveLookStyle(resolveLook({ style: 'lineart', params: { 'material.flat': true, 'outline.color': '#000000' } })).values
    rt.update(next, look, env)
    expect(rt.materialFor(styleSource(mesh, mesh.material as MeshStandardMaterial))).toBe(m)
    expect(rt.post).toBeTypeOf('function')
    rt.dispose()
  })

  it('silhouette width is in output px: the same at 1x and in a 4x supersampled render', () => {
    expect(silhouetteRadius(2.4, 1)).toEqual({ half: 1.2, radius: 2 })
    expect(silhouetteRadius(2.4, 4).half).toBeCloseTo(4.8, 6)
    expect(silhouetteRadius(2.4, 4).radius).toBe(5)
    expect(silhouetteRadius(0, 2).half).toBe(0)
  })

  it('self-shadow light sits under the ground group and is removed on dispose', () => {
    const { rt } = make()
    const root = new Group()
    root.add(new Mesh(new BoxGeometry(), new MeshStandardMaterial()))
    rt.attach!({ roots: [root], groundY: -0.5, bounds: new Box3().setFromObject(root), mode: 'object' })
    expect(rt.lights[0]!.parent).toBe(rt.ground)
    expect((rt.lights[0] as unknown as { castShadow: boolean }).castShadow).toBe(true)
    rt.dispose()
    expect(rt.ground!.parent).toBeNull()
    expect(rt.lights[0]!.parent).toBeNull()
  })
})
