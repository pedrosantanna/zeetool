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

  it('reports a scene instance whose object file is missing, and a schema error in a scene', async () => {
    const workspace = await runInit({ cwd: tmp })
    await fs.mkdir(workspace.scenes, { recursive: true })
    await fs.writeFile(
      path.join(workspace.scenes, 'shot.scene.json'),
      JSON.stringify({ version: 1, id: 'shot', name: 'Shot', instances: [{ id: 'x', object: '../objects/x.object.json' }] }),
    )
    await fs.writeFile(path.join(workspace.scenes, 'bad.scene.json'), JSON.stringify({ version: 1, id: 'bad', name: 'Bad', extra: 1 }))
    const r = await runValidate({ cwd: tmp, workspace })
    expect(r.ok).toBe(false)
    expect(r.scenes).toBe(2)
    expect(r.problems).toContainEqual({ path: 'scenes/shot.scene.json', message: 'missing object: ../objects/x.object.json' })
    expect(r.problems.some((p) => p.path === 'scenes/bad.scene.json')).toBe(true)
  })

  it('passes when every scene instance resolves', async () => {
    const workspace = await runInit({ cwd: tmp })
    await fs.mkdir(workspace.scenes, { recursive: true })
    await fs.writeFile(path.join(workspace.objects, 'x.object.json'), JSON.stringify({ version: 1, id: 'x', name: 'X', mesh: { kind: 'primitive', primitive: 'box' } }))
    await fs.writeFile(
      path.join(workspace.scenes, 'shot.scene.json'),
      JSON.stringify({ version: 1, id: 'shot', name: 'Shot', instances: [{ id: 'x', object: '../objects/x.object.json' }] }),
    )
    const r = await runValidate({ cwd: tmp, workspace })
    expect(r).toMatchObject({ ok: true, problems: [], scenes: 1 })
  })
})
