import fs from 'node:fs/promises'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { main, parseArgs } from '../src/index.js'
import { runInit } from '../src/commands/init.js'
import { resolveRenderTarget, runRender } from '../src/commands/render.js'
import { buildIndex } from '../src/workspace/paths.js'

let tmp: string
beforeEach(async () => {
  tmp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'zee-render-')))
})
afterEach(async () => {
  vi.restoreAllMocks()
  await fs.rm(tmp, { recursive: true, force: true })
})

describe('resolveRenderTarget', () => {
  it('resolves an id, a root-relative path and a cwd-relative path; rejects unknown', async () => {
    const ws = await runInit({ cwd: tmp })
    const index = await buildIndex(ws)
    expect(resolveRenderTarget(ws, index, 'sample-cube')).toBe('objects/sample-cube.object.json')
    expect(resolveRenderTarget(ws, index, 'objects/sample-cube.object.json')).toBe('objects/sample-cube.object.json')
    expect(resolveRenderTarget(ws, index, 'zee/objects/sample-cube.object.json', tmp)).toBe(
      'objects/sample-cube.object.json',
    )
    expect(() => resolveRenderTarget(ws, index, 'x')).toThrow('No object "x" in the workspace')
  })
})

describe('parseArgs render', () => {
  it('collects positionals and options', () => {
    const r = parseArgs(['render', 'hero', '--preset', 'hd', '--camera', 'iso', '--software'])
    expect(r.command).toBe('render')
    expect(r.args).toEqual(['hero'])
    expect(r.options).toMatchObject({ preset: 'hd', camera: 'iso', software: true })
  })
})

describe('main exit codes', () => {
  const spy = () => vi.spyOn(console, 'error').mockImplementation(() => {})

  it('rejects an invalid --port with 2', async () => {
    const err = spy()
    expect(await main(['dev', '--port', 'abc'])).toBe(2)
    expect(await main(['dev', '--port', '70000'])).toBe(2)
    expect(err).toHaveBeenCalled()
  })

  it('exits 2 on a missing target or preset', async () => {
    spy()
    expect(await main(['render'])).toBe(2)
    expect(await main(['render', 'hero'])).toBe(2)
  })

  it('exits 2 on an unknown preset, listing the valid ids', async () => {
    const err = spy()
    expect(await main(['render', 'hero', '--preset', 'nope'])).toBe(2)
    const text = err.mock.calls.map((c) => String(c[0])).join('\n')
    expect(text).toContain('instagram-post')
    expect(text).toContain('hd')
  })

  it('exits 2 on an unknown camera', async () => {
    spy()
    expect(await main(['render', 'hero', '--preset', 'hd', '--camera', 'sideways'])).toBe(2)
  })

  it('exits 2 on an unknown object', async () => {
    const ws = await runInit({ cwd: tmp })
    const err = spy()
    expect(await main(['render', 'ghost', '--preset', 'hd', '--workspace', ws.root])).toBe(2)
    expect(err.mock.calls.map((c) => String(c[0])).join('\n')).toContain('No object "ghost" in the workspace')
  })

  it('exits 2 on an object with schema errors', async () => {
    const ws = await runInit({ cwd: tmp })
    await fs.writeFile(path.join(ws.objects, 'bad.object.json'), '{ not json')
    spy()
    expect(await main(['render', 'objects/bad.object.json', '--preset', 'hd', '--workspace', ws.root])).toBe(2)
  })
})

describe('runRender integration', () => {
  it.skipIf(!process.env.ZEE_CHROMIUM_PATH)(
    'renders sample-cube at instagram-post size',
    async () => {
      await runInit({ cwd: tmp })
      const outcome = await runRender({ cwd: tmp, target: 'sample-cube', preset: 'instagram-post' })
      expect(outcome).toMatchObject({ width: 1080, height: 1080 })
      expect(outcome.file).toBe(path.join(tmp, 'zee', 'renders', 'sample-cube-instagram-post.png'))
      const engineRequire = createRequire(
        path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../engine/package.json'),
      )
      const { PNG } = engineRequire('pngjs') as { PNG: { sync: { read(b: Buffer): { width: number; height: number } } } }
      const png = PNG.sync.read(await fs.readFile(outcome.file))
      expect([png.width, png.height]).toEqual([1080, 1080])
    },
    120_000,
  )
})
