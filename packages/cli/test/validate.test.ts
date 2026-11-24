import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { runInit } from '../src/commands/init.js'
import { runValidate } from '../src/commands/validate.js'

let tmp: string
beforeEach(async () => {
  tmp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'zee-validate-')))
})
afterEach(async () => {
  await fs.rm(tmp, { recursive: true, force: true })
})

const glbObject = (src: string) =>
  JSON.stringify({ version: 1, id: 'thing', name: 'Thing', mesh: { kind: 'glb', src } })

describe('runValidate', () => {
  it('passes on a fresh workspace', async () => {
    const workspace = await runInit({ cwd: tmp })
    const r = await runValidate({ cwd: tmp, workspace })
    expect(r).toMatchObject({ ok: true, problems: [], objects: 1 })
  })

  it('reports an invalid object mentioning the field', async () => {
    const workspace = await runInit({ cwd: tmp })
    await fs.writeFile(
      path.join(workspace.objects, 'bad.object.json'),
      JSON.stringify({ version: 99, id: 'bad', name: 'Bad', mesh: { kind: 'glb', src: 'x.glb' } }),
    )
    const r = await runValidate({ cwd: tmp, workspace })
    expect(r.ok).toBe(false)
    expect(r.problems.some((p) => p.path.endsWith('bad.object.json') && p.message.includes('version'))).toBe(true)
  })

  it('reports a missing GLB', async () => {
    const workspace = await runInit({ cwd: tmp })
    await fs.writeFile(path.join(workspace.objects, 'thing.object.json'), glbObject('nope.glb'))
    const r = await runValidate({ cwd: tmp, workspace })
    expect(r.ok).toBe(false)
    expect(r.problems[0]?.message).toContain('missing file: nope.glb')
  })
})
