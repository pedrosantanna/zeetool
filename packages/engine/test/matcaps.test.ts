import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'

const require = createRequire(import.meta.url)
const { PNG } = require('pngjs') as typeof import('pngjs')

const names = ['clay', 'studio', 'chrome']
const read = (n: string): Buffer => readFileSync(new URL(`../assets/matcaps/${n}.png`, import.meta.url))

describe('built-in matcaps', () => {
  for (const n of names) {
    it(`${n}.png is 256x256 and opaque at the center`, () => {
      const png = PNG.sync.read(read(n))
      expect(png.width).toBe(256)
      expect(png.height).toBe(256)
      expect(png.data[(128 * 256 + 128) * 4 + 3]).toBe(255)
    })
  }
  it('the three files differ', () => {
    const set = new Set(names.map((n) => read(n).toString('base64')))
    expect(set.size).toBe(3)
  })
})
