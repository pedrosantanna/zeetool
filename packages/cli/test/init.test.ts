import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { parseObjectFile } from '@zee-tool/engine'
import { runInit } from '../src/commands/init.js'

let tmp: string
beforeEach(async () => {
  tmp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'zee-init-')))
})
afterEach(async () => {
  await fs.rm(tmp, { recursive: true, force: true })
})

describe('runInit', () => {
  it('creates the template entries and a parseable sample object', async () => {
    const ws = await runInit({ cwd: tmp })
    expect(ws.root).toBe(path.join(tmp, 'zee'))
    for (const p of [
      'zee.config.ts',
      'objects/sample-cube.object.json',
      'objects/sample-cube.glb',
      'scenes/.gitkeep',
      'shaders/.gitkeep',
      'presets/.gitkeep',
      'renders/.gitignore',
      'exports/.gitignore',
      'skills/README.md',
    ]) {
      await expect(fs.stat(path.join(ws.root, p))).resolves.toBeTruthy()
    }
    const json = JSON.parse(await fs.readFile(path.join(ws.objects, 'sample-cube.object.json'), 'utf8'))
    expect(parseObjectFile(json, 'sample-cube.object.json').id).toBe('sample-cube')
    expect(await fs.readFile(path.join(ws.renders, '.gitignore'), 'utf8')).toBe('*\n!.gitignore\n')
  })

  it('throws when zee/ exists unless force', async () => {
    await runInit({ cwd: tmp })
    await expect(runInit({ cwd: tmp })).rejects.toThrow(
      `zee/ already exists at ${path.join(tmp, 'zee')}. Use --force to overwrite.`,
    )
    await expect(runInit({ cwd: tmp, force: true })).resolves.toBeTruthy()
  })
})
