import { Bone, Box3, BoxGeometry, Float32BufferAttribute, Group, type Material, Mesh, MeshStandardMaterial, PerspectiveCamera, Skeleton, SkinnedMesh, Uint16BufferAttribute, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { createStyleFrameUniforms } from '../src/post/pipeline.js'
import { resolveLook } from '../src/schema/look.js'
import { createLookUniforms } from '../src/shaders/lookUniforms.js'
import { FELT_SHELLS, feltStyle } from '../src/styles/catalog/felt.js'
import { resolveLookStyle } from '../src/styles/catalog.js'
import { checkParamValue, styleParamId } from '../src/styles/params.js'
import { createFeltStyle, feltShellCount } from '../src/styles/runtime/felt.js'
import { feltPostFlags } from '../src/styles/runtime/felt/post.js'
import { FELT_SHELL_NAME, feltFibreLength } from '../src/styles/runtime/felt/shells.js'
import { styleSourcesOf } from '../src/styles/runtime/shared/material.js'
import { StyleUniforms } from '../src/styles/runtime/shared/uniforms.js'
import type { StyleContent, StyleQuality, StyleRuntime } from '../src/styles/runtime/types.js'

function runtime(params: Record<string, unknown> = {}, quality: StyleQuality = 'normal') {
  const look = resolveLook({ style: 'felt', params: params as never })
  const resolved = resolveLookStyle(look)
  let posts = 0
  const rt = createFeltStyle({
    id: 'felt',
    def: resolved.def,
    params: resolved.values,
    look,
    env: { effective: resolved.effective, background: { color: '#8c0d16', dark: '#3a0508', auto: false } },
    uniforms: createLookUniforms(),
    frame: createStyleFrameUniforms(),
    quality,
    backend: 'webgl2',
    invalidatePost: () => posts++,
    invalidateMaterials: () => {},
    warn: () => {},
  })
  const env = { effective: resolved.effective, background: { color: '#8c0d16', dark: '#3a0508', auto: false } }
  return { rt, resolved, look, env, posts: () => posts }
}

/** A two-bone skinned bar (height 2) and a static box with a tiny label part. */
function content() {
  const geo = new BoxGeometry(0.4, 2, 0.4, 1, 8, 1)
  geo.translate(0, 1, 0)
  const pos = geo.getAttribute('position')
  const idx: number[] = []
  const wts: number[] = []
  for (let i = 0; i < pos.count; i++) {
    const upper = pos.getY(i) > 1 ? 1 : 0
    idx.push(upper, 0, 0, 0)
    wts.push(1, 0, 0, 0)
  }
  geo.setAttribute('skinIndex', new Uint16BufferAttribute(idx, 4))
  geo.setAttribute('skinWeight', new Float32BufferAttribute(wts, 4))
  const root = new Bone()
  const mid = new Bone()
  mid.position.y = 1
  root.add(mid)
  const skinned = new SkinnedMesh(geo, new MeshStandardMaterial({ color: '#e8b996' }))
  skinned.add(root)
  skinned.bind(new Skeleton([root, mid]))
  const box = new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial({ color: '#c9a86a' }))
  box.position.x = 2
  const label = new Mesh(new BoxGeometry(0.2, 0.05, 0.005), new MeshStandardMaterial({ color: '#ffffff' }))
  label.position.set(2, 0.5, 0.51)
  const group = new Group()
  group.add(skinned, box, label)
  group.updateMatrixWorld(true)
  const c: StyleContent = { roots: [group], groundY: 0, bounds: new Box3().setFromObject(group), mode: 'object' }
  return { group, skinned, mid, box, label, content: c }
}

/** Swaps materials like the binder does, then attaches and runs one frame. */
function mount(rt: StyleRuntime, c: ReturnType<typeof content>, time = 0) {
  for (const mesh of [c.skinned, c.box, c.label]) {
    const [src] = styleSourcesOf(mesh)
    ;(mesh as Mesh<BoxGeometry, Material>).material = rt.materialFor(src!) ?? mesh.material
  }
  rt.attach!(c.content)
  rt.setTime(time)
  frame(rt, time)
}

function frame(rt: StyleRuntime, time = 0) {
  const camera = new PerspectiveCamera()
  camera.position.set(0, 1, 6)
  camera.updateMatrixWorld()
  rt.frame!({ camera, keyDirection: [0, 1, 0], cameraAzimuth: 45, time, transparent: false, width: 100, height: 100, pixelScale: 1 })
}

const shellsOf = (o: Mesh) => o.children.filter((c): c is Mesh => c instanceof Mesh && c.name === FELT_SHELL_NAME)

describe('felt catalog', () => {
  it('has valid defaults, grouped parameters and a rig of key, fill, rim and sky', () => {
    const ids = feltStyle.params.map(styleParamId)
    expect(new Set(ids).size).toBe(ids.length)
    for (const p of feltStyle.params) expect(checkParamValue(p, p.default)?.value).toEqual(p.default)
    expect(feltStyle.lights?.map((l) => l.id)).toEqual(['key', 'fill', 'rim', 'sky'])
    for (const key of ['length', 'density', 'thickness', 'flyaway', 'flyawayLength', 'clumping', 'jitter', 'flow', 'swirl', 'curl', 'variation', 'strandContrast', 'strandScale', 'rim', 'rimWidth', 'shells'])
      expect(ids).toContain(`material.${key}`)
    for (const g of ['post:ao.on', 'post:dof.on', 'post:bloom.on', 'post:grain.amount', 'post:vignette.amount', 'shadow.type', 'background.kind'])
      expect(ids).toContain(g)
    expect(feltStyle.params.filter((p) => p.primary).length).toBeGreaterThan(3)
  })

  it('every parameter reaches a uniform (and the structural ones a rebuild path)', () => {
    const u = new StyleUniforms(feltStyle.params, {})
    for (const p of feltStyle.params) expect(u.has(styleParamId(p))).toBe(true)
    const defaults = Object.fromEntries(feltStyle.params.map((p) => [styleParamId(p), p.default]))
    expect(feltPostFlags(defaults, 'normal')).toEqual({ ao: true, dof: true, bloom: true })
    expect(feltPostFlags({ ...defaults, 'post:ao.on': false }, 'normal').ao).toBe(false)
    expect(feltPostFlags(defaults, 'low')).toMatchObject({ ao: false, dof: false })
    // Switching a pass off rebuilds the post graph; changing a value does not.
    const { rt, posts, look, env } = runtime()
    rt.update({ ...defaults, 'post:grain.amount': 0.2, 'material.density': 500, 'light:key.intensity': 1 }, look, env)
    expect(posts()).toBe(0)
    rt.update({ ...defaults, 'post:ao.on': false }, look, env)
    expect(posts()).toBe(1)
    rt.dispose()
  })
})

describe('felt shells', () => {
  it('shell count follows the quality (12 / 24 / 48) and the override', () => {
    expect(FELT_SHELLS).toEqual({ low: 12, normal: 24, high: 48 })
    expect(feltShellCount({ 'material.shells': 0 }, 'low')).toBe(12)
    expect(feltShellCount({ 'material.shells': 0 }, 'high')).toBe(48)
    expect(feltShellCount({ 'material.shells': 7 }, 'high')).toBe(7)
    const { rt } = runtime()
    const c = content()
    mount(rt, c)
    const shells = [c.skinned, c.box, c.label].flatMap(shellsOf)
    expect(shells).toHaveLength(3)
    for (const s of shells) expect((s as Mesh & { count: number }).count).toBe(24)
    for (const q of ['low', 'high', 'normal'] as const) {
      rt.setQuality(q)
      frame(rt)
      for (const s of shells) expect((s as Mesh & { count: number }).count).toBe(FELT_SHELLS[q])
    }
    rt.dispose()
    expect([c.skinned, c.box, c.label].flatMap(shellsOf)).toHaveLength(0)
  })

  it('shells are helpers that share the source geometry and skeleton and follow the animated pose', () => {
    const { rt } = runtime()
    const c = content()
    mount(rt, c)
    const [shell] = shellsOf(c.skinned) as SkinnedMesh[]
    expect(shell).toBeInstanceOf(SkinnedMesh)
    expect(shell!.skeleton).toBe(c.skinned.skeleton)
    expect(shell!.geometry).toBe(c.skinned.geometry)
    expect(shell!.userData).toMatchObject({ zeeHelper: true, noShadow: true })
    expect(shell!.visible).toBe(true)
    for (const angle of [0, 0.4, 0.9, 1.4]) {
      c.mid.rotation.z = angle
      c.group.updateMatrixWorld(true)
      c.skinned.skeleton.update()
      frame(rt, angle)
      c.skinned.computeBoundingSphere()
      shell!.computeBoundingSphere()
      const a = c.skinned.boundingSphere!
      const b = shell!.boundingSphere!
      expect(b.center.distanceTo(a.center)).toBeLessThan(1e-6)
      expect(Math.abs(b.radius - a.radius)).toBeLessThan(1e-6)
    }
    // The bent pose moved the upper half: the bounding sphere tracked it.
    expect(shell!.boundingSphere!.center.distanceTo(new Vector3(0, 1, 0))).toBeGreaterThan(0.05)
    rt.dispose()
  })

  it('a deformer swapping the geometry is followed on the next frame', () => {
    const { rt } = runtime()
    const c = content()
    mount(rt, c)
    const next = new BoxGeometry(2, 2, 2)
    c.box.geometry = next
    frame(rt)
    expect(shellsOf(c.box)[0]!.geometry).toBe(next)
    rt.dispose()
  })

  it('fibre length scales with the object and is capped by the part size', () => {
    expect(feltFibreLength(1, 1, 0.02, 0.12)).toBeCloseTo(0.02)
    expect(feltFibreLength(10, 10, 0.02, 0.12)).toBeCloseTo(0.2)
    expect(feltFibreLength(1, 0.05, 0.02, 0.12)).toBeCloseTo(0.006)
    expect(feltFibreLength(1, 0, 0.02, 0.12)).toBe(0)
  })

  it('shells hide on meshes that do not show the style (explicit materials)', () => {
    const { rt } = runtime()
    const c = content()
    mount(rt, c)
    c.box.material = new MeshStandardMaterial()
    frame(rt)
    expect(shellsOf(c.box)[0]!.visible).toBe(false)
    expect(shellsOf(c.skinned)[0]!.visible).toBe(true)
    rt.dispose()
  })

  it('is deterministic: two runtimes at the same time give the same shells', () => {
    const state = () => {
      const { rt } = runtime()
      const c = content()
      mount(rt, c, 1.25)
      const out = [c.skinned, c.box, c.label].flatMap(shellsOf).map((s) => [s.visible, (s as Mesh & { count: number }).count, s.geometry.uuid === undefined])
      rt.dispose()
      return out
    }
    expect(state()).toEqual(state())
  })
})
