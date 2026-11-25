import { Box3, BoxGeometry, Color, Group, Mesh, MeshStandardMaterial } from 'three'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { autoDarkTone, LOOK_INK, resolveLook } from '../src/schema/look.js'
import { createLookUniforms } from '../src/shaders/lookUniforms.js'
import { createStyleFrameUniforms } from '../src/post/pipeline.js'
import { getStyleDef, resolveLookStyle, STYLE_CATALOG } from '../src/styles/catalog.js'
import { ILLUSTRATION_CANVAS, illustrationGround, illustrationSurfaceTones } from '../src/styles/catalog/illustration.js'
import { styleParamId } from '../src/styles/params.js'
import { createIllustrationStyle } from '../src/styles/runtime/illustration.js'
import { styleSource } from '../src/styles/runtime/shared/material.js'
import type { StyleEnv } from '../src/styles/runtime/types.js'

// The background table of the reference viewer (site/viewer3d.js, BGS), copied as literals: id, colour, dark tone.
const REFERENCE_BGS: [string, string, string][] = [
  ['indigo400', '#96A2FF', '#222169'],
  ['biscuit', '#F4F1ED', '#1a1714'],
  ['butter', '#FFE7A0', '#53430D'],
  ['peach', '#F9E9E4', '#663627'],
  ['pistachio', '#C9EBA2', '#384D1A'],
  ['lavender', '#DCD6F1', '#483C67'],
  ['indigo', '#3D35B8', '#222169'],
  ['dark', '#0B0C0D', '#222169'],
]
const SHADE = 0.56
const K = 0.36
const KS = 0.5
const TINT = 0.5

/** The reference's setGround + two-tone shader, with three's Color exactly as the viewer runs them (linear). */
function reference(base: string, bg: string, dark: string) {
  const bgC = new Color(bg)
  const d = new Color(dark)
  const mx = Math.max(bgC.r, bgC.g, bgC.b, 1e-4)
  const tint = new Color().setRGB(bgC.r / mx, bgC.g / mx, bgC.b / mx)
  const amb = new Color(1, 1, 1).lerp(tint, TINT)
  const b = new Color(base)
  return {
    shade: b.clone().multiplyScalar(SHADE).multiply(amb).lerp(d, K),
    shadow: bgC.clone().multiplyScalar(SHADE).multiply(amb).lerp(d, KS),
    shadowMul: amb.clone().multiplyScalar(SHADE).lerp(d, K),
    lit: b,
  }
}

const close = (a: readonly number[], c: Color, label: string) => {
  expect(a[0], `${label} r`).toBeCloseTo(c.r, 6)
  expect(a[1], `${label} g`).toBeCloseTo(c.g, 6)
  expect(a[2], `${label} b`).toBeCloseTo(c.b, 6)
}

function envFor(look = resolveLook({ style: 'illustration' })): StyleEnv {
  const eff = resolveLookStyle(look).effective
  const color = eff.background === 'auto' ? '#F4F1ED' : eff.background.color
  return { effective: eff, background: { color, dark: eff.background === 'auto' ? autoDarkTone(color) : eff.background.dark, auto: eff.background === 'auto' } }
}

function runtime(params: Record<string, unknown> = {}) {
  const look = resolveLook({ style: 'illustration', params: params as Record<string, number | string | boolean> })
  const resolved = resolveLookStyle(look)
  return createIllustrationStyle({
    id: 'illustration',
    def: getStyleDef('illustration'),
    params: resolved.values,
    look,
    env: envFor(look),
    uniforms: createLookUniforms(),
    frame: createStyleFrameUniforms(),
    quality: 'normal',
    backend: 'webgl2',
    invalidatePost: () => {},
    invalidateMaterials: () => {},
    warn: () => {},
  })
}

describe('illustration style: reference parity', () => {
  it('offers every background swatch of the reference, with its own dark tone, plus Canvas', () => {
    const swatch = STYLE_CATALOG.illustration.params.find((p) => styleParamId(p) === 'background.swatch')!
    expect(swatch.type).toBe('select')
    expect(swatch.default).toBe(ILLUSTRATION_CANVAS)
    expect(swatch.options!.map((o) => o.value)).toEqual([ILLUSTRATION_CANVAS, ...REFERENCE_BGS.map((b) => b[0])])
    for (const [id, color, dark] of REFERENCE_BGS) {
      const g = illustrationGround(id, { color: '#ffffff', dark: LOOK_INK })
      expect(g.color.toLowerCase(), id).toBe(color.toLowerCase())
      expect(g.dark.toLowerCase(), id).toBe(dark.toLowerCase())
      expect(g.swatch).toBe(true)
    }
    expect(illustrationGround(ILLUSTRATION_CANVAS, { color: '#123456', dark: '#000000' })).toEqual({ color: '#123456', dark: '#000000', swatch: false })
  })

  it('auto dark tone follows the reference rule (indigo 900 on very dark grounds, ink otherwise)', () => {
    expect(autoDarkTone('#0B0C0D')).toBe('#222169')
    expect(autoDarkTone('#F4F1ED')).toBe(LOOK_INK)
  })

  for (const [id, bg, dark] of REFERENCE_BGS) {
    it(`swatch ${id}: shade, cast shadow and ground multiply match the reference formulas`, () => {
      for (const base of ['#FFFFFF', '#FFB59E', '#7982FF', '#9BB57C', '#1a1714']) {
        const ref = reference(base, bg, dark)
        const ours = illustrationSurfaceTones(base, bg, dark)
        close(ours.lit, ref.lit, `${id} ${base} lit`)
        close(ours.shade, ref.shade, `${id} ${base} shade`)
        close(ours.shadow, ref.shadow, `${id} shadow`)
        close(ours.shadowMul, ref.shadowMul, `${id} shadowMul`)
      }
    })
  }

  it('the swatch changes shade, shadow and ambient tint (different grounds give different tones)', () => {
    const a = illustrationSurfaceTones('#FFFFFF', '#96A2FF', '#222169')
    const b = illustrationSurfaceTones('#FFFFFF', '#C9EBA2', '#384D1A')
    expect(a.shade).not.toEqual(b.shade)
    expect(a.shadow).not.toEqual(b.shadow)
    expect(a.ambient).not.toEqual(b.ambient)
    // Indigo pulls the shade of white toward blue; pistachio toward green.
    expect(a.shade[2]).toBeGreaterThan(a.shade[1])
    expect(b.shade[1]).toBeGreaterThan(b.shade[2])
  })
})

describe('illustration style: runtime', () => {
  const content = () => {
    const root = new Group()
    const box = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ color: '#ffb59e' }))
    box.position.y = 0.5
    const plate = new Mesh(new BoxGeometry(3, 0.1, 3), new MeshStandardMaterial({ color: '#e5e2de' }))
    plate.userData.ground = true
    plate.userData.noShadow = true
    root.add(box, plate)
    root.updateMatrixWorld(true)
    return { root, box, plate, content: { roots: [root], groundY: -0.05, bounds: new Box3().setFromObject(root), mode: 'object' as const } }
  }
  const flatShadowColor = (rt: ReturnType<typeof runtime>): Color => {
    let c: Color | null = null
    rt.ground!.traverse((o) => {
      if (!c && o instanceof Mesh && o.parent?.name === '__zee_look_shadow' && o.name === '' && (o.material as MeshBasicNodeMaterial).color) c = (o.material as MeshBasicNodeMaterial).color
    })
    return c!
  }

  it('paints the swatch background and derives the flat shadow from it; Canvas keeps the stage background', () => {
    const c = content()
    const canvas = runtime()
    canvas.attach!(c.content)
    expect(canvas.backgroundNode).toBeUndefined()
    const biscuit = reference('#ffffff', '#F4F1ED', LOOK_INK).shadow
    expect(flatShadowColor(canvas).r).toBeCloseTo(biscuit.r, 6)
    canvas.dispose()

    const rt = runtime({ 'background.swatch': 'indigo400' })
    rt.attach!(c.content)
    expect(rt.backgroundNode).toBeDefined()
    const indigo = reference('#ffffff', '#96A2FF', '#222169').shadow
    const got = flatShadowColor(rt)
    expect(got.r).toBeCloseTo(indigo.r, 6)
    expect(got.b).toBeCloseTo(indigo.b, 6)
    // Back to Canvas through update: the background node goes away, the shadow follows.
    const look = resolveLook({ style: 'illustration' })
    rt.update(resolveLookStyle(look).values, look, envFor(look))
    expect(rt.backgroundNode).toBeUndefined()
    expect(flatShadowColor(rt).r).toBeCloseTo(biscuit.r, 6)
    rt.dispose()
  })

  it('unlit materials for parts, a shadow-receiving material for a model ground, and a key light that keeps the scene lights', () => {
    const c = content()
    const rt = runtime()
    rt.attach!(c.content)
    const part = rt.materialFor(styleSource(c.box, c.box.material as MeshStandardMaterial))!
    const plate = rt.materialFor(styleSource(c.plate, c.plate.material as MeshStandardMaterial))!
    expect(part).toBeInstanceOf(MeshBasicNodeMaterial)
    expect(plate.userData.zeeKeyLit).toBe(true)
    expect(rt.keepSceneLights).toBe(true)
    expect(rt.lights).toHaveLength(1)
    expect(rt.lights[0]!.parent).toBe(rt.ground) // one object in the scene
    rt.dispose()
    expect(rt.ground!.parent).toBeNull()
  })
})
