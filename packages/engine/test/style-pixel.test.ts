import { PerspectiveCamera } from 'three'
import { describe, expect, it } from 'vitest'
import { STYLE_CATALOG } from '../src/styles/catalog.js'
import { cellCount, cellDevicePx, cellIndexAt, gridPhase, PixelGrid } from '../src/styles/runtime/pixel/grid.js'
import { depthUnitOf, pixelDepthJump } from '../src/styles/runtime/pixel.js'
import { applyAndSwitch, checkCatalog, checkParamsReachRuntime, createFrameUniformsForTest } from './styleLowResHelpers.js'

describe('pixel style: catalog', () => {
  it('has valid defaults and the three example controls with the example defaults', () => {
    checkCatalog('pixel')
    const p = Object.fromEntries(STYLE_CATALOG.pixel.params.map((d) => [`${d.group}.${d.key}`, d]))
    expect(p['post:pixel.size']).toMatchObject({ default: 6, min: 1, max: 16, integer: true, primary: true })
    expect(p['post:pixel.normalEdge']).toMatchObject({ default: 0.3, min: 0, max: 2 })
    expect(p['post:pixel.depthEdge']).toMatchObject({ default: 0.4, min: 0, max: 1 })
    expect(p['light:key.color']!.default).toBe('#fffecd')
    expect(p['light:ambient.color']!.default).toBe('#757f8e')
    expect(p['light:spot.color']!.default).toBe('#ffc100')
  })

  it('every parameter reaches the runtime', () => {
    checkParamsReachRuntime('pixel', ['pixel.ts', 'pixel/grid.ts'], /^(light:|background\.|shadow\.)/)
  })

  it('applies, updates in place and leaves nothing behind when switched', async () => {
    await applyAndSwitch('pixel')
    await applyAndSwitch('pixel', { 'material.flat': true, 'post:pixel.aligned': false })
  })

  it('defaults to the soft shadow-map ground (contact shadows on the floor, as in the example)', () => {
    expect(STYLE_CATALOG.pixel.defaults.shadow).toBe('soft')
  })

  it('a ground plane seen at a grazing angle is not a depth edge; a silhouette is', () => {
    // View distance along screen rows of a plane under a perspective camera: z = h / (sin(a) - y cos(a)) grows faster
    // and faster toward the horizon (the old rule darkened that far part of the catcher as a band).
    const zAt = (row: number) => 2 / (0.35 - row * 0.004) / 5 // depth units of a content radius of 1
    for (const row of [0, 20, 40, 60]) {
      const z = zAt(row)
      const old = Math.max(0, zAt(row + 1) - z) + Math.max(0, zAt(row - 1) - z)
      const now = pixelDepthJump(z, z, z, zAt(row - 1), zAt(row + 1))
      expect(now).toBeLessThan(0.01)
      if (row >= 40) expect(old).toBeGreaterThan(0.02)
    }
    // Near side of a silhouette: background far behind on one side.
    expect(pixelDepthJump(1, 1.01, 0.99, 1, 1)).toBeLessThan(0.01)
    expect(pixelDepthJump(1, 9, 0.99, 1, 1)).toBeGreaterThan(0.5)
  })

  it('depth edges scale with the content size', () => {
    expect(depthUnitOf(2, 1)).toBeCloseTo(10)
    expect(depthUnitOf(2, 0.5)).toBeCloseTo(5)
  })
})

// Review Focus 5: low-res styles produce the same pixel grid in the viewport and in a 4× supersampled render.
describe('low-res pixel grid (pixel, retro, dither)', () => {
  const outputW = 357 // an output width that is not a multiple of the pixel size
  for (const size of [1, 3, 4, 6, 16]) {
    it(`size ${size}: every output pixel lands in the same cell at DPR 1, DPR 2 and a 4× render`, () => {
      for (const offset of [0, 2, size - 1]) {
        for (let x = 0; x < outputW; x++) {
          const ref = cellIndexAt(x, size, 1, offset)
          for (const scale of [2, 4]) {
            for (let k = 0; k < scale; k++) expect(cellIndexAt(x * scale + k, size, scale, offset)).toBe(ref)
          }
        }
        expect(cellCount(outputW, size, offset)).toBe(cellIndexAt(outputW * 4 - 1, size, 4, offset) - cellIndexAt(0, size, 4, offset) + 1)
      }
      expect(cellDevicePx(size, 4)).toBe(size * 4)
    })
  }

  it('the grid phase is the same in output px for the viewport and a 4× render, and follows the content when panning', () => {
    const frame = createFrameUniformsForTest()
    const grid = new PixelGrid(frame)
    grid.anchorPoint.set(0.3, 0.5, -0.2)
    const camera = new PerspectiveCamera(30, 16 / 9, 0.1, 100)
    camera.position.set(2, 2, 6)
    camera.lookAt(0, 0.4, 0)
    const phase = (width: number, height: number, pixelScale: number) => {
      grid.anchor({ camera, width, height, pixelScale }, 6)
      const o = grid.offset.value as { x: number; y: number }
      return [o.x, o.y]
    }
    const viewport = phase(1600 * 2, 900 * 2, 2)
    const render = phase(1600 * 4, 900 * 4, 4)
    expect(render[0]).toBeCloseTo(viewport[0]!, 6)
    expect(render[1]).toBeCloseTo(viewport[1]!, 6)
    // Panning: the anchor's screen position stays on a cell corner (no swimming relative to the content).
    for (const dx of [0.013, 0.071, 0.25]) {
      camera.position.x += dx
      camera.updateMatrixWorld()
      const [ox, oy] = phase(1600, 900, 1)
      const p = grid.anchorPoint.clone().project(camera)
      const ax = (p.x * 0.5 + 0.5) * 1600
      const ay = (0.5 - p.y * 0.5) * 900
      // Within half an output pixel of a cell corner (the phase snaps to whole output px).
      const dxPx = (((ax - ox!) % 6) + 6) % 6
      const dyPx = (((ay - oy!) % 6) + 6) % 6
      expect(Math.min(dxPx, 6 - dxPx)).toBeLessThanOrEqual(0.5 + 1e-9)
      expect(Math.min(dyPx, 6 - dyPx)).toBeLessThanOrEqual(0.5 + 1e-9)
      expect(Number.isInteger(ox) && Number.isInteger(oy)).toBe(true)
    }
    grid.aligned = false
    expect(phase(1600, 900, 1)).toEqual([0, 0])
  })
})
