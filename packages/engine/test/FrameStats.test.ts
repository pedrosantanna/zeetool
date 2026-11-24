import { describe, expect, it } from 'vitest'
import { FrameStats } from '../src/stage/FrameStats.js'

describe('FrameStats', () => {
  it('reports 0 before any sample', () => {
    const s = new FrameStats()
    expect(s.fps).toBe(0)
    expect(s.frameMs).toBe(0)
  })

  it('reports ~60 fps after 60 pushes of 16.67 ms', () => {
    const s = new FrameStats()
    for (let i = 0; i < 60; i++) s.push(16.67)
    expect(s.frameMs).toBeCloseTo(16.67, 5)
    expect(s.fps).toBeCloseTo(60, 0)
  })

  it('uses only the last 60 samples', () => {
    const s = new FrameStats()
    for (let i = 0; i < 60; i++) s.push(100)
    for (let i = 0; i < 60; i++) s.push(16.67)
    expect(s.frameMs).toBeCloseTo(16.67, 5)
    expect(s.fps).toBeCloseTo(60, 0)
  })
})
