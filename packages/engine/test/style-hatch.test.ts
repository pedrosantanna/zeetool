import { Mesh, MeshStandardMaterial } from 'three'
import { describe, expect, it } from 'vitest'
import { STYLE_CATALOG } from '../src/styles/catalog.js'
import { checkParamValue, styleParamId } from '../src/styles/params.js'
import { styleSource } from '../src/styles/runtime/shared/material.js'
import { makeHarness, snapshot, STAGE_OWNED } from './style-print-harness.js'

const def = STYLE_CATALOG.hatch

const hatchPlane = (ground: { getObjectByName(n: string): unknown }) => ground.getObjectByName('__zee_hatch_shadow') as Mesh

describe('hatch catalog', () => {
  it('has valid defaults: cream paper, bold outline, surface strokes, hatched shadow', () => {
    for (const p of def.params) expect(checkParamValue(p, p.default), styleParamId(p)).not.toBeNull()
    const get = (id: string) => def.params.find((p) => styleParamId(p) === id)?.default
    expect(get('background.color')).toBe('#f4ead2')
    expect(get('outline.width') as number).toBeGreaterThanOrEqual(2)
    expect(get('material.direction')).toBe('surface')
    expect(get('shadow.type')).toBe('soft')
    expect((get('material.start') as number) < (get('material.cross') as number) && (get('material.cross') as number) < (get('material.third') as number)).toBe(true)
  })
})

describe('hatch runtime', () => {
  it('uses every parameter and never reads the stage time', () => {
    const h = makeHarness('hatch')
    try {
      for (const p of def.params) {
        const pid = styleParamId(p)
        if (!STAGE_OWNED(pid) || pid === 'shadow.strength') expect(h.used.has(pid), pid).toBe(true)
      }
      expect(h.frameReads.has('time')).toBe(false)
      expect(h.frameReads.has('pixelScale')).toBe(true) // line spacing and width in output px
    } finally {
      h.restore()
      h.runtime.dispose()
    }
  })

  it('is stable per frame: hatch lines do not change between frames at a fixed camera', () => {
    for (const direction of ['surface', 'screen']) {
      const h = makeHarness('hatch', { 'material.direction': direction })
      try {
        h.runtime.frame?.(h.frame(0))
        const a = snapshot(h.uniforms)
        for (const t of [1 / 24, 0.75, 4]) {
          h.runtime.setTime(t)
          h.runtime.frame?.(h.frame(t))
          expect(snapshot(h.uniforms)).toBe(a)
        }
      } finally {
        h.restore()
        h.runtime.dispose()
      }
    }
  })

  it('hatches the cast shadow on its own catcher plane, which other shadow modes hide', () => {
    const h = makeHarness('hatch')
    try {
      const plane = hatchPlane(h.runtime.ground!)
      expect(plane.visible).toBe(true)
      expect(plane.receiveShadow).toBe(true)
      expect(plane.castShadow).toBe(false)
      expect(plane.scale.x).toBeGreaterThan(1) // fitted to the content
      const src = styleSource(h.mesh, h.mesh.material as MeshStandardMaterial)
      const m = h.runtime.materialFor(src)
      for (const type of ['flat', 'contact', 'none']) {
        const next = h.params({ 'shadow.type': type })
        h.runtime.update(next, {} as never, h.env(next))
        expect(plane.visible, type).toBe(false)
      }
      expect(h.runtime.materialFor(src)).toBe(m)
    } finally {
      h.restore()
      h.runtime.dispose()
    }
  })

  it('dispose frees the catcher plane', () => {
    const h = makeHarness('hatch')
    h.restore()
    const plane = hatchPlane(h.runtime.ground!)
    let freed = false
    plane.geometry.addEventListener('dispose', () => (freed = true))
    h.runtime.dispose()
    expect(freed).toBe(true)
  })
})
