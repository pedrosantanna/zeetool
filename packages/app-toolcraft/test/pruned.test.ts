import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) walk(p, out)
    else if (/\.(tsx?|mts|mjs)$/.test(e.name)) out.push(p)
  }
  return out
}

describe('pruned', () => {
  it('no source imports a pruned module', () => {
    const banned = [/model-import\/(worker|topology|model-package|model-source|model-persistence)/, /runtime\/testing/, /@tanstack\/react-router/, /vgpu/i, /runtime\/export\/(image|svg|video|artifact)/]
    for (const f of walk(path.join(root, 'src'))) {
      const txt = fs.readFileSync(f, 'utf8')
      for (const m of txt.matchAll(/from\s+['"]([^'"]+)['"]/g)) {
        for (const b of banned) expect(b.test(m[1]!), `${f} imports ${m[1]}`).toBe(false)
      }
    }
  })

  it('package.json has no router, fflate or cross-spawn', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
    const all = { ...pkg.dependencies, ...pkg.devDependencies }
    for (const n of ['@tanstack/react-router', 'fflate', 'cross-spawn']) expect(all[n]).toBeUndefined()
  })
})
