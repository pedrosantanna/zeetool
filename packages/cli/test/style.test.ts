import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { parseObjectFile, parseSceneFile } from '@zee-tool/engine'
import { parseArgs, main } from '../src/index.js'
import { runInit } from '../src/commands/init.js'
import { diffJson, fitCamera, runStyle } from '../src/commands/style.js'
import { RenderUsageError } from '../src/commands/render.js'

let tmp: string
beforeEach(async () => {
  tmp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'zee-style-')))
})
afterEach(async () => {
  await fs.rm(tmp, { recursive: true, force: true })
})

const object = { version: 3, id: 'ball', name: 'Ball', mesh: { kind: 'primitive', primitive: 'sphere' } }
const scene = {
  version: 1,
  id: 'shot',
  name: 'Shot',
  instances: [{ id: 'a', object: '../objects/ball.object.json' }],
  camera: { projection: 'perspective', fov: 50, position: [0, 0, 5], target: [0, 0, 0] },
}

async function setup() {
  const workspace = await runInit({ cwd: tmp })
  await fs.writeFile(path.join(workspace.objects, 'ball.object.json'), JSON.stringify(object))
  await fs.mkdir(workspace.scenes, { recursive: true })
  await fs.writeFile(path.join(workspace.scenes, 'shot.scene.json'), JSON.stringify(scene))
  return workspace
}

describe('zee-tool style', () => {
  it('dry run prints the changes and writes nothing', async () => {
    const workspace = await setup()
    const file = path.join(workspace.objects, 'ball.object.json')
    const before = await fs.readFile(file, 'utf8')
    const r = await runStyle({ cwd: tmp, workspace, target: 'ball', style: 'lowpoly', adapt: true, dryRun: true })
    expect(r.written).toBe(false)
    expect(r.changes.some((c) => c.startsWith('look.style: (none) -> "lowpoly"') || c.startsWith('look: (none) ->'))).toBe(true)
    expect(r.changes.some((c) => c.startsWith('adapt: (none) -> [{"op":"simplify"'))).toBe(true)
    expect(await fs.readFile(file, 'utf8')).toBe(before)
  })

  it('writes look.style and, with --adapt, the recommended adapt ops', async () => {
    const workspace = await setup()
    const r = await runStyle({ cwd: tmp, workspace, target: 'ball', style: 'lowpoly', adapt: true })
    expect(r.written).toBe(true)
    const parsed = parseObjectFile(JSON.parse(await fs.readFile(path.join(workspace.objects, 'ball.object.json'), 'utf8')), 'ball')
    expect(parsed.look?.style).toBe('lowpoly')
    expect(parsed.adapt?.map((o) => o.op)).toEqual(['simplify', 'facet'])
  })

  it('without --adapt leaves adapt alone and mentions the recommendation', async () => {
    const workspace = await setup()
    const r = await runStyle({ cwd: tmp, workspace, target: 'ball', style: 'felt' })
    const parsed = parseObjectFile(JSON.parse(await fs.readFile(path.join(workspace.objects, 'ball.object.json'), 'utf8')), 'ball')
    expect(parsed.adapt).toBeUndefined()
    expect(r.notes.some((n) => n.includes('--adapt'))).toBe(true)
  })

  it('drops params of the old style and resolves the plush alias', async () => {
    const workspace = await setup()
    await runStyle({ cwd: tmp, workspace, target: 'ball', style: 'plush' })
    const file = path.join(workspace.objects, 'ball.object.json')
    const text = JSON.parse(await fs.readFile(file, 'utf8'))
    expect(text.look.style).toBe('felt')
    text.look.params = { 'material.fuzz': 0.5 }
    await fs.writeFile(file, JSON.stringify(text))
    const r = await runStyle({ cwd: tmp, workspace, target: 'ball', style: 'clay' })
    expect(r.notes.some((n) => n.includes('dropped'))).toBe(true)
    expect(JSON.parse(await fs.readFile(file, 'utf8')).look.params).toBeUndefined()
  })

  it('sets the recommended camera on a scene', async () => {
    const workspace = await setup()
    const r = await runStyle({ cwd: tmp, workspace, target: 'shot', style: 'illustration' })
    expect(r.kind).toBe('scene')
    const parsed = parseSceneFile(JSON.parse(await fs.readFile(path.join(workspace.scenes, 'shot.scene.json'), 'utf8')), 'shot')
    expect(parsed.look?.style).toBe('illustration')
    expect(parsed.camera.projection).toBe('orthographic')
    const [x, y, z] = parsed.camera.position
    expect(Math.hypot(x, y, z)).toBeCloseTo(5, 2)
    expect(Math.atan2(y, Math.hypot(x, z)) * (180 / Math.PI)).toBeCloseTo(35.264, 1)
  })

  it('rejects unknown styles and targets with a usage error', async () => {
    const workspace = await setup()
    await expect(runStyle({ cwd: tmp, workspace, target: 'ball', style: 'nope' })).rejects.toBeInstanceOf(RenderUsageError)
    await expect(runStyle({ cwd: tmp, workspace, target: 'ghost', style: 'felt' })).rejects.toBeInstanceOf(RenderUsageError)
  })

  it('main exits 2 on usage errors', async () => {
    const cwd = process.cwd()
    await setup()
    process.chdir(tmp)
    try {
      expect(await main(['style', 'ball'])).toBe(2)
      expect(await main(['style', 'ball', '--style', 'nope'])).toBe(2)
      expect(await main(['style'])).toBe(2)
      expect(await main(['style', 'ball', '--style', 'toon', '--dry-run'])).toBe(0)
    } finally {
      process.chdir(cwd)
    }
  })

  it('parses its flags', () => {
    expect(parseArgs(['style', 'ball', '--style', 'felt', '--adapt', '--dry-run'])).toMatchObject({ command: 'style', args: ['ball'], options: { style: 'felt', adapt: true, 'dry-run': true } })
  })

  it('helpers: diffJson and fitCamera', () => {
    expect(diffJson({ a: 1, b: { c: 2 } }, { a: 1, b: { c: 3 } })).toEqual(['b.c: 2 -> 3'])
    const cam = fitCamera({ projection: 'orthographic', fov: 50, position: [0, 0, 4] as [number, number, number], target: [0, 0, 0] as [number, number, number] }, 'clay')
    expect(cam.projection).toBe('perspective')
    expect(cam.fov).toBeCloseTo(29.9, 0)
  })
})
