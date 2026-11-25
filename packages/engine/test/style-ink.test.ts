import { MeshStandardMaterial } from 'three'
import { describe, expect, it } from 'vitest'
import { STYLE_CATALOG } from '../src/styles/catalog.js'
import { checkParamValue, styleParamId } from '../src/styles/params.js'
import { styleSource } from '../src/styles/runtime/shared/material.js'
import { makeHarness, snapshot, STAGE_OWNED } from './style-print-harness.js'

const def = STYLE_CATALOG.ink

describe('ink catalog', () => {
  it('has valid defaults: paper, one dark-brown ink, outline in the ink, hard key from above left', () => {
    for (const p of def.params) expect(checkParamValue(p, p.default), styleParamId(p)).not.toBeNull()
    const get = (id: string) => def.params.find((p) => styleParamId(p) === id)?.default
    expect(get('material.ink')).toBe('#3a2a1e')
    expect(get('outline.color')).toBe('#3a2a1e')
    expect(get('outline.on')).toBe(true)
    expect(get('light:key.softness')).toBe(0)
    expect(get('light:key.shadow')).toBe(true)
    expect(get('light:key.azimuth') as number).toBeLessThan(0) // from the left
    expect(def.defaults.shadow).toBe('flat')
    expect(def.params.filter((p) => p.primary).length).toBeGreaterThanOrEqual(5)
  })
})

describe('ink runtime', () => {
  it('uses every parameter and never reads the stage time', () => {
    const h = makeHarness('ink')
    try {
      for (const p of def.params) {
        const pid = styleParamId(p)
        if (!STAGE_OWNED(pid)) expect(h.used.has(pid), pid).toBe(true)
      }
      expect(h.frameReads.has('time')).toBe(false)
    } finally {
      h.restore()
      h.runtime.dispose()
    }
  })

  it('is stable per frame at a fixed camera', () => {
    const h = makeHarness('ink')
    try {
      h.runtime.frame?.(h.frame(0))
      const a = snapshot(h.uniforms)
      for (const t of [1 / 30, 2.5]) {
        h.runtime.setTime(t)
        h.runtime.frame?.(h.frame(t))
        expect(snapshot(h.uniforms)).toBe(a)
      }
    } finally {
      h.restore()
      h.runtime.dispose()
    }
  })

  it('prints the cast shadow on the ink plate and keeps materials across parameter changes', () => {
    const h = makeHarness('ink')
    try {
      const ground = h.runtime.ground!
      expect(ground.name).toBe('__zee_style_ground')
      const src = styleSource(h.mesh, h.mesh.material as MeshStandardMaterial)
      const m = h.runtime.materialFor(src)
      const next = h.params({ 'material.threshold': 0.6, 'shadow.type': 'none' })
      h.runtime.update(next, {} as never, h.env(next))
      expect(h.runtime.materialFor(src)).toBe(m)
    } finally {
      h.restore()
      h.runtime.dispose()
    }
  })

  it('disposes its lights, ground and materials', () => {
    const h = makeHarness('ink')
    h.restore()
    const src = styleSource(h.mesh, h.mesh.material as MeshStandardMaterial)
    const m = h.runtime.materialFor(src)!
    let disposed = false
    m.addEventListener('dispose', () => (disposed = true))
    expect(h.runtime.lights.length).toBeGreaterThan(0)
    h.runtime.dispose()
    expect(disposed).toBe(true)
    expect(h.runtime.lights).toHaveLength(0)
  })
})
