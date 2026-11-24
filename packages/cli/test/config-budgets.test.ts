import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { loadConfigViaVite, loadZeeConfig } from '../src/config.js'
import { runInit } from '../src/commands/init.js'
import { runValidate } from '../src/commands/validate.js'

let tmp: string
beforeEach(async () => {
  tmp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'zee-config-')))
})
afterEach(async () => {
  await fs.rm(tmp, { recursive: true, force: true })
})

const box = JSON.stringify({ version: 2, id: 'b', name: 'B', mesh: { kind: 'primitive', primitive: 'box' }, materials: [] })

async function setup(config: string | null) {
  const ws = await runInit({ cwd: tmp })
  await fs.writeFile(path.join(ws.objects, 'b.object.json'), box)
  if (config === null) await fs.rm(ws.config)
  else await fs.writeFile(ws.config, config)
  return ws
}

describe('loadZeeConfig', () => {
  it('returns an empty config when the file is missing', async () => {
    const ws = await setup(null)
    expect(await loadZeeConfig(ws.config)).toEqual({ config: {}, problems: [], error: null })
  })

  it('loads and validates the default export of a TypeScript file', async () => {
    const ws = await setup('const c: { budgets: { maxTriangles: number } } = { budgets: { maxTriangles: 7 } }\nexport default c\n')
    const r = await loadZeeConfig(ws.config)
    expect(r).toEqual({ config: { budgets: { maxTriangles: 7 } }, problems: [], error: null })
  })

  it('reports a throwing module as an error', async () => {
    const ws = await setup("throw new Error('boom')\nexport default {}\n")
    const r = await loadZeeConfig(ws.config)
    expect(r.error).toContain('boom')
    expect(r.config).toEqual({})
  })

  it('reports a syntax error as an error', async () => {
    const ws = await setup('export default {{{\n')
    expect((await loadZeeConfig(ws.config)).error).toBeTruthy()
  })

  it('the vite fallback loads the same file', async () => {
    const ws = await setup('export default { budgets: { maxTexture: 512 } }\n')
    expect(await loadConfigViaVite(ws.config)).toEqual({ budgets: { maxTexture: 512 } })
  })
})

describe('validate budgets from zee.config.ts', () => {
  it('uses config budgets', async () => {
    const ws = await setup('export default { budgets: { maxTriangles: 5 } }\n')
    const r = await runValidate({ cwd: tmp, workspace: ws })
    expect(r.ok).toBe(false)
    expect(r.problems[0]?.message).toBe('over budget: 12 triangles (max 5)')
  })

  it('flags override the config', async () => {
    const ws = await setup('export default { budgets: { maxTriangles: 5 } }\n')
    expect((await runValidate({ cwd: tmp, workspace: ws, maxTris: 100 })).ok).toBe(true)
  })

  it('reports a throwing config as a problem and falls back to the defaults', async () => {
    const ws = await setup("throw new Error('boom')\nexport default {}\n")
    const r = await runValidate({ cwd: tmp, workspace: ws })
    expect(r.ok).toBe(false)
    expect(r.problems).toEqual([{ path: 'zee.config.ts', message: expect.stringContaining('zee.config.ts: ') }])
    expect(r.problems[0]?.message).toContain('boom')
  })

  it('reports config problems (unknown key) and still applies the valid budgets', async () => {
    const ws = await setup('export default { nope: 1, budgets: { maxTriangles: 5 } }\n')
    const r = await runValidate({ cwd: tmp, workspace: ws })
    const messages = r.problems.map((p) => p.message)
    expect(messages).toContain('zee.config.ts: unknown key "nope"')
    expect(messages).toContain('over budget: 12 triangles (max 5)')
  })

  it('passes with the init template config', async () => {
    const ws = await runInit({ cwd: tmp })
    expect((await runValidate({ cwd: tmp, workspace: ws })).ok).toBe(true)
  })
})

describe('template zee.config.ts example', () => {
  it('is valid once uncommented', async () => {
    const text = await fs.readFile(new URL('../template/zee.config.ts', import.meta.url), 'utf8')
    const lines = text.split('\n')
    const start = lines.findIndex((l) => l.startsWith('// export default defineZeeConfig'))
    const end = lines.findIndex((l, i) => i > start && l === '// })')
    const body = lines.slice(start, end + 1).map((l) => l.replace(/^\/\/ ?/, '')).join('\n')
    const ws = await runInit({ cwd: tmp })
    await fs.writeFile(ws.config, `const defineZeeConfig = (c: unknown) => c\n${body}\n`)
    const r = await loadZeeConfig(ws.config)
    expect(r.error).toBeNull()
    expect(r.problems).toEqual([])
    expect(r.config.presets?.materials).toHaveLength(1)
    expect(r.config.presets?.render).toHaveLength(1)
  })
})

