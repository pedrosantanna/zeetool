import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { hasModuleImports, imageSize } from '../src/budgets.js'
import { runInit } from '../src/commands/init.js'
import { runValidate } from '../src/commands/validate.js'
import { main } from '../src/index.js'

let tmp: string
beforeEach(async () => {
  tmp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'zee-budgets-')))
})
afterEach(async () => {
  await fs.rm(tmp, { recursive: true, force: true })
})

const obj = (id: string, mesh: unknown, materials: unknown[] = []) =>
  JSON.stringify({ version: 2, id, name: id, mesh, materials })

function png(w: number, h: number): Buffer {
  const b = Buffer.alloc(33)
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b)
  b.writeUInt32BE(13, 8)
  b.write('IHDR', 12, 'latin1')
  b.writeUInt32BE(w, 16)
  b.writeUInt32BE(h, 20)
  return b
}
function jpeg(w: number, h: number): Buffer {
  const b = Buffer.alloc(30)
  b.set([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0, 0, 0xff, 0xc0, 0x00, 0x0b, 0x08])
  b.writeUInt16BE(h, 13)
  b.writeUInt16BE(w, 15)
  return b
}

async function makeGlb(file: string, triangles: number, image?: Buffer): Promise<void> {
  const engineRequire = createRequire(createRequire(import.meta.url).resolve('@zee-tool/engine/package.json'))
  const { Document, NodeIO } = engineRequire('@gltf-transform/core')
  const doc = new Document()
  const buf = doc.createBuffer()
  const pos = doc
    .createAccessor()
    .setType('VEC3')
    .setBuffer(buf)
    .setArray(new Float32Array(triangles * 9))
  const prim = doc.createPrimitive().setAttribute('POSITION', pos)
  const mesh = doc.createMesh().addPrimitive(prim)
  const node = doc.createNode().setMesh(mesh)
  doc.createScene().addChild(node)
  if (image) {
    const tex = doc.createTexture('albedo').setImage(new Uint8Array(image)).setMimeType('image/png')
    const mat = doc.createMaterial().setBaseColorTexture(tex)
    prim.setMaterial(mat)
  }
  await fs.writeFile(file, await new NodeIO().writeBinary(doc))
}

describe('validate budgets', () => {
  it('flags a primitive over a custom triangle budget and passes under the default', async () => {
    const ws = await runInit({ cwd: tmp })
    await fs.writeFile(path.join(ws.objects, 'ball.object.json'), obj('ball', { kind: 'primitive', primitive: 'sphere', segments: 32 }))
    expect((await runValidate({ cwd: tmp, workspace: ws })).ok).toBe(true)
    const r = await runValidate({ cwd: tmp, workspace: ws, maxTris: 100 })
    expect(r.ok).toBe(false)
    expect(r.problems[0]?.message).toMatch(/^over budget: \d+ triangles \(max 100\)$/)
  })

  it('counts procedural meshes', async () => {
    const ws = await runInit({ cwd: tmp })
    await fs.writeFile(
      path.join(ws.objects, 'p.object.json'),
      obj('p', { kind: 'procedural', root: { op: 'primitive', primitive: 'box' } }),
    )
    const r = await runValidate({ cwd: tmp, workspace: ws, maxTris: 5 })
    expect(r.problems[0]?.message).toBe('over budget: 12 triangles (max 5)')
  })

  it('counts GLB triangles and embedded image sizes', async () => {
    const ws = await runInit({ cwd: tmp })
    await makeGlb(path.join(ws.objects, 'm.glb'), 20, png(8192, 16))
    await fs.writeFile(path.join(ws.objects, 'm.object.json'), obj('m', { kind: 'glb', src: 'm.glb' }))
    const r = await runValidate({ cwd: tmp, workspace: ws, maxTris: 10 })
    const messages = r.problems.map((p) => p.message)
    expect(messages).toContain('over budget: 20 triangles (max 10)')
    expect(messages).toContain('texture m.glb#albedo is 8192×16 (max 4096)')
  })

  it('checks texture params against --max-texture and reports missing textures', async () => {
    const ws = await runInit({ cwd: tmp })
    await fs.writeFile(path.join(ws.objects, 'wood.png'), png(512, 256))
    await fs.writeFile(path.join(ws.objects, 'sky.jpg'), jpeg(100, 2000))
    await fs.writeFile(
      path.join(ws.objects, 't.object.json'),
      obj('t', { kind: 'primitive', primitive: 'box' }, [
        { id: 'a', preset: 'pbr', params: { map: './wood.png', other: './sky.jpg', miss: './gone.png', color: '#ffffff' } },
      ]),
    )
    const r = await runValidate({ cwd: tmp, workspace: ws, maxTexture: 1024 })
    const messages = r.problems.map((p) => p.message)
    expect(messages).toContain('texture ./sky.jpg is 100×2000 (max 1024)')
    expect(messages).toContain('missing file: ./gone.png')
    expect(messages.some((m) => m.includes('wood.png'))).toBe(false)
  })

  it('validates shader modules without executing them', async () => {
    const ws = await runInit({ cwd: tmp })
    await fs.writeFile(path.join(ws.objects, 'ok.tsl.js'), '// import x from "y"\nexport default () => "import a from b"\n')
    await fs.writeFile(path.join(ws.objects, 'bad.tsl.js'), "import { a } from './a.js'\nexport default a\n")
    await fs.writeFile(
      path.join(ws.objects, 's.object.json'),
      obj('s', { kind: 'primitive', primitive: 'box' }, [
        { id: 'ok', module: './ok.tsl.js', params: {} },
        { id: 'bad', module: './bad.tsl.js', params: {} },
        { id: 'none', module: './none.tsl.js', params: {} },
      ]),
    )
    const r = await runValidate({ cwd: tmp, workspace: ws })
    expect(r.problems.map((p) => p.message).sort()).toEqual([
      'module ./bad.tsl.js must not import other modules',
      'module ./none.tsl.js not found',
    ])
  })

  it('builds model modules to count triangles and rejects imports or missing modules', async () => {
    const ws = await runInit({ cwd: tmp })
    await fs.writeFile(
      path.join(ws.objects, 'crate.model.js'),
      "export default (kit, params) => kit.group([kit.block(1, 1, 1, kit.palette.butter[300], [0, 0, 0]), kit.block(1, params.h ?? 1, 1, '#ffffff', [2, 0, 0])])\n",
    )
    await fs.writeFile(path.join(ws.objects, 'bad.model.js'), "import * as THREE from 'three'\nexport default () => new THREE.Group()\n")
    await fs.writeFile(path.join(ws.objects, 'crate.object.json'), obj('crate', { kind: 'model', module: './crate.model.js', params: { h: 2 } }))
    await fs.writeFile(path.join(ws.objects, 'bad.object.json'), obj('bad', { kind: 'model', module: './bad.model.js' }))
    await fs.writeFile(path.join(ws.objects, 'gone.object.json'), obj('gone', { kind: 'model', module: './gone.model.js' }))
    const r = await runValidate({ cwd: tmp, workspace: ws, maxTris: 20 })
    expect(r.problems.map((p) => `${path.basename(p.path)}: ${p.message}`).sort()).toEqual([
      'bad.object.json: module ./bad.model.js must not import other modules',
      'crate.object.json: over budget: 24 triangles (max 20)',
      'gone.object.json: module ./gone.model.js not found',
    ])
  })

  it('--json prints only the result and sets the exit code', async () => {
    const ws = await runInit({ cwd: tmp })
    await fs.writeFile(path.join(ws.objects, 'ball.object.json'), obj('ball', { kind: 'primitive', primitive: 'sphere' }))
    const lines: string[] = []
    const errs: string[] = []
    const log = console.log
    const err = console.error
    console.log = (...a: unknown[]) => void lines.push(a.join(' '))
    console.error = (...a: unknown[]) => void errs.push(a.join(' '))
    const cwd = process.cwd()
    try {
      process.chdir(tmp)
      const code = await main(['validate', '--json', '--max-tris', '10'])
      expect(code).toBe(2)
      const code2 = await main(['validate', '--json'])
      expect(code2).toBe(0)
    } finally {
      process.chdir(cwd)
      console.log = log
      console.error = err
    }
    expect(errs).toEqual([])
    const first = JSON.parse(lines[0] as string)
    expect(first).toMatchObject({ ok: false, objects: 2, scenes: 0 })
    expect(first.problems[0].message).toContain('over budget')
    expect(JSON.parse(lines[1] as string)).toEqual({ ok: true, problems: [], objects: 2, scenes: 0 })
  })
})

describe('helpers', () => {
  it('reads PNG and JPEG sizes', () => {
    expect(imageSize(png(3, 4))).toEqual({ width: 3, height: 4 })
    expect(imageSize(jpeg(5, 6))).toEqual({ width: 5, height: 6 })
    expect(imageSize(Buffer.from('nope'))).toBeNull()
  })
  it('scans imports ignoring comments and strings', () => {
    expect(hasModuleImports("import a from 'b'")).toBe(true)
    expect(hasModuleImports("export * from './x.js'")).toBe(true)
    expect(hasModuleImports('const x = await import("y")')).toBe(true)
    expect(hasModuleImports('// import a from "b"\n/* import c */ const s = "import q from w"; export default s')).toBe(false)
    expect(hasModuleImports('const important = 1; obj.import(2)')).toBe(false)
  })
})
