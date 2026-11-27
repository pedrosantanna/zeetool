import { Box3, BoxGeometry, Group, Mesh, MeshStandardMaterial, SkinnedMesh } from 'three'
import { describe, expect, it } from 'vitest'
import { createStyleFrameUniforms } from '../src/post/pipeline.js'
import { resolveLook } from '../src/schema/look.js'
import { createLookUniforms } from '../src/shaders/lookUniforms.js'
import { getStyleDef, resolveLookStyle, STYLE_CATALOG } from '../src/styles/catalog.js'
import { styleParamId } from '../src/styles/params.js'
import { hueStep, linearToOklab, oklabToLinear, rampCoordinate, rampShift, rampWeights, type Rgb } from '../src/styles/runtime/gradient/color.js'
import { blobFootprint } from '../src/styles/runtime/gradient/blobs.js'
import { objectRampOf, type ObjectRampData } from '../src/styles/runtime/gradient/surface.js'
import { Vector3 } from 'three'
import { createGradientStyle } from '../src/styles/runtime/gradient.js'
import { styleSource } from '../src/styles/runtime/shared/material.js'
import { StyleUniforms } from '../src/styles/runtime/shared/uniforms.js'
import type { StyleEnv } from '../src/styles/runtime/types.js'

function make(params: Record<string, number | string | boolean> = {}) {
  const look = resolveLook({ style: 'gradient', params })
  const r = resolveLookStyle(look)
  const bg = r.effective.background === 'auto' ? { color: '#7a4d3a', dark: '#3a2118' } : r.effective.background
  const env: StyleEnv = { effective: r.effective, background: { ...bg, auto: false } }
  const rt = createGradientStyle({
    id: 'gradient',
    def: getStyleDef('gradient'),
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
  return { rt, look, env }
}

const ENDS = { topShift: 28, bottomShift: 32, warmHue: 70, coolHue: 300, topLight: 0.12, bottomLight: 0.13, topChroma: 1.2, bottomChroma: 1.25, midpoint: 0.5 }
const hueOf = (rgb: Rgb) => {
  const [, a, b] = linearToOklab(rgb)
  return (Math.atan2(b, a) * 180) / Math.PI
}
const wrapDeg = (d: number) => ((d + 540) % 360) - 180

describe('gradient colour maths (CPU mirror of the TSL ramp)', () => {
  it('OKLab round-trips', () => {
    for (const c of [[0.8, 0.2, 0.1], [0.05, 0.4, 0.9], [0.5, 0.5, 0.5]] as Rgb[]) {
      const back = oklabToLinear(linearToOklab(c))
      c.forEach((v, i) => expect(back[i]).toBeCloseTo(v, 4))
    }
  })

  it('the hue step moves toward the target, never past it, and is zero on the target and the opposite hue', () => {
    const amt = (60 * Math.PI) / 180
    expect(hueStep(1, 1, amt)).toBeCloseTo(0, 9)
    expect(hueStep(0, Math.PI, amt)).toBeCloseTo(0, 6)
    const near = hueStep(0, 0.1, amt)
    expect(near).toBeGreaterThan(0)
    expect(near).toBeLessThanOrEqual(0.1 + 1e-9)
    expect(hueStep(0.1, 0, amt)).toBeLessThan(0)
    // Continuous across the +/-pi wrap of the delta.
    expect(Math.abs(hueStep(0, Math.PI - 1e-3, amt) - hueStep(0, -Math.PI + 1e-3, amt))).toBeLessThan(0.01)
  })

  it('ramp weights: the authored colour at the midpoint, full ends, monotone', () => {
    expect(rampWeights(0.5, 0.5)).toEqual({ top: 0, bottom: 0 })
    expect(rampWeights(1, 0.5).top).toBe(1)
    expect(rampWeights(0, 0.5).bottom).toBe(1)
    expect(rampWeights(0.8, 0.5).top).toBeGreaterThan(rampWeights(0.6, 0.5).top)
  })

  it('orange goes toward magenta, cyan toward violet, green toward teal going down; lighter on top, darker below', () => {
    const orange: Rgb = [0.9, 0.25, 0.03]
    const cyan: Rgb = [0.03, 0.55, 0.8]
    const green: Rgb = [0.1, 0.6, 0.1]
    const bottom = (c: Rgb) => wrapDeg(hueOf(rampShift(c, 0, ENDS)) - hueOf(c))
    expect(bottom(orange)).toBeLessThan(-20) // toward red / magenta
    expect(bottom(cyan)).toBeGreaterThan(20) // toward blue / violet
    expect(bottom(green)).toBeGreaterThan(10) // toward teal
    // At the top the hue moves toward the warm hue (yellow-green greens turn yellower).
    expect(wrapDeg(hueOf(rampShift(green, 1, ENDS)) - hueOf(green))).toBeLessThan(-5)
    for (const c of [orange, cyan, green]) {
      expect(linearToOklab(rampShift(c, 1, ENDS))[0]).toBeGreaterThan(linearToOklab(c)[0])
      expect(linearToOklab(rampShift(c, 0, ENDS))[0]).toBeLessThan(linearToOklab(c)[0])
      // The middle is the authored colour.
      const mid = rampShift(c, 0.5, ENDS)
      c.forEach((v, i) => expect(mid[i]).toBeCloseTo(v, 4))
    }
  })

  it('keeps chroma: a saturated colour is not greyed out at either end', () => {
    const c: Rgb = [0.1, 0.6, 0.1]
    const chroma = (x: Rgb) => Math.hypot(linearToOklab(x)[1], linearToOklab(x)[2])
    expect(chroma(rampShift(c, 1, ENDS))).toBeGreaterThan(chroma(c) * 0.7)
    expect(chroma(rampShift(c, 0, ENDS))).toBeGreaterThan(chroma(c) * 0.7)
  })

  it('ramp coordinate: clamped, gamma-shaped', () => {
    expect(rampCoordinate(-1, 0, 2, 1)).toBe(0)
    expect(rampCoordinate(3, 0, 2, 1)).toBe(1)
    expect(rampCoordinate(1, 0, 2, 1)).toBeCloseTo(0.5)
    expect(rampCoordinate(1, 0, 2, 2)).toBeCloseTo(0.25)
  })
})

describe('gradient object ramp', () => {
  it('projects the mesh bounds on the world up axis (rotated parts, skinned meshes)', () => {
    const data: ObjectRampData = { axis: new Vector3(), min: 0, inv: 1 }
    const m = new Mesh(new BoxGeometry(1, 2, 1))
    m.position.y = 5
    m.updateMatrixWorld(true)
    objectRampOf(m, data)
    // local y runs over [-1, 1] and maps to 0..1
    expect(data.axis.y).toBeCloseTo(1)
    expect((-1 - data.min) * data.inv).toBeCloseTo(0)
    expect((1 - data.min) * data.inv).toBeCloseTo(1)
    // lying on its side: the world up axis is the local x axis, whose extent is 1
    m.rotation.z = Math.PI / 2
    m.updateMatrixWorld(true)
    objectRampOf(m, data)
    expect(Math.abs(data.axis.x)).toBeCloseTo(1)
    expect(data.inv).toBeCloseTo(1)
    const s = new SkinnedMesh(new BoxGeometry(1, 2, 1))
    s.rotation.z = 1
    s.updateMatrixWorld(true)
    objectRampOf(s, data)
    expect(data.axis.toArray()).toEqual([0, 1, 0])
  })

  it('blob footprint follows the root bounds, with a minimum from the height', () => {
    const fp = blobFootprint(new Box3(new Vector3(1, 0, 2), new Vector3(3, 1, 2.2)), 1)
    expect(fp.cx).toBeCloseTo(2)
    expect(fp.rx).toBeCloseTo(1)
    expect(fp.rz).toBeGreaterThan(0.1)
    expect(blobFootprint(new Box3(new Vector3(1, 0, 2), new Vector3(3, 1, 2.2)), 2).rx).toBeCloseTo(2)
  })
})

describe('gradient style', () => {
  it('catalog: surface ramp, top light, bounce, blob shadow, brown floor and background, no outline', () => {
    const ids = STYLE_CATALOG.gradient.params.map(styleParamId)
    for (const id of ['material.rampSpace', 'material.rampSpan', 'material.topShift', 'material.bottomShift', 'material.warmHue', 'material.coolHue', 'material.topLight', 'material.bottomLight', 'material.shade', 'material.bounce', 'light:key.elevation', 'shadow.type', 'shadow.size', 'shadow.softness', 'background.color', 'background.floor', 'background.floorColor', 'outline.on'])
      expect(ids, id).toContain(id)
    const look = resolveLook({ style: 'gradient' })
    const r = resolveLookStyle(look)
    expect(r.effective.outline.enabled).toBe(false)
    expect(r.effective.shadow).toBe('contact')
    expect(r.values['background.floorColor']).toBe('#7a4d3a')
    expect(STYLE_CATALOG.gradient.params.filter((p) => p.primary).length).toBeGreaterThanOrEqual(4)
  })

  it('every parameter reaches a uniform', () => {
    const u = new StyleUniforms(STYLE_CATALOG.gradient.params, {})
    for (const p of STYLE_CATALOG.gradient.params) expect(u.has(styleParamId(p))).toBe(true)
  })

  it('keeps one material per source, one blob per root, switches shadow modes and disposes', () => {
    const { rt, look, env } = make()
    const roots = [0, 1, 2].map((i) => {
      const g = new Group()
      const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ color: '#c0602f' }))
      g.add(mesh)
      g.position.x = i * 3
      return g
    })
    const scene = new Group()
    scene.add(...roots)
    scene.updateMatrixWorld(true)
    rt.attach!({ roots, groundY: -0.5, bounds: new Box3().setFromObject(scene), mode: 'scene' })
    const mesh = roots[0]!.children[0] as Mesh
    const a = rt.materialFor(styleSource(mesh, mesh.material as MeshStandardMaterial))
    const next = resolveLookStyle(resolveLook({ style: 'gradient', params: { 'material.topShift': 80, 'shadow.type': 'soft' } }))
    rt.update(next.values, look, { ...env, effective: next.effective })
    expect(rt.materialFor(styleSource(mesh, mesh.material as MeshStandardMaterial))).toBe(a)
    const blobs = rt.ground!.getObjectByName('__zee_style_blobs')!
    expect(blobs.children).toHaveLength(3)
    expect(blobs.visible).toBe(false)
    expect(rt.backgroundNode).toBeDefined()
    expect(rt.extras![0]!.visible).toBe(true)
    rt.dispose()
    expect(rt.ground!.parent).toBeNull()
  })
})
