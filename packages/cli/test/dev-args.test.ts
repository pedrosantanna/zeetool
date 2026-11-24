import { spawnSync } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { parseArgs } from '../src/index.js'

const pkgRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

describe('parseArgs', () => {
  it('parses dev with port', () => {
    const r = parseArgs(['dev', '--port', '4000'])
    expect(r.command).toBe('dev')
    expect(r.options.port).toBe('4000')
  })
  it('parses flags and workspace', () => {
    const r = parseArgs(['init', '--force', '--eject'])
    expect(r.command).toBe('init')
    expect(r.options.force).toBe(true)
    expect(r.options.eject).toBe(true)
    expect(parseArgs(['dev', '--workspace', './x', '--open']).options).toMatchObject({
      workspace: './x',
      open: true,
    })
  })
  it('maps empty and unknown to help', () => {
    expect(parseArgs([]).command).toBe('help')
    expect(parseArgs(['bogus']).command).toBe('help')
  })
})

describe('bin', () => {
  let tmp: string
  beforeAll(async () => {
    const b = spawnSync('pnpm', ['--filter', 'zee-tool', 'build'], { cwd: pkgRoot, encoding: 'utf8' })
    if (b.status !== 0) throw new Error(`build failed: ${b.stdout}${b.stderr}`)
    tmp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'zee-bin-')))
  }, 60_000)
  afterAll(async () => {
    await fs.rm(tmp, { recursive: true, force: true })
  })

  it('dev in an empty dir exits 2 with the workspace message', () => {
    const r = spawnSync('node', [path.join(pkgRoot, 'bin/zee-tool.mjs'), 'dev'], { cwd: tmp, encoding: 'utf8' })
    expect(r.status).toBe(2)
    expect(r.stderr).toContain('No zee/ workspace found. Run `npx zee-tool init` first.')
  }, 30_000)

  it('no args prints help and exits 0', () => {
    const r = spawnSync('node', [path.join(pkgRoot, 'bin/zee-tool.mjs')], { cwd: tmp, encoding: 'utf8' })
    expect(r.status).toBe(0)
    expect(r.stdout).toContain('Usage')
  })
})
