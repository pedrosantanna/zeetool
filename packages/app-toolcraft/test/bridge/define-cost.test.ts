import { describe, expect, it } from 'vitest'
import { STYLE_IDS, type ObjectFile } from '@zee-tool/engine'
import { defineToolcraft } from '@/toolcraft/runtime'
import { documentToToolcraft } from '../../src/zee/bridge'
import { catalog, objectDoc, objects } from './fixtures'

const base = objects.find((o) => o.name === 'sample-cube.object.json')!.file
const median = (xs: number[]) => xs.slice().sort((a, b) => a - b)[Math.floor(xs.length / 2)]!

describe('define cost', () => {
  it('documentToToolcraft plus defineToolcraft stays under 15 ms per style', () => {
    for (const id of STYLE_IDS) {
      const file = { ...base, look: { ...base.look, style: id, background: 'auto', light: { azimuth: -30, elevation: 62, followCamera: false }, outline: { enabled: true, width: 1.25, crease: 35, color: '#1a1714' }, shadow: 'flat' } } as ObjectFile
      const once = () => defineToolcraft(documentToToolcraft(objectDoc(file), catalog, { selection: null }).definition)
      once() // warm-up
      // Median of 5 runs; a busy machine gets up to 3 rounds (the budget is about the code, not the load).
      let best = Infinity
      for (let round = 0; round < 3 && best >= 15; round++) {
        const times: number[] = []
        for (let i = 0; i < 5; i++) {
          const t0 = performance.now()
          once()
          times.push(performance.now() - t0)
        }
        best = Math.min(best, median(times))
      }
      expect(best, id).toBeLessThan(15)
    }
  })
})
