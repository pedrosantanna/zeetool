import fs from 'node:fs/promises'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { main, parseArgs } from '../src/index.js'
import { runInit } from '../src/commands/init.js'
import { parseRenderTime, resolveRenderTarget, resolveTarget, runRender } from '../src/commands/render.js'
import { defaultSceneFile, serializeSceneFile, type SceneFile } from '@zee-tool/engine'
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

async function writeScene(root: string, id: string, scene?: Partial<SceneFile>): Promise<string> {
  const file = { ...defaultSceneFile(id, id), ...scene }
  await fs.mkdir(path.join(root, 'scenes'), { recursive: true })
  const p = path.join(root, 'scenes', `${id}.scene.json`)
  await fs.writeFile(p, serializeSceneFile(file))
  return p
}

describe('resolveTarget (scenes)', () => {
  it('resolves scene ids and paths, objects win on id clashes, --scene forces scenes', async () => {
    const ws = await runInit({ cwd: tmp })
    await writeScene(ws.root, 'intro')
    await writeScene(ws.root, 'sample-cube')
    const index = await buildIndex(ws)
    expect(resolveTarget(ws, index, 'intro')).toEqual({ kind: 'scene', id: 'intro', path: 'scenes/intro.scene.json' })
    expect(resolveTarget(ws, index, 'scenes/intro.scene.json').kind).toBe('scene')
    expect(resolveTarget(ws, index, 'zee/scenes/intro.scene.json', tmp).path).toBe('scenes/intro.scene.json')
    expect(resolveTarget(ws, index, 'sample-cube').kind).toBe('object')
    expect(resolveTarget(ws, index, 'sample-cube', process.cwd(), true)).toMatchObject({
      kind: 'scene',
      path: 'scenes/sample-cube.scene.json',
    })
    expect(() => resolveTarget(ws, index, 'ghost', process.cwd(), true)).toThrow('No scene "ghost" in the workspace')
    expect(() => resolveTarget(ws, index, 'sample-cube.object', process.cwd(), true)).toThrow('No scene')
  })

  it('rejects a scene with schema errors', async () => {
    const ws = await runInit({ cwd: tmp })
    await fs.mkdir(ws.scenes, { recursive: true })
    await fs.writeFile(path.join(ws.scenes, 'bad.scene.json'), '{ not json')
    const index = await buildIndex(ws)
    expect(() => resolveTarget(ws, index, 'scenes/bad.scene.json')).toThrow('scenes/bad.scene.json')
  })
})

describe('parseRenderTime', () => {
  it('accepts non-negative finite seconds', () => {
    expect(parseRenderTime('0')).toBe(0)
    expect(parseRenderTime('1.5')).toBe(1.5)
  })
  it('rejects junk and negatives', () => {
    for (const bad of ['abc', '-1', '', 'Infinity', '1e999']) expect(() => parseRenderTime(bad)).toThrow('--time')
  })
})

describe('parseArgs render', () => {
  it('collects scene, time and browser options', () => {
    const r = parseArgs(['render', 'intro', '--scene', '--preset', 'gif-square', '--time', '2', '--browser', 'chrome'])
    expect(r.options).toMatchObject({ scene: true, time: '2', browser: 'chrome', preset: 'gif-square' })
  })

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

  it('exits 2 on export-mode flags with an image preset or bad export-mode values', async () => {
    const ws = await runInit({ cwd: tmp })
    const err = spy()
    const base = ['--workspace', ws.root]
    expect(await main(['render', 'sample-cube', '--preset', 'hd', '--orbit', 'turntable', ...base])).toBe(2)
    expect(err.mock.calls.map((c) => String(c[0])).join('\n')).toContain('need a video or GIF preset')
    expect(await main(['render', 'sample-cube', '--preset', 'gif-square', '--duration', '7', ...base])).toBe(2)
    expect(await main(['render', 'sample-cube', '--preset', 'gif-square', '--orbit', 'spin', ...base])).toBe(2)
    expect(await main(['render', 'sample-cube', '--preset', 'gif-square', '--fps', '24', ...base])).toBe(2)
    expect(await main(['render', 'sample-cube', '--preset', 'gif-square', '--quality', 'ultra', ...base])).toBe(2)
    expect(await main(['render', 'sample-cube', '--preset', 'gif-square', '--proportion', '3:2', ...base])).toBe(2)
    expect(await main(['render', 'sample-cube', '--preset', 'hd-30', '--transparent', ...base])).toBe(2)
    expect(err.mock.calls.map((c) => String(c[0])).join('\n')).toContain('MP4 (H.264) cannot be transparent')
  })

  it('lists video presets with image presets for an unknown preset', async () => {
    const err = spy()
    expect(await main(['render', 'hero', '--preset', 'nope'])).toBe(2)
    expect(err.mock.calls.map((c) => String(c[0])).join('\n')).toContain('gif-square')
  })

  it('exits 2 on a bad --time, a bad --browser or --time with a video preset', async () => {
    const ws = await runInit({ cwd: tmp })
    await writeScene(ws.root, 'intro')
    spy()
    const base = ['--workspace', ws.root]
    expect(await main(['render', 'intro', '--preset', 'hd', '--time', 'abc', ...base])).toBe(2)
    expect(await main(['render', 'intro', '--preset', 'hd', '--browser', 'firefox', ...base])).toBe(2)
    expect(await main(['render', 'intro', '--preset', 'hd-30', '--time', '1', ...base])).toBe(2)
  })

  it('exits 2 on an unknown scene with --scene', async () => {
    const ws = await runInit({ cwd: tmp })
    const err = spy()
    expect(await main(['render', 'ghost', '--scene', '--preset', 'hd', '--workspace', ws.root])).toBe(2)
    expect(err.mock.calls.map((c) => String(c[0])).join('\n')).toContain('No scene "ghost" in the workspace')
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

  async function sceneWorkspace(): Promise<string> {
    const ws = await runInit({ cwd: tmp })
    const base = defaultSceneFile('spin', 'Spin')
    await writeScene(ws.root, 'spin', {
      instances: [
        { id: 'a', object: '../objects/sample-cube.object.json', transform: { position: [-0.8, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] }, visible: true },
        { id: 'b', object: '../objects/sample-cube.object.json', transform: { position: [0.8, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] }, visible: true },
      ],
      timeline: {
        ...base.timeline,
        duration: 1,
        fps: 24,
        loop: false,
        tracks: [
          { target: 'instance:a.rotation', keys: [{ t: 0, value: [0, 0, 0], ease: 'linear' }, { t: 1, value: [0, 180, 0], ease: 'linear' }] },
        ],
      },
    })
    return ws.root
  }

  it.skipIf(!process.env.ZEE_CHROMIUM_PATH)(
    'renders a scene PNG at 1080x1080',
    async () => {
      await sceneWorkspace()
      const outcome = await runRender({ cwd: tmp, target: 'spin', preset: 'instagram-post', time: 0.5 })
      expect(outcome).toMatchObject({ width: 1080, height: 1080 })
      expect(outcome.file).toBe(path.join(tmp, 'zee', 'renders', 'spin-instagram-post.png'))
      const buf = await fs.readFile(outcome.file)
      expect(buf.subarray(1, 4).toString()).toBe('PNG')
    },
    120_000,
  )

  it.skipIf(!process.env.ZEE_CHROMIUM_PATH)(
    'renders a gif-square GIF with frameCount frames',
    async () => {
      await sceneWorkspace()
      const outcome = await runRender({ cwd: tmp, target: 'spin', preset: 'gif-square' })
      expect(outcome.file).toBe(path.join(tmp, 'zee', 'renders', 'spin-gif-square.gif'))
      const buf = await fs.readFile(outcome.file)
      expect(buf.subarray(0, 6).toString()).toMatch(/^GIF8[79]a$/)
      expect(buf.readUInt16LE(6)).toBe(600)
      expect(buf.readUInt16LE(8)).toBe(600)
      expect(countGifFrames(buf)).toBe(15) // round(1 s x 15 fps)
    },
    240_000,
  )
})

/** Walks GIF blocks, counting image descriptors (0x2C). */
function countGifFrames(buf: Buffer): number {
  let pos = 13
  if (buf[10]! & 0x80) pos += 3 * (1 << ((buf[10]! & 7) + 1))
  let frames = 0
  while (pos < buf.length) {
    const b = buf[pos++]
    if (b === 0x3b) break
    if (b === 0x21) {
      pos++
      while (buf[pos] !== 0) pos += buf[pos]! + 1
      pos++
    } else if (b === 0x2c) {
      frames++
      const flags = buf[pos + 8]!
      pos += 9
      if (flags & 0x80) pos += 3 * (1 << ((flags & 7) + 1))
      pos++ // LZW min code size
      while (buf[pos] !== 0) pos += buf[pos]! + 1
      pos++
    } else break
  }
  return frames
}
