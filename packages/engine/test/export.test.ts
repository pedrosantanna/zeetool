import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
import {
  AnimationClip,
  Bone,
  BoxGeometry,
  Color,
  Float32BufferAttribute,
  GridHelper,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PointLight,
  QuaternionKeyframeTrack,
  Quaternion,
  Skeleton,
  SkinnedMesh,
  Uint16BufferAttribute,
  type Object3D,
} from 'three'
import { MeshPhysicalNodeMaterial, MeshToonNodeMaterial } from 'three/webgpu'
import { beforeAll, describe, expect, it } from 'vitest'
import { EXPORT_FORMATS, exportFileName, isExportFormat } from '../src/export/formats.js'
import { exportRoot, plainUserData, toExportMaterial } from '../src/export/exportObject.js'
import { buildProcedural } from '../src/mesh/procedural.js'

// GLTFExporter reads its buffers through FileReader; Node 22 has Blob but no FileReader.
beforeAll(() => {
  if (typeof (globalThis as { FileReader?: unknown }).FileReader === 'undefined') {
    class NodeFileReader {
      result: ArrayBuffer | string | null = null
      onloadend: (() => void) | null = null
      readAsArrayBuffer(blob: Blob): void {
        void blob.arrayBuffer().then((b) => {
          this.result = b
          this.onloadend?.()
        })
      }
      readAsDataURL(blob: Blob): void {
        void blob.arrayBuffer().then((b) => {
          this.result = `data:${blob.type || 'application/octet-stream'};base64,${Buffer.from(b).toString('base64')}`
          this.onloadend?.()
        })
      }
    }
    ;(globalThis as unknown as { FileReader: unknown }).FileReader = NodeFileReader
  }
  // PLYExporter schedules its callback with requestAnimationFrame.
  const g = globalThis as unknown as { requestAnimationFrame?: (cb: () => void) => unknown }
  g.requestAnimationFrame ??= (cb) => setTimeout(cb, 0)
})

const available = await (async () => {
  try {
    // @ts-ignore -- optional until installed
    await import('@gltf-transform/functions')
    // @ts-ignore -- optional until installed
    await import('@gltf-transform/extensions')
    // @ts-ignore -- optional until installed
    await import('meshoptimizer')
    return true
  } catch {
    return false
  }
})()

function triangles(geo: { index: { count: number } | null; getAttribute(n: string): { count: number } }): number {
  return (geo.index ? geo.index.count : geo.getAttribute('position').count) / 3
}

function twoBoneMesh(): { root: Group; clip: AnimationClip } {
  const geo = new BoxGeometry(1, 2, 1, 1, 4, 1)
  const pos = geo.getAttribute('position')
  const skinIndex: number[] = []
  const skinWeight: number[] = []
  for (let i = 0; i < pos.count; i++) {
    const t = Math.min(1, Math.max(0, pos.getY(i) / 2 + 0.5))
    skinIndex.push(0, 1, 0, 0)
    skinWeight.push(1 - t, t, 0, 0)
  }
  geo.setAttribute('skinIndex', new Uint16BufferAttribute(skinIndex, 4))
  geo.setAttribute('skinWeight', new Float32BufferAttribute(skinWeight, 4))
  const b0 = new Bone()
  b0.name = 'hip'
  b0.position.y = -1
  const b1 = new Bone()
  b1.name = 'spine'
  b1.position.y = 1
  b0.add(b1)
  const mesh = new SkinnedMesh(geo, new MeshStandardMaterial({ color: '#336699' }))
  mesh.name = 'body'
  mesh.add(b0)
  mesh.bind(new Skeleton([b0, b1]))
  const root = new Group()
  root.name = 'character'
  root.add(mesh)
  const q = new Quaternion().setFromAxisAngle({ x: 0, y: 0, z: 1 } as never, 0.5)
  const clip = new AnimationClip('walk', 1, [
    new QuaternionKeyframeTrack('spine.quaternion', [0, 0.5, 1], [0, 0, 0, 1, q.x, q.y, q.z, q.w, 0, 0, 0, 1]),
  ])
  return { root, clip }
}

async function readGlb(blob: Blob) {
  await MeshoptDecoder.ready
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
  return io.readBinary(new Uint8Array(await blob.arrayBuffer()))
}

function counts(doc: Awaited<ReturnType<typeof readGlb>>) {
  const root = doc.getRoot()
  let tris = 0
  let prims = 0
  for (const mesh of root.listMeshes()) {
    for (const p of mesh.listPrimitives()) {
      prims++
      const idx = p.getIndices()
      tris += (idx ? idx.getCount() : (p.getAttribute('POSITION')?.getCount() ?? 0)) / 3
    }
  }
  return { meshes: root.listMeshes().length, prims, tris, skins: root.listSkins().length, anims: root.listAnimations().length }
}

describe('formats', () => {
  it('lists the six formats with capabilities', () => {
    expect(EXPORT_FORMATS.map((f) => f.id)).toEqual(['glb', 'gltf', 'obj', 'stl', 'ply', 'usdz'])
    const byId = Object.fromEntries(EXPORT_FORMATS.map((f) => [f.id, f]))
    expect(byId.glb).toMatchObject({ extension: 'glb', mime: 'model/gltf-binary', animation: true, materials: true })
    expect(byId.gltf).toMatchObject({ extension: 'gltf', mime: 'model/gltf+json', animation: true })
    expect(byId.obj.animation).toBe(false)
    expect(byId.stl.materials).toBe(false)
    expect(byId.usdz.animation).toBe(false)
  })
  it('builds file names and guards ids', () => {
    expect(exportFileName('sample-cube', 'glb')).toBe('sample-cube.glb')
    expect(exportFileName('hero', 'usdz')).toBe('hero.usdz')
    expect(isExportFormat('ply')).toBe(true)
    expect(isExportFormat('fbx')).toBe(false)
  })
})

describe('GLB round trip (RF1)', () => {
  it('box: same mesh, primitive and triangle counts', async () => {
    const geo = new BoxGeometry(1, 1, 1)
    const root = new Group()
    root.add(new Mesh(geo, new MeshStandardMaterial()))
    const { blob, warnings } = await exportRoot(root, 'glb', { optimize: 'none' })
    expect(warnings).toEqual([])
    expect(blob.type).toBe('model/gltf-binary')
    const c = counts(await readGlb(blob))
    expect(c).toEqual({ meshes: 1, prims: 1, tris: triangles(geo), skins: 0, anims: 0 })
  })

  it('CSG mesh: same triangle count', async () => {
    const { geometry } = buildProcedural({
      op: 'subtract',
      a: { op: 'primitive', primitive: 'box', size: [1, 1, 1] },
      b: { op: 'primitive', primitive: 'sphere', size: [0.8, 0.8, 0.8], segments: 12 },
    })
    const expected = triangles(geometry)
    expect(expected).toBeGreaterThan(12)
    const root = new Group()
    root.add(new Mesh(geometry, new MeshStandardMaterial()))
    const { blob } = await exportRoot(root, 'glb', { optimize: 'none' })
    const c = counts(await readGlb(blob))
    expect(c.meshes).toBe(1)
    expect(c.prims).toBe(1)
    expect(c.tris).toBe(expected)
  })

  it('skinned two-bone mesh with a clip: skin and animation counts', async () => {
    const { root, clip } = twoBoneMesh()
    const mesh = root.children[0] as SkinnedMesh
    const expected = triangles(mesh.geometry)
    const { blob, warnings } = await exportRoot(root, 'glb', { optimize: 'none', animations: [clip] })
    expect(warnings).toEqual([])
    const doc = await readGlb(blob)
    const c = counts(doc)
    expect(c).toEqual({ meshes: 1, prims: 1, tris: expected, skins: 1, anims: 1 })
    expect(doc.getRoot().listSkins()[0].listJoints()).toHaveLength(2)
    expect(doc.getRoot().listAnimations()[0].getName()).toBe('walk')
  })

  it('gltf (JSON) embeds the buffer and parses back', async () => {
    const root = new Group()
    root.add(new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial()))
    const { blob } = await exportRoot(root, 'gltf', { optimize: 'none' })
    const json = JSON.parse(await blob.text())
    expect(json.asset.version).toBe('2.0')
    expect(json.buffers[0].uri).toMatch(/^data:/)
  })
})

describe('scene hygiene', () => {
  it('leaves the live scene untouched and drops helpers, lights and cameras', async () => {
    const scene = new Group()
    const body = new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial({ color: 'red' }))
    body.name = 'body'
    const shell = new Mesh(new BoxGeometry(1.1, 1.1, 1.1), new MeshBasicMaterial())
    shell.name = '__zee_shell'
    body.add(shell)
    const rig = new Group()
    rig.name = '__zee_lights'
    rig.add(new PointLight())
    const flagged = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial())
    flagged.userData.zeeHelper = true
    const grid = new GridHelper(10, 10)
    const cam = new PerspectiveCamera()
    const light = new PointLight()
    scene.add(body, rig, flagged, grid, cam, light)
    const before = scene.children.length
    const originalMaterial = body.material

    const { blob } = await exportRoot(scene, 'glb', { optimize: 'none' })
    const doc = await readGlb(blob)
    expect(counts(doc).meshes).toBe(1)
    expect(doc.getRoot().listNodes().map((n) => n.getName())).not.toContain('__zee_shell')
    expect(doc.getRoot().listNodes().some((n) => n.getExtension('KHR_lights_punctual'))).toBe(false)
    expect(doc.getRoot().listCameras()).toHaveLength(0)

    expect(scene.children).toHaveLength(before)
    expect(body.children).toEqual([shell])
    expect(body.material).toBe(originalMaterial)
  })

  it('throws when nothing exportable remains', async () => {
    const scene = new Group()
    scene.add(new GridHelper())
    await expect(exportRoot(scene, 'glb', { optimize: 'none' })).rejects.toThrow('Nothing to export')
  })
})

describe('materials', () => {
  it('toon node material becomes base color with roughness 1', () => {
    const m = new MeshToonNodeMaterial()
    m.userData.zeeParams = { color: '#4f9dff' }
    const out = toExportMaterial(m) as MeshStandardMaterial
    expect(out).toBeInstanceOf(MeshStandardMaterial)
    expect(out.roughness).toBe(1)
    expect(out.metalness).toBe(0)
    expect(out.color.getHexString()).toBe(new Color('#4f9dff').getHexString())
  })
  it('glass node material keeps transmission, ior and thickness', () => {
    const m = new MeshPhysicalNodeMaterial()
    m.userData.zeeParams = { color: '#ffffff', transmission: 0.9, ior: 1.4, thickness: 0.3, roughness: 0.1 }
    const out = toExportMaterial(m) as MeshStandardMaterial & { transmission: number; ior: number; thickness: number }
    expect(out.transmission).toBe(0.9)
    expect(out.ior).toBe(1.4)
    expect(out.thickness).toBe(0.3)
    expect(out.roughness).toBe(0.1)
  })
  it('glass exports KHR_materials_transmission', async () => {
    const m = new MeshPhysicalNodeMaterial()
    m.userData.zeeParams = { transmission: 0.8 }
    const root = new Group()
    root.add(new Mesh(new BoxGeometry(1, 1, 1), m))
    const { blob } = await exportRoot(root, 'glb', { optimize: 'none' })
    const bytes = new Uint8Array(await blob.arrayBuffer())
    const jsonLength = new DataView(bytes.buffer, bytes.byteOffset).getUint32(12, true)
    const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLength)))
    expect(json.extensionsUsed).toContain('KHR_materials_transmission')
    expect(json.materials[0].extensions.KHR_materials_transmission.transmissionFactor).toBeCloseTo(0.8)
  })
})

describe('other formats and warnings', () => {
  const box = (): Group => {
    const g = new Group()
    g.add(new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial()))
    return g
  }
  it('OBJ, STL and PLY produce data', async () => {
    const obj = await exportRoot(box(), 'obj', { optimize: 'none' })
    expect(await obj.blob.text()).toContain('\nf ')
    const stl = await exportRoot(box(), 'stl', { optimize: 'none' })
    expect(stl.blob.size).toBe(84 + 50 * 12)
    const stlAscii = await exportRoot(box(), 'stl', { optimize: 'none', binary: false })
    expect((await stlAscii.blob.text()).startsWith('solid')).toBe(true)
    const ply = await exportRoot(box(), 'ply', { optimize: 'none', binary: false })
    expect((await ply.blob.text()).startsWith('ply')).toBe(true)
  })
  it('USDZ produces a zip archive', async () => {
    const { blob, warnings } = await exportRoot(box(), 'usdz', { optimize: 'none' })
    expect(warnings).toEqual([])
    const head = new Uint8Array(await blob.arrayBuffer()).subarray(0, 2)
    expect(Array.from(head)).toEqual([0x50, 0x4b])
  })
  it.each(['obj', 'stl', 'ply'] as const)('%s warns that animation is not supported for a skinned object', async (format) => {
    const { root, clip } = twoBoneMesh()
    const { warnings } = await exportRoot(root, format, { optimize: 'none', animations: [clip] })
    expect(warnings).toEqual([`Animation is not supported in ${format}; exported the rest pose`])
  })
  it('usdz warns that it is static', async () => {
    const { root } = twoBoneMesh()
    const { warnings } = await exportRoot(root, 'usdz', { optimize: 'none' })
    expect(warnings).toEqual(['USDZ export is static: no skinning or animation'])
  })
  it('glb never warns about animation', async () => {
    const { root, clip } = twoBoneMesh()
    const { warnings } = await exportRoot(root, 'glb', { optimize: 'none', animations: [clip] })
    expect(warnings).toEqual([])
  })
})

describe.skipIf(!available)('optimize (glTF-Transform)', () => {
  it('web keeps triangle and skin/animation counts and re-reads', async () => {
    const { root, clip } = twoBoneMesh()
    const expected = triangles((root.children[0] as SkinnedMesh).geometry)
    const { blob } = await exportRoot(root, 'glb', { optimize: 'web', animations: [clip] })
    const c = counts(await readGlb(blob))
    expect(c.tris).toBe(expected)
    expect(c.skins).toBe(1)
    expect(c.anims).toBe(1)
  })
  it('max writes EXT_meshopt_compression', async () => {
    const root: Object3D = new Group()
    root.add(new Mesh(new BoxGeometry(1, 1, 1, 8, 8, 8), new MeshStandardMaterial()))
    const { blob } = await exportRoot(root, 'glb', { optimize: 'max' })
    const bytes = new Uint8Array(await blob.arrayBuffer())
    expect(new TextDecoder().decode(bytes.subarray(0, Math.min(bytes.length, 4096)))).toContain('EXT_meshopt_compression')
  })
})

describe('collectExportClips (animation export, F.1)', () => {
  it('a character with walk and idle loops exports named animations', async () => {
    const { collectExportClips, RigPlayer } = await import('../src/stage/animationTime.js')
    const { loadMesh } = await import('../src/stage/loadMesh.js')
    const { loadRig } = await import('../src/stage/rigLoader.js')
    const { defaultObjectFile } = await import('../src/schema/object.js')
    const params = { height: 0.5, build: 0.5, genderPresentation: 0, headScale: 0.5, legLength: 0.5, shoulderWidth: 0.5 }
    const base = defaultObjectFile('hero', 'Hero', { kind: 'character', style: 'stylized', params, skin: '#e8b996', outfit: '#3b5bdb' })
    const file = {
      ...base,
      rig: { kind: 'procedural' as const },
      animations: ['walk', 'idle'].map((l) => ({ id: l, source: { kind: 'loop' as const, loop: l }, speed: 1, loop: true })),
      activeAnimation: 'walk',
    }
    const root = await loadMesh(file.mesh, 'file:///')
    const rig = await loadRig(file as never, root, [])
    const player = new RigPlayer(rig.root, rig.clips, file.animations as never)
    const obj = collectExportClips([{ player }])
    expect(obj.map((c) => c.name).sort()).toEqual(['idle', 'walk'])
    const scene = collectExportClips([{ prefix: 'a', player }, { prefix: 'b', player: null }])
    expect(scene.map((c) => c.name).sort()).toEqual(['a/idle', 'a/walk'])
    const { blob } = await exportRoot(root, 'glb', { optimize: 'none', animations: obj })
    const doc = await readGlb(blob)
    expect(doc.getRoot().listAnimations()).toHaveLength(2)
    expect(counts(doc).skins).toBe(1)
  })
})

describe('motion clips export (Phase 6)', () => {
  it('a GLB export keeps the zeeRoot node and its motion animation', async () => {
    const { collectExportClips, RigPlayer } = await import('../src/stage/animationTime.js')
    const { loadRig } = await import('../src/stage/rigLoader.js')
    const { wrapInZeeRoot } = await import('../src/stage/zeeRoot.js')
    const { defaultObjectFile } = await import('../src/schema/object.js')
    const file = {
      ...defaultObjectFile('gem', 'Gem', { kind: 'primitive', primitive: 'sphere' }),
      animations: [{ id: 'spin', source: { kind: 'motion' as const, motion: 'spin' as const }, speed: 1, loop: true }],
      activeAnimation: 'spin',
    }
    const root = wrapInZeeRoot(new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial()))
    const rig = await loadRig(file, root, [])
    const clips = collectExportClips([{ player: new RigPlayer(rig.root, rig.clips, file.animations) }])
    expect(clips.map((c) => c.name)).toEqual(['spin'])
    const doc = await readGlb((await exportRoot(root, 'glb', { optimize: 'none', animations: clips })).blob)
    expect(doc.getRoot().listNodes().map((n) => n.getName())).toContain('zeeRoot')
    const anim = doc.getRoot().listAnimations()
    expect(anim.map((a) => a.getName())).toEqual(['spin'])
    expect(anim[0]!.listChannels()[0]!.getTargetNode()!.getName()).toBe('zeeRoot')
  })
})

describe('export userData', () => {
  it('plainUserData keeps plain JSON and drops functions, class instances, non-finite numbers and cycles', () => {
    const ref = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
    const cyclic: Record<string, unknown> = { a: 1 }
    cyclic.self = cyclic
    const out = plainUserData({
      part: 'tape',
      n: 2,
      ok: true,
      nil: null,
      nan: Number.NaN,
      fn: () => 1,
      strap: ref,
      vec: new Color(),
      nested: { a: [1, 'x', () => 2, ref, { b: Infinity, c: 3 }] },
      cyclic,
    })
    expect(out).toEqual({ part: 'tape', n: 2, ok: true, nil: null, nested: { a: [1, 'x', { c: 3 }] }, cyclic: { a: 1 } })
    expect(plainUserData(undefined)).toEqual({})
    expect(plainUserData([1, 2])).toEqual({})
  })

  it.skipIf(!available)('strips scene-graph refs and functions from GLB extras and leaves the live userData alone', async () => {
    const root = new Group()
    root.name = 'model'
    const strap = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
    strap.name = 'strap'
    const body = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
    body.name = 'body'
    root.add(body, strap)
    const idle = (o: Object3D, t: number) => void (o.rotation.y = t)
    root.userData = { idle, walk: { figs: [body, strap], speed: 1.5 }, groundY: 0.1 }
    body.userData = { part: 'body', color: '#aabbcc', entryDelay: 0.2, strap }
    const { blob } = await exportRoot(root, 'glb', { optimize: 'none' })
    const doc = await readGlb(blob)
    const nodes = doc.getRoot().listNodes()
    const extras = Object.fromEntries(nodes.map((n) => [n.getName(), n.getExtras()]))
    expect(extras.model).toEqual({ walk: { figs: [], speed: 1.5 }, groundY: 0.1 })
    expect(extras.body).toEqual({ part: 'body', color: '#aabbcc', entryDelay: 0.2 })
    expect(JSON.stringify(extras)).not.toContain('"uuid"')
    // The live objects keep their references and functions.
    expect(root.userData.idle).toBe(idle)
    expect(body.userData.strap).toBe(strap)
    expect((root.userData.walk as { figs: unknown[] }).figs[0]).toBe(body)
  })
})
