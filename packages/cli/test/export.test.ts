import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { main, parseArgs } from '../src/index.js'
import { runInit } from '../src/commands/init.js'
import { runExport } from '../src/commands/export.js'

let tmp: string
beforeEach(async () => {
  tmp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'zee-export-')))
})
afterEach(async () => {
  vi.restoreAllMocks()
  await fs.rm(tmp, { recursive: true, force: true })
})

describe('parseArgs export', () => {
  it('collects the target, format, optimize and out', () => {
    const r = parseArgs(['export', 'hero', '--format', 'glb', '--optimize', 'web', '--out', 'x.glb'])
    expect(r.command).toBe('export')
    expect(r.args).toEqual(['hero'])
    expect(r.options).toMatchObject({ format: 'glb', optimize: 'web', out: 'x.glb' })
  })
})

describe('main export exit codes', () => {
  const spy = () => vi.spyOn(console, 'error').mockImplementation(() => {})
  const text = (s: ReturnType<typeof spy>) => s.mock.calls.map((c) => String(c[0])).join('\n')

  it('exits 2 on a missing target or format', async () => {
    const err = spy()
    expect(await main(['export'])).toBe(2)
    expect(await main(['export', 'hero'])).toBe(2)
    expect(text(err)).toContain('glb')
  })

  it('exits 2 on an unknown format, listing the valid ones', async () => {
    const err = spy()
    expect(await main(['export', 'hero', '--format', 'fbx'])).toBe(2)
    expect(text(err)).toContain('Unknown format "fbx"')
    expect(text(err)).toContain('usdz')
  })

  it('exits 2 on an unknown optimize level', async () => {
    const err = spy()
    expect(await main(['export', 'hero', '--format', 'glb', '--optimize', 'turbo'])).toBe(2)
    expect(text(err)).toContain('Unknown optimize level "turbo"')
  })

  it('exits 2 on an unknown object and writes nothing', async () => {
    const ws = await runInit({ cwd: tmp })
    const err = spy()
    expect(await main(['export', 'ghost', '--format', 'glb', '--workspace', ws.root])).toBe(2)
    expect(text(err)).toContain('No object "ghost" in the workspace')
    await expect(fs.stat(path.join(ws.root, 'exports', 'ghost.glb'))).rejects.toThrow()
  })

  it('exits 2 on an object with schema errors', async () => {
    const ws = await runInit({ cwd: tmp })
    await fs.writeFile(path.join(ws.objects, 'bad.object.json'), '{ not json')
    spy()
    expect(await main(['export', 'objects/bad.object.json', '--format', 'glb', '--workspace', ws.root])).toBe(2)
  })
})

describe('runExport integration', () => {
  it.skipIf(!process.env.ZEE_CHROMIUM_PATH)(
    'exports sample-cube to GLB that NodeIO re-reads',
    async () => {
      await runInit({ cwd: tmp })
      const outcome = await runExport({ cwd: tmp, target: 'sample-cube', format: 'glb', optimize: 'none' })
      expect(outcome.file).toBe(path.join(tmp, 'zee', 'exports', 'sample-cube.glb'))
      const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
      const doc = await io.readBinary(new Uint8Array(await fs.readFile(outcome.file)))
      const root = doc.getRoot()
      expect(root.listMeshes().length).toBeGreaterThan(0)
      const tris = root
        .listMeshes()
        .flatMap((m) => m.listPrimitives())
        .reduce((n, p) => n + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION')!.getCount()) / 3, 0)
      expect(tris).toBe(12)
    },
    120_000,
  )

  it.skipIf(!process.env.ZEE_CHROMIUM_PATH)(
    'a missing GLB reports the problem and writes no file',
    async () => {
      const ws = await runInit({ cwd: tmp })
      await fs.rm(path.join(ws.objects, 'sample-cube.glb'))
      await expect(runExport({ cwd: tmp, target: 'sample-cube', format: 'glb', optimize: 'none' })).rejects.toThrow()
      await expect(fs.stat(path.join(ws.root, 'exports', 'sample-cube.glb'))).rejects.toThrow()
    },
    120_000,
  )
})
