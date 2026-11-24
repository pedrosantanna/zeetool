import { PerspectiveCamera, Scene } from 'three'
import { WebGPURenderer } from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { PostPipeline } from '../src/post/pipeline.js'
import { POST_EFFECT_KINDS, type PostEffect } from '../src/schema/scene.js'

const ALL: PostEffect[] = [
  { kind: 'bloom', strength: 0.8, radius: 0.4, threshold: 0.7 },
  { kind: 'vignette', amount: 0.5, softness: 0.4 },
  { kind: 'colorGrade', exposure: 0.2, contrast: 1.1, saturation: 1.2 },
  { kind: 'pixelate', size: 8 },
  { kind: 'grain', amount: 0.3 },
]

function make() {
  const canvas = { style: {}, addEventListener() {}, removeEventListener() {} } as unknown as HTMLCanvasElement
  const renderer = new WebGPURenderer({ canvas })
  return new PostPipeline(renderer, new Scene(), new PerspectiveCamera())
}

describe('PostPipeline', () => {
  it('builds for each effect kind', () => {
    for (const kind of POST_EFFECT_KINDS) {
      const p = make()
      const fx = ALL.find((e) => e.kind === kind)!
      expect(() => p.setEffects([fx])).not.toThrow()
      expect(p.active).toBe(true)
      expect(p.rebuildCount).toBe(1)
      p.dispose()
    }
  })

  it('builds all five together', () => {
    const p = make()
    expect(() => p.setEffects(ALL)).not.toThrow()
    expect(p.rebuildCount).toBe(1)
    p.dispose()
  })

  it('active follows the list', () => {
    const p = make()
    expect(p.active).toBe(false)
    p.setEffects(ALL)
    expect(p.active).toBe(true)
    p.setEffects([])
    expect(p.active).toBe(false)
    p.dispose()
  })

  it('same kinds in the same order update uniforms without rebuilding', () => {
    const p = make()
    p.setEffects(ALL)
    const next = ALL.map((e) => ({ ...e }) as PostEffect)
    ;(next[0] as { strength: number }).strength = 2
    p.setEffects(next)
    p.setEffects(next)
    expect(p.rebuildCount).toBe(1)
    expect(p.uniformValue(0, 'strength')).toBe(2)
    expect(p.uniformValue(3, 'size')).toBe(8)
  })

  it('rebuilds when kinds or order change', () => {
    const p = make()
    p.setEffects(ALL)
    p.setEffects([...ALL].reverse())
    expect(p.rebuildCount).toBe(2)
    p.setEffects(ALL.slice(0, 2))
    expect(p.rebuildCount).toBe(3)
    p.setEffects([])
    expect(p.rebuildCount).toBe(3)
    p.dispose()
  })

  it('setCamera is accepted before and after effects exist', () => {
    const p = make()
    const cam = new PerspectiveCamera()
    expect(() => p.setCamera(cam)).not.toThrow()
    p.setEffects(ALL)
    expect(() => p.setCamera(new PerspectiveCamera())).not.toThrow()
    p.dispose()
  })
})
