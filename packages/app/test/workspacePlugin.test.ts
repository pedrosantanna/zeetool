import { promises as fsp } from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createServer, type ViteDevServer } from 'vite'
import { defaultObjectFile, defaultSceneFile, serializeObjectFile, serializeSceneFile, type WorkspacePaths } from '@zee-tool/engine'
import { workspacePlugin } from '../src/vite/workspacePlugin'

let tmp: string
let ws: WorkspacePaths
let server: ViteDevServer
let base: string

const box = (id: string) => defaultObjectFile(id, id.toUpperCase(), { kind: 'primitive', primitive: 'box' })

async function writeObject(rel: string, id: string): Promise<void> {
  const file = path.join(ws.root, rel)
  await fsp.mkdir(path.dirname(file), { recursive: true })
  await fsp.writeFile(file, serializeObjectFile(box(id)))
}

beforeEach(async () => {
  tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'zee-plugin-'))
  const root = path.join(tmp, 'zee')
  ws = {
    root,
    objects: path.join(root, 'objects'),
    scenes: path.join(root, 'scenes'),
    shaders: path.join(root, 'shaders'),
    presets: path.join(root, 'presets'),
    renders: path.join(root, 'renders'),
    skills: path.join(root, 'skills'),
    config: path.join(root, 'zee.config.ts'),
  }
  for (const dir of [ws.objects, ws.scenes, ws.shaders, ws.presets, ws.renders, ws.skills]) {
    await fsp.mkdir(dir, { recursive: true })
  }
  await writeObject('objects/alpha.object.json', 'alpha')
  await writeObject('objects/beta.object.json', 'beta')
  server = await createServer({
    root: tmp,
    configFile: false,
    plugins: [workspacePlugin(ws)],
    server: { port: 0, strictPort: false },
    logLevel: 'silent',
  })
  await server.listen()
  base = server.resolvedUrls!.local[0]!.replace(/\/$/, '')
})

afterEach(async () => {
  await server.close()
  await fsp.rm(tmp, { recursive: true, force: true })
})

describe('workspacePlugin', () => {
  it('GET /__zee/index lists the objects', async () => {
    const res = await fetch(`${base}/__zee/index`)
    expect(res.status).toBe(200)
    const body = (await res.json()) as { objects: { path: string; id: string; error: null; meshKind: string }[]; scenes: unknown[] }
    expect(body.scenes).toEqual([])
    expect(body.objects.map((o) => [o.path, o.id, o.error, o.meshKind])).toEqual([
      ['objects/alpha.object.json', 'alpha', null, 'primitive'],
      ['objects/beta.object.json', 'beta', null, 'primitive'],
    ])
  })

  it('GET /__zee/index lists scenes with instance counts and errors', async () => {
    const scene = defaultSceneFile('shot', 'Shot')
    await fsp.writeFile(path.join(ws.scenes, 'shot.scene.json'), serializeSceneFile(scene))
    await fsp.writeFile(path.join(ws.scenes, 'bad.scene.json'), '{ nope')
    const body = (await (await fetch(`${base}/__zee/index`)).json()) as {
      scenes: { path: string; id: string | null; error: string | null; instances: number }[]
    }
    expect(body.scenes.map((s) => [s.path, s.id, s.instances, s.error === null])).toEqual([
      ['scenes/bad.scene.json', null, 0, false],
      ['scenes/shot.scene.json', 'shot', 0, true],
    ])
  })

  it('PUT of an invalid scene returns 422 and leaves the file untouched; a valid one is canonicalized', async () => {
    const rel = 'scenes/shot.scene.json'
    const bad = await fetch(`${base}/__zee/file/${rel}`, { method: 'PUT', body: JSON.stringify({ version: 1, id: 'shot', name: 'S', extra: 1 }) })
    expect(bad.status).toBe(422)
    await expect(fsp.stat(path.join(ws.root, rel))).rejects.toThrow()
    const messy = JSON.stringify({ name: 'Shot', id: 'shot', version: 1 })
    const ok = await fetch(`${base}/__zee/file/${rel}`, { method: 'PUT', body: messy })
    expect(ok.status).toBe(200)
    expect(await fsp.readFile(path.join(ws.root, rel), 'utf8')).toBe(serializeSceneFile(defaultSceneFile('shot', 'Shot')))
  })

  it('delivers scene-changed for a new scene file and scene-removed on unlink', { timeout: 8000 }, async () => {
    const ws0 = new WebSocket(base.replace('http', 'ws'), 'vite-hmr')
    await new Promise<void>((resolve, reject) => {
      ws0.addEventListener('open', () => resolve())
      ws0.addEventListener('error', () => reject(new Error('ws error')))
    })
    const wait = (type: string) =>
      new Promise<void>((resolve) => {
        ws0.addEventListener('message', (m) => {
          const msg = JSON.parse(String(m.data)) as { event?: string; data?: { type: string; path: string } }
          if (msg.event === 'zee:workspace' && msg.data?.type === type && msg.data.path === 'scenes/new.scene.json') resolve()
        })
      })
    await new Promise((r) => setTimeout(r, 750))
    const changed = wait('scene-changed')
    const file = path.join(ws.scenes, 'new.scene.json')
    await fsp.writeFile(file, serializeSceneFile(defaultSceneFile('new', 'New')))
    await changed
    const removed = wait('scene-removed')
    await fsp.unlink(file)
    await removed
    ws0.close()
  })

  it('GET of a traversal path returns 404', async () => {
    const res = await fetch(`${base}/__zee/file/..%2Fpackage.json`)
    expect(res.status).toBe(404)
    await fsp.writeFile(path.join(tmp, 'package.json'), '{}')
    const res2 = await fetch(`${base}/__zee/file/..%2Fpackage.json`)
    expect(res2.status).toBe(404)
  })

  it('PUT of invalid content returns 422 and leaves the file untouched', async () => {
    const rel = 'objects/alpha.object.json'
    const before = await fsp.readFile(path.join(ws.root, rel), 'utf8')
    const res = await fetch(`${base}/__zee/file/${rel}`, { method: 'PUT', body: '{ not json' })
    expect(res.status).toBe(422)
    expect(typeof ((await res.json()) as { error: string }).error).toBe('string')
    const res2 = await fetch(`${base}/__zee/file/${rel}`, { method: 'PUT', body: '{"version":1}' })
    expect(res2.status).toBe(422)
    expect(await fsp.readFile(path.join(ws.root, rel), 'utf8')).toBe(before)
  })

  it('PUT of a valid object writes the canonical serialization', async () => {
    const rel = 'objects/gamma.object.json'
    const file = box('gamma')
    const messy = JSON.stringify({ name: file.name, id: file.id, mesh: file.mesh, version: 1, transform: file.transform, materials: [], rig: null, deformers: [], animations: [] })
    const res = await fetch(`${base}/__zee/file/${rel}`, { method: 'PUT', body: messy })
    expect(res.status).toBe(200)
    expect(await fsp.readFile(path.join(ws.root, rel), 'utf8')).toBe(serializeObjectFile(file))
  })

  it('PUT answers the stored text', async () => {
    const rel = 'objects/delta.object.json'
    const file = box('delta')
    const messy = JSON.stringify({ name: file.name, id: file.id, mesh: file.mesh, version: 1, transform: file.transform, materials: [], rig: null, deformers: [], animations: [] })
    const res = await fetch(`${base}/__zee/file/${rel}`, { method: 'PUT', body: messy })
    expect(res.status).toBe(200)
    const body = (await res.json()) as { text: string }
    expect(body.text).toBe(serializeObjectFile(file))
    expect(body.text).toBe(await fsp.readFile(path.join(ws.root, rel), 'utf8'))
  })

  it('PUT with a traversal path returns 400', async () => {
    const res = await fetch(`${base}/__zee/file/..%2Fevil.txt`, { method: 'PUT', body: 'x' })
    expect(res.status).toBe(400)
    await expect(fsp.stat(path.join(tmp, 'evil.txt'))).rejects.toThrow()
  })

  it('GET /__zee/asset serves content types by extension', async () => {
    await fsp.writeFile(path.join(ws.objects, 'model.glb'), Buffer.from([1, 2, 3]))
    const res = await fetch(`${base}/__zee/asset/objects/model.glb`)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('model/gltf-binary')
    expect([...new Uint8Array(await res.arrayBuffer())]).toEqual([1, 2, 3])
  })

  it('delivers an object-changed event over the Vite ws within 2 s of a new file', { timeout: 6000 }, async () => {
    const ws0 = new WebSocket(base.replace('http', 'ws'), 'vite-hmr')
    await new Promise<void>((resolve, reject) => {
      ws0.addEventListener('open', () => resolve())
      ws0.addEventListener('error', () => reject(new Error('ws error')))
    })
    const received = new Promise<{ at: number; data: { type: string; path: string } }>((resolve) => {
      ws0.addEventListener('message', (m) => {
        const msg = JSON.parse(String(m.data)) as { event?: string; data?: { type: string; path: string } }
        // fsevents may still deliver late events for files written before the watch started
        // (alpha/beta from beforeEach), so wait for the one this test writes.
        if (
          msg.event === 'zee:workspace' &&
          msg.data?.type === 'object-changed' &&
          msg.data.path === 'objects/delta.object.json'
        ) {
          resolve({ at: Date.now(), data: msg.data })
        }
      })
    })
    // chokidar ignores files added before its initial scan completes (ignoreInitial), and fsevents
    // can take a few hundred ms on a loaded machine; wait generously, then measure delivery.
    await new Promise((r) => setTimeout(r, 750))
    const start = Date.now()
    await writeObject('objects/delta.object.json', 'delta')
    const { at, data } = await received
    ws0.close()
    expect(data.path).toBe('objects/delta.object.json')
    expect(at - start).toBeLessThan(2000)
  })

  it('serves *.model.js as JavaScript and delivers model-changed when it changes', { timeout: 8000 }, async () => {
    const rel = 'objects/illustrations/box.model.js'
    const file = path.join(ws.root, rel)
    await fsp.mkdir(path.dirname(file), { recursive: true })
    await fsp.writeFile(file, 'export default (kit) => kit.group([])\n')
    const res = await fetch(`${base}/__zee/asset/${rel}`)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('text/javascript')
    expect(await res.text()).toContain('export default')

    const ws0 = new WebSocket(base.replace('http', 'ws'), 'vite-hmr')
    await new Promise<void>((resolve, reject) => {
      ws0.addEventListener('open', () => resolve())
      ws0.addEventListener('error', () => reject(new Error('ws error')))
    })
    const received = new Promise<{ type: string; path: string }>((resolve) => {
      ws0.addEventListener('message', (m) => {
        const msg = JSON.parse(String(m.data)) as { event?: string; data?: { type: string; path: string } }
        if (msg.event === 'zee:workspace' && msg.data?.type === 'model-changed') resolve(msg.data)
      })
    })
    await new Promise((r) => setTimeout(r, 750))
    await fsp.writeFile(file, 'export default (kit) => kit.group([kit.box(1, 1, 1, "#ffffff")])\n')
    expect(await received).toEqual({ type: 'model-changed', path: rel })
    ws0.close()
  })

  it('GET /__zee/builtin serves engine assets as image/png', async () => {
    const res = await fetch(`${base}/__zee/builtin/matcaps/clay.png`)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('image/png')
    const pkg = createRequire(import.meta.url).resolve('@zee-tool/engine/package.json')
    const expected = await fsp.readFile(path.join(path.dirname(pkg), 'assets/matcaps/clay.png'))
    expect(Buffer.from(await res.arrayBuffer()).equals(expected)).toBe(true)
  })

  it('GET /__zee/builtin traversal returns 404', async () => {
    const res = await fetch(`${base}/__zee/builtin/..%2Fpackage.json`)
    expect(res.status).toBe(404)
  })

  it('PUT writes binary bodies unchanged', async () => {
    const bytes = Buffer.from([0, 255, 1, 254])
    const res = await fetch(`${base}/__zee/file/renders/x.bin`, { method: 'PUT', body: bytes })
    expect(res.status).toBe(204)
    expect((await fsp.readFile(path.join(ws.root, 'renders/x.bin'))).equals(bytes)).toBe(true)
  })

  it('rejects a cross-origin request with 403 and leaves the file untouched', async () => {
    const rel = 'objects/alpha.object.json'
    const before = await fsp.readFile(path.join(ws.root, rel), 'utf8')
    const res = await fetch(`${base}/__zee/file/${rel}`, {
      method: 'PUT',
      body: '{}',
      headers: { Origin: 'http://evil.test' },
    })
    expect(res.status).toBe(403)
    expect(await fsp.readFile(path.join(ws.root, rel), 'utf8')).toBe(before)
    const get = await fetch(`${base}/__zee/index`, { headers: { Origin: 'http://evil.test' } })
    expect(get.status).toBe(403)
  })

  describe('GET /__zee/config', () => {
    const get = async () => (await (await fetch(`${base}/__zee/config`)).json()) as { config: unknown; problems: string[]; error: string | null }

    it('returns an empty config when the file is missing', async () => {
      expect(await get()).toEqual({ config: {}, problems: [], error: null })
    })

    it('loads and validates a TypeScript config', async () => {
      await fsp.writeFile(ws.config, 'const budgets: { maxTriangles: number } = { maxTriangles: 9 }\nexport default { budgets, nope: 1 }\n')
      const body = await get()
      expect(body.error).toBeNull()
      expect(body.config).toEqual({ budgets: { maxTriangles: 9 } })
      expect(body.problems).toEqual(['unknown key "nope"'])
    })

    it('reports a throwing module and recovers after the file is fixed', async () => {
      await fsp.writeFile(ws.config, "throw new Error('boom')\nexport default {}\n")
      const bad = await get()
      expect(bad.error).toContain('boom')
      expect(bad.config).toEqual({})
      await fsp.writeFile(ws.config, 'export default { budgets: { maxTexture: 64 } }\n')
      expect(await get()).toEqual({ config: { budgets: { maxTexture: 64 } }, problems: [], error: null })
    })

    it('reports a syntax error', async () => {
      await fsp.writeFile(ws.config, 'export default {{{\n')
      const body = await get()
      expect(body.error).toBeTruthy()
      expect(body.config).toEqual({})
    })

    it('rejects cross-origin requests', async () => {
      const res = await fetch(`${base}/__zee/config`, { headers: { Origin: 'http://evil.example' } })
      expect(res.status).toBe(403)
    })
  })
})
