import { describe, expect, it } from 'vitest'
import { PANEL_MEMORY_KEY, createPanelMemory } from '../../src/zee/session'

function memoryStorage(initial?: string) {
  const map = new Map<string, string>()
  if (initial !== undefined) map.set(PANEL_MEMORY_KEY, initial)
  return { map, getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) }
}

const panels = {
  controls: { offset: { x: 12, y: 30 }, collapsed: false, hidden: false, snapEdge: 'right', collapsedSections: { gone: true }, scrollTop: 99 },
  library: { offset: { x: 1, y: 2 } },
  layers: {},
  timeline: {},
  toolbar: {},
} as never

describe('panel memory', () => {
  it('round-trips panels, sections and scroll', () => {
    const storage = memoryStorage()
    const a = createPanelMemory(storage)
    a.save({ panels })
    a.save({ path: 'objects/a.object.json', sections: { look: true, transform: false } })
    a.scroll('objects/a.object.json', 'visual').onScroll(240)
    const b = createPanelMemory(storage)
    expect(b.panels()?.controls).toMatchObject({ offset: { x: 12, y: 30 }, snapEdge: 'right' })
    expect(b.panels()?.controls).not.toHaveProperty('collapsedSections') // per document, not per app
    expect(b.panels()?.library).toEqual({ offset: { x: 1, y: 2 } })
    expect(b.sections('objects/a.object.json')).toEqual({ look: true, transform: false })
    expect(b.sections('objects/other.object.json')).toEqual({})
    expect(b.scroll('objects/a.object.json', 'visual').initialTop).toBe(240)
    expect(b.scroll('objects/a.object.json', 'model').initialTop).toBe(0)
  })

  it('bad JSON in storage falls back to defaults', () => {
    for (const bad of ['{ nope', '[]', '"x"', '{"panels":3,"sections":[],"scroll":null}']) {
      const m = createPanelMemory(memoryStorage(bad))
      expect(m.panels()).toEqual({})
      expect(m.sections('a')).toEqual({})
      expect(m.scroll('a', 'model').initialTop).toBe(0)
    }
  })

  it('storage that throws is ignored', () => {
    const storage = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('quota')
      },
    }
    const m = createPanelMemory(storage)
    expect(m.panels()).toEqual({})
    expect(() => m.save({ panels, path: 'a', sections: { x: true } })).not.toThrow()
    expect(m.sections('a')).toEqual({ x: true }) // still remembered for this session
  })
})
