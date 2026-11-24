import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { WorkspaceNotFoundError, buildIndex, resolveWorkspace } from '../src/workspace/paths.js'

let tmp: string

beforeEach(async () => {
  tmp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'zee-paths-')))
})
afterEach(async () => {
  await fs.rm(tmp, { recursive: true, force: true })
})

const validObject = (id: string) =>
  JSON.stringify({ version: 1, id, name: id, mesh: { kind: 'primitive', primitive: 'box' } })

describe('resolveWorkspace', () => {
  it('finds <cwd>/zee', async () => {
    await fs.mkdir(path.join(tmp, 'zee'))
    const ws = resolveWorkspace(tmp)
    expect(ws.root).toBe(path.join(tmp, 'zee'))
    expect(ws.objects).toBe(path.join(tmp, 'zee', 'objects'))
    expect(ws.config).toBe(path.join(tmp, 'zee', 'zee.config.ts'))
  })

  it('walks up two directories to find zee/', async () => {
    await fs.mkdir(path.join(tmp, 'zee'))
    await fs.mkdir(path.join(tmp, '.git'))
    const deep = path.join(tmp, 'a', 'b')
    await fs.mkdir(deep, { recursive: true })
    expect(resolveWorkspace(deep).root).toBe(path.join(tmp, 'zee'))
  })

  it('does not look above the .git boundary', async () => {
    await fs.mkdir(path.join(tmp, 'zee'))
    const repo = path.join(tmp, 'repo')
    await fs.mkdir(path.join(repo, '.git'), { recursive: true })
    await fs.mkdir(path.join(repo, 'sub'))
    expect(() => resolveWorkspace(path.join(repo, 'sub'))).toThrow(WorkspaceNotFoundError)
  })

  it('throws WorkspaceNotFoundError when none exists', async () => {
    await fs.mkdir(path.join(tmp, '.git'))
    expect(() => resolveWorkspace(tmp)).toThrow(WorkspaceNotFoundError)
    expect(() => resolveWorkspace(tmp)).toThrow('No zee/ workspace found. Run `npx zee-tool init` first.')
  })

  it('uses an explicit directory resolved against cwd', async () => {
    await fs.mkdir(path.join(tmp, 'custom'))
    expect(resolveWorkspace(tmp, 'custom').root).toBe(path.join(tmp, 'custom'))
    expect(() => resolveWorkspace(tmp, 'missing')).toThrow(WorkspaceNotFoundError)
  })
})

describe('buildIndex', () => {
  it('lists two valid objects sorted by path and one invalid with error text containing "version"', async () => {
    await fs.mkdir(path.join(tmp, 'zee', 'objects', 'sub'), { recursive: true })
    const ws = resolveWorkspace(tmp)
    await fs.writeFile(path.join(ws.objects, 'zebra.object.json'), validObject('zebra'))
    await fs.writeFile(path.join(ws.objects, 'sub', 'ant.object.json'), validObject('ant'))
    await fs.writeFile(path.join(ws.objects, 'bad.object.json'), JSON.stringify({ version: 99, id: 'bad' }))
    await fs.writeFile(path.join(ws.objects, 'notes.txt'), 'ignored')

    const index = await buildIndex(ws)
    expect(index.objects.map((o) => o.path)).toEqual([
      'objects/bad.object.json',
      'objects/sub/ant.object.json',
      'objects/zebra.object.json',
    ])
    expect(index.objects[0]).toMatchObject({ id: null, name: null, meshKind: null })
    expect(index.objects[0]!.error).toContain('version')
    expect(index.objects[1]).toEqual({ path: 'objects/sub/ant.object.json', id: 'ant', name: 'ant', error: null, meshKind: 'primitive' })
  })

  it('reports malformed JSON as an error entry and tolerates a missing objects folder', async () => {
    await fs.mkdir(path.join(tmp, 'zee', 'objects'), { recursive: true })
    const ws = resolveWorkspace(tmp)
    await fs.writeFile(path.join(ws.objects, 'x.object.json'), '{nope')
    const [entry] = (await buildIndex(ws)).objects
    expect(entry!.error).toBeTruthy()
    await fs.rm(ws.objects, { recursive: true })
    expect(await buildIndex(ws)).toEqual({ objects: [], scenes: [] })
  })
})

describe('buildIndex scenes', () => {
  it('lists scenes sorted with instance counts, and invalid ones with an error and 0 instances', async () => {
    await fs.mkdir(path.join(tmp, 'zee', 'scenes'), { recursive: true })
    const ws = resolveWorkspace(tmp)
    const inst = (id: string) => ({ id, object: `../objects/${id}.object.json` })
    await fs.writeFile(
      path.join(ws.scenes, 'b.scene.json'),
      JSON.stringify({ version: 1, id: 'b', name: 'Bee', instances: [inst('one'), inst('two')] }),
    )
    await fs.writeFile(path.join(ws.scenes, 'a.scene.json'), JSON.stringify({ version: 1, id: 'a', name: 'Ay' }))
    await fs.writeFile(path.join(ws.scenes, 'bad.scene.json'), JSON.stringify({ version: 1, id: 'bad', name: 'Bad', extra: 1 }))
    await fs.writeFile(path.join(ws.scenes, 'broken.scene.json'), '{nope')
    const { scenes } = await buildIndex(ws)
    expect(scenes.map((s) => s.path)).toEqual([
      'scenes/a.scene.json',
      'scenes/b.scene.json',
      'scenes/bad.scene.json',
      'scenes/broken.scene.json',
    ])
    expect(scenes[0]).toEqual({ path: 'scenes/a.scene.json', id: 'a', name: 'Ay', error: null, instances: 0 })
    expect(scenes[1]).toEqual({ path: 'scenes/b.scene.json', id: 'b', name: 'Bee', error: null, instances: 2 })
    expect(scenes[2]).toMatchObject({ id: null, name: null, instances: 0 })
    expect(scenes[2]!.error).toBeTruthy()
    expect(scenes[3]).toMatchObject({ id: null, instances: 0 })
    expect(scenes[3]!.error).toBeTruthy()
  })
})
