import { MeshStandardMaterial } from 'three'
import { describe, expect, it } from 'vitest'
import { styleSource } from '../src/styles/runtime/shared/material.js'
import { STYLE_CATALOG } from '../src/styles/catalog.js'
import { checkParamValue, styleParamId } from '../src/styles/params.js'
import { linearOf, nearestSwatch, risoPalette, SWATCH_COVERAGE } from '../src/styles/runtime/riso/palette.js'
import { makeHarness, snapshot, STAGE_OWNED } from './style-print-harness.js'

const def = STYLE_CATALOG.riso
const name = (i: number) => SWATCH_COVERAGE[i]!.map((v, k) => (v === 1 ? 'ABCD'[k] : v > 0 ? `t${'ABCD'[k]}` : '')).join('') || 'paper'

describe('riso catalog', () => {
  it('has valid defaults, primary parameters and its own paper background', () => {
    for (const p of def.params) expect(checkParamValue(p, p.default), styleParamId(p)).not.toBeNull()
    expect(def.params.filter((p) => p.primary).length).toBeGreaterThanOrEqual(5)
    expect(def.defaults.background).not.toBe('auto')
    expect(def.lights?.map((l) => l.id)).toEqual(['key', 'fill'])
  })
})

describe('riso ink snapping', () => {
  const p = risoPalette({})
  it('picks the nearest ink', () => {
    expect(name(nearestSwatch(linearOf('#ff6a5c'), p))).toBe('A') // coral
    expect(name(nearestSwatch(linearOf('#1f2a6b'), p))).toBe('B') // navy
    expect(name(nearestSwatch(linearOf('#8a2f6e'), p))).toBe('C') // plum
    expect(name(nearestSwatch(linearOf('#ff2010'), p))).toBe('A')
    expect(name(nearestSwatch(linearOf('#3355ff'), p))).toBe('B')
    expect(name(nearestSwatch(linearOf('#ffffff'), p))).toBe('paper')
  })
  it('only offers the swatches that are switched on', () => {
    const solids = risoPalette({ 'material.tints': false, 'material.overprints': false })
    for (const hex of ['#ffb59e', '#d2c49a', '#222222', '#7fc8a9']) expect(nearestSwatch(linearOf(hex), solids)).toBeLessThan(5)
    const two = risoPalette({ 'material.inkCount': 2 })
    for (const hex of ['#8a2f6e', '#6b2a5c', '#b040a0']) expect(name(nearestSwatch(linearOf(hex), two))).not.toMatch(/C/)
    expect(two.swatches.filter((s) => s.enabled)).toHaveLength(1 + 2 + 2 + 1)
  })
  it('built-in sets bring their paper; custom inks use the background colour', () => {
    const yb = risoPalette({ 'material.inkSet': 'blue-yellow-red' })
    expect(name(nearestSwatch(linearOf('#ffd000'), yb))).toBe('A')
    expect(name(nearestSwatch(linearOf('#2546a8'), yb))).toBe('B')
    const custom = risoPalette({ 'material.inkSet': 'custom', 'material.inkA': '#00ff00', 'background.color': '#ffffff' })
    expect(custom.paper).toEqual([1, 1, 1])
    expect(name(nearestSwatch(linearOf('#10f010'), custom))).toBe('A')
  })
  it('shades with the shade ink, and with the next darkest ink where the fill already is the shade ink', () => {
    expect(p.shade).toBe(1)
    expect(p.shadeAlt).toBe(2) // plum is darker than coral
    expect(risoPalette({ 'material.inkCount': 2 }).shadeAlt).toBe(0)
  })
  it('lets a larger paper avoidance keep pale colours off bare paper', () => {
    const beige = linearOf('#d2c49a')
    expect(name(nearestSwatch(beige, p, 0.7, 1))).toBe('paper')
    expect(name(nearestSwatch(beige, p, 0.7, 8))).not.toBe('paper')
  })
})

describe('riso runtime', () => {
  it('uses every parameter (uniform or CPU path) and never reads the stage time', () => {
    const h = makeHarness('riso')
    try {
      for (const p of def.params) {
        const pid = styleParamId(p)
        if (!STAGE_OWNED(pid)) expect(h.used.has(pid), pid).toBe(true)
      }
      expect(h.frameReads.has('time')).toBe(false)
      expect(h.frameReads.has('pixelScale')).toBe(true) // patterns on the output-pixel grid
    } finally {
      h.restore()
      h.runtime.dispose()
    }
  })

  it('is stable per frame: stipple and halftone do not change between frames at a fixed camera', () => {
    const h = makeHarness('riso')
    try {
      h.runtime.frame?.(h.frame(0))
      const a = snapshot(h.uniforms)
      for (const t of [1 / 24, 0.5, 3.7]) {
        h.runtime.setTime(t)
        h.runtime.frame?.(h.frame(t))
        expect(snapshot(h.uniforms)).toBe(a)
      }
    } finally {
      h.restore()
      h.runtime.dispose()
    }
  })

  it('switching the ink set, count or flood rewrites uniforms and keeps the materials', () => {
    const h = makeHarness('riso')
    try {
      const src = styleSource(h.mesh, h.mesh.material as MeshStandardMaterial)
      const m = h.runtime.materialFor(src)
      const next = h.params({ 'material.inkSet': 'teal-orange-black', 'material.inkCount': 4, 'background.flood': 'A', 'post:screen.pattern': 'dots' })
      h.runtime.update(next, {} as never, h.env(next))
      expect(h.runtime.materialFor(src)).toBe(m)
    } finally {
      h.restore()
      h.runtime.dispose()
    }
  })
})
