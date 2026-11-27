import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'

const here = path.resolve(import.meta.dirname, '..')
const engine = path.resolve(here, '../engine')
const specs = ['three', 'three/webgpu', 'three/tsl', 'three/addons/controls/OrbitControls.js']

describe('one three', () => {
  it('three resolves to one real path from app-toolcraft and engine', () => {
    const a = createRequire(path.join(here, 'package.json'))
    const b = createRequire(path.join(engine, 'package.json'))
    for (const s of specs) {
      const resolve = (r: NodeRequire) => {
        try { return fs.realpathSync(r.resolve(s)) } catch (e) {
          // ESM-only entries: resolve through the package exports with the import condition.
          return fs.realpathSync(import.meta.resolve(s, 'file://' + r.resolve.paths(s)![0] + '/x').replace('file://', ''))
        }
      }
      expect(resolve(a), s).toBe(resolve(b))
    }
  })
})
