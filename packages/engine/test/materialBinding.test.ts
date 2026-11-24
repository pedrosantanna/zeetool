import { BoxGeometry, Group, type Material, Mesh, MeshBasicMaterial, SkinnedMesh, Texture } from 'three'
import { MeshStandardNodeMaterial, MeshToonNodeMaterial } from 'three/webgpu'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { MaterialSpec } from '../src/schema/material.js'
import { createMaterial } from '../src/shaders/createMaterial.js'
import { buildMannequin } from '../src/rig/mannequin.js'
import { MaterialBinder, SHELL_NAME } from '../src/stage/materialBinding.js'

const fixturesUrl = pathToFileURL(join(dirname(fileURLToPath(import.meta.url)), 'fixtures/shaders') + '/').href

function scene() {
  const root = new Group()
  const originals = [new MeshBasicMaterial(), new MeshBasicMaterial()]
  const meshes = originals.map((m) => new Mesh(new BoxGeometry(), m))
  root.add(meshes[0]!)
  meshes[0]!.add(meshes[1]!) // nested mesh
  return { root, originals, meshes }
}

function counted(impl: typeof createMaterial = createMaterial) {
  const calls: MaterialSpec[] = []
  const create: typeof createMaterial = (spec, ctx) => {
    calls.push(spec)
    return impl(spec, ctx)
  }
  return { calls, create }
}

function binder(create?: typeof createMaterial) {
  return new MaterialBinder({
    builtinBaseUrl: 'http://x/builtin/',
    loadTexture: async () => new Texture(),
    ...(create ? { create } : {}),
  })
}

const shells = (root: Group) => {
  const out: Mesh[] = []
  root.traverse((n) => {
    if (n instanceof Mesh && n.name === SHELL_NAME) out.push(n)
  })
  return out
}

const pbr = (params: MaterialSpec['params'] = {}): MaterialSpec => ({ id: 'a', preset: 'pbr', params })
const toon = (params: MaterialSpec['params'] = {}): MaterialSpec => ({ id: 'a', preset: 'toon', params })

describe('MaterialBinder', () => {
  it('assigns materials[0] to every mesh and warns about extra entries', async () => {
    const { root, meshes } = scene()
    const b = binder()
    b.attach(root, fixturesUrl)
    const report = await b.apply([pbr(), toon()])
    expect(report).toEqual({ warnings: ['only the first material is applied in this version'], error: null })
    expect(meshes[0]!.material).toBeInstanceOf(MeshStandardNodeMaterial)
    expect(meshes[1]!.material).toBe(meshes[0]!.material)
  })

  it('live edits with the same key update in place and never allocate', async () => {
    const { root, meshes } = scene()
    const { calls, create } = counted()
    const b = binder(create)
    b.attach(root, fixturesUrl)
    await b.apply([pbr({ roughness: 0.1 })])
    const material = meshes[0]!.material
    for (let i = 0; i < 20; i++) await b.apply([pbr({ roughness: i / 20 })])
    expect(calls).toHaveLength(1)
    expect(meshes[0]!.material).toBe(material)
    const report = await b.apply([pbr({ roughness: 9 })])
    expect(report.warnings).toEqual(['roughness: 9 is outside 0–1, clamped to 1'])
  })

  it('toon adds one shell per mesh sharing its geometry; switching away removes them and disposes the old build', async () => {
    const { root, meshes } = scene()
    const b = binder()
    b.attach(root, fixturesUrl)
    await b.apply([toon({ outlineWidth: 0.02 })])
    const s = shells(root)
    expect(s).toHaveLength(2)
    for (const shell of s) expect(shell.geometry).toBe((shell.parent as Mesh).geometry)
    expect(new Set(s.map((x) => x.parent))).toEqual(new Set(meshes))
    const toonMaterial = meshes[0]!.material as Material
    expect(toonMaterial).toBeInstanceOf(MeshToonNodeMaterial)
    let disposed = false
    toonMaterial.addEventListener('dispose', () => (disposed = true))
    await b.apply([pbr()])
    expect(shells(root)).toHaveLength(0)
    expect(disposed).toBe(true)
  })

  it('toon outline on a skinned mannequin builds SkinnedMesh shells bound to the same skeleton', async () => {
    const params = { height: 0.5, build: 0.5, genderPresentation: 0, headScale: 0.5, legLength: 0.5, shoulderWidth: 0.5 }
    const { mesh } = buildMannequin('realistic', params, { skin: '#e8b996', outfit: '#3b5bdb' })
    const root = new Group()
    root.add(mesh)
    const b = binder()
    b.attach(root, fixturesUrl)
    await b.apply([toon({ outlineWidth: 0.02 })])
    const s = shells(root)
    expect(s.length).toBeGreaterThan(0)
    for (const shell of s) {
      expect(shell).toBeInstanceOf(SkinnedMesh)
      const sk = shell as SkinnedMesh
      expect(sk.skeleton).toBe(mesh.skeleton)
      expect(sk.bindMode).toBe(mesh.bindMode)
      expect(sk.bindMatrix.equals(mesh.bindMatrix)).toBe(true)
      expect(sk.geometry).toBe(mesh.geometry)
    }
  })

  it('materials: [] restores the original materials', async () => {
    const { root, meshes, originals } = scene()
    const b = binder()
    b.attach(root, fixturesUrl)
    await b.apply([toon()])
    expect(await b.apply([])).toEqual({ warnings: [], error: null })
    expect(meshes.map((m) => m.material)).toEqual(originals)
    expect(shells(root)).toHaveLength(0)
  })

  it('detach restores originals so the build can move to the next object', async () => {
    const first = scene()
    const { calls, create } = counted()
    const b = binder(create)
    b.attach(first.root, fixturesUrl)
    await b.apply([toon()])
    const material = first.meshes[0]!.material
    b.detach()
    expect(first.meshes.map((m) => m.material)).toEqual(first.originals)
    expect(shells(first.root)).toHaveLength(0)
    const second = scene()
    b.attach(second.root, fixturesUrl)
    await b.apply([toon({ bands: 4 })])
    expect(second.meshes[0]!.material).toBe(material)
    expect(calls).toHaveLength(1)
  })

  it('a failing module reports the error, shows the default grey PBR, and recovers after a version bump', async () => {
    const { root, meshes } = scene()
    let fixed = false
    const { calls, create } = counted((spec, ctx) =>
      createMaterial(fixed && 'module' in spec ? { ...spec, module: 'stripes.tsl.js' } : spec, ctx),
    )
    const b = binder(create)
    b.attach(root, fixturesUrl)
    const mod: MaterialSpec = { id: 'a', module: 'throws.tsl.js', params: {} }
    const report = await b.apply([mod], { moduleVersion: 0 })
    expect(report.error).toBe('Shader module failed: factory exploded')
    const fallback = meshes[0]!.material as MeshStandardNodeMaterial
    expect(fallback).toBeInstanceOf(MeshStandardNodeMaterial)
    expect(b.currentModuleParams()).toBeNull()

    expect((await b.apply([mod], { moduleVersion: 0 })).error).toBe('Shader module failed: factory exploded')
    expect(calls.filter((c) => 'module' in c)).toHaveLength(1)

    fixed = true
    expect(await b.apply([mod], { moduleVersion: 1 })).toEqual({ warnings: [], error: null })
    expect(meshes[0]!.material).not.toBe(fallback)
    expect(b.currentModuleParams()?.map((p) => p.key)).toEqual(['colorA', 'colorB', 'count'])

    // A call without moduleVersion (setObject after a mesh edit) keeps the last version: no re-import
    // of the stale, browser-cached ?v=0 URL.
    const before = calls.length
    expect(await b.apply([mod])).toEqual({ warnings: [], error: null })
    expect(calls).toHaveLength(before)
  })

  it('currentModuleParams is null for presets and before any material', async () => {
    const { root } = scene()
    const b = binder()
    expect(b.currentModuleParams()).toBeNull()
    b.attach(root, fixturesUrl)
    await b.apply([pbr()])
    expect(b.currentModuleParams()).toBeNull()
  })

  it('a later call supersedes an unfinished earlier one', async () => {
    const { root, meshes } = scene()
    let release: () => void = () => {}
    const gate = new Promise<void>((r) => (release = r))
    let slowDisposed = 0
    const b = binder(async (spec, ctx) => {
      const build = await createMaterial(spec, ctx)
      if ('preset' in spec && spec.preset === 'toon') {
        const dispose = build.dispose
        build.dispose = () => {
          slowDisposed++
          dispose()
        }
        await gate
      }
      return build
    })
    b.attach(root, fixturesUrl)
    const first = b.apply([toon()])
    const second = b.apply([pbr()])
    await second
    release()
    await first
    expect(meshes[0]!.material).toBeInstanceOf(MeshStandardNodeMaterial)
    expect(meshes[0]!.material).not.toBeInstanceOf(MeshToonNodeMaterial)
    expect(slowDisposed).toBe(1)
    expect(shells(root)).toHaveLength(0)
  })

  it('concurrent calls for the same material share one build and keep the latest params', async () => {
    const { root } = scene()
    const { calls, create } = counted()
    const b = binder(create)
    b.attach(root, fixturesUrl)
    const results = await Promise.all([b.apply([toon({ bands: 4 })]), b.apply([toon({ bands: 6 })])])
    expect(results.map((r) => r.error)).toEqual([null, null])
    expect(calls).toHaveLength(1)
    const mesh = root.children[0] as Mesh
    expect(((mesh.material as MeshToonNodeMaterial).gradientMap as { image: { width: number } }).image.width).toBe(6)
  })
})
