import { describe, expect, it } from 'vitest'
import { BoxGeometry, BufferAttribute, Color, Group, Mesh, MeshStandardMaterial, SphereGeometry, Vector3 } from 'three'
import { applyAdapt } from '../src/mesh/adapt.js'
import { adaptSchema } from '../src/schema/adapt.js'
import { defaultObjectFile, objectFileSchema, parseObjectFile, serializeObjectFile } from '../src/schema/object.js'

const tris = (m: Mesh) => (m.geometry.index ? m.geometry.index.count : m.geometry.getAttribute('position').count) / 3
const sphere = () => new Mesh(new SphereGeometry(1, 32, 24), new MeshStandardMaterial({ color: '#ff0000' }))
const normalSpread = (m: Mesh) => {
  // number of distinct normals at one position: 1 = smooth, >1 = faceted
  const p = m.geometry.getAttribute('position')
  const n = m.geometry.getAttribute('normal')
  const seen = new Map<string, Set<string>>()
  for (let i = 0; i < p.count; i++) {
    const k = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(3)).join()
    const s = seen.get(k) ?? new Set()
    s.add([n.getX(i), n.getY(i), n.getZ(i)].map((v) => v.toFixed(2)).join())
    seen.set(k, s)
  }
  return Math.max(...[...seen.values()].map((s) => s.size))
}

describe('applyAdapt', () => {
  it('facet unweld to one normal per face and keeps uv', async () => {
    const m = sphere()
    const root = new Group().add(m)
    const t = tris(m)
    await applyAdapt(root, [{ op: 'facet' }])
    expect(m.geometry.index).toBeNull()
    expect(tris(m)).toBe(t)
    expect(m.geometry.getAttribute('uv')).toBeDefined()
    const n = m.geometry.getAttribute('normal')
    expect(new Vector3(n.getX(0), n.getY(0), n.getZ(0)).equals(new Vector3(n.getX(1), n.getY(1), n.getZ(1)))).toBe(true)
  })

  it('smooth welds normals across soft edges and keeps hard edges', async () => {
    const box = new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial())
    await applyAdapt(new Group().add(box), [{ op: 'smooth', creaseAngle: 30 }])
    expect(normalSpread(box)).toBeGreaterThan(1)
    const ball = new Mesh(new SphereGeometry(1, 16, 12).toNonIndexed(), new MeshStandardMaterial())
    await applyAdapt(new Group().add(ball), [{ op: 'smooth', creaseAngle: 60 }])
    expect(normalSpread(ball)).toBe(1)
    expect(ball.geometry.index).not.toBeNull()
  })

  it('round blends normals toward the position average', async () => {
    const box = new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial())
    await applyAdapt(new Group().add(box), [{ op: 'round', amount: 1 }])
    expect(normalSpread(box)).toBe(1)
    const half = new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial())
    await applyAdapt(new Group().add(half), [{ op: 'round', amount: 0 }])
    expect(normalSpread(half)).toBe(3)
  })

  it('inflate grows the bounds by the amount of the largest size', async () => {
    const m = sphere()
    const root = new Group().add(m)
    m.geometry.computeBoundingBox()
    const before = m.geometry.boundingBox!.getSize(new Vector3()).x
    await applyAdapt(root, [{ op: 'inflate', amount: 0.1 }])
    m.geometry.computeBoundingBox()
    expect(m.geometry.boundingBox!.getSize(new Vector3()).x).toBeCloseTo(before + 2 * 0.1 * before, 1)
  })

  it('simplify reaches a triangle target and a ratio, keeping uv and colours', async () => {
    const g = new SphereGeometry(1, 48, 32)
    g.setAttribute('color', new BufferAttribute(new Float32Array(g.getAttribute('position').count * 3).fill(0.5), 3))
    const m = new Mesh(g, new MeshStandardMaterial())
    const before = tris(m)
    const report = await applyAdapt(new Group().add(m), [{ op: 'simplify', ratio: 0.25 }])
    expect(tris(m)).toBeLessThan(before * 0.4)
    expect(tris(m)).toBeGreaterThan(20)
    expect(report.triangles.after).toBe(tris(m))
    expect(m.geometry.getAttribute('uv')).toBeDefined()
    expect(m.geometry.getAttribute('color')).toBeDefined()
    await applyAdapt(new Group().add(m), [{ op: 'simplify', triangles: 100 }])
    // The target is approached until the shape error bound (0.8% of the extent) stops it: ~500 on a unit sphere
    // (a tight bound keeps a simplified character free of sliver triangles).
    expect(tris(m)).toBeLessThanOrEqual(600)
  })

  it('simplify handles non-indexed geometry', async () => {
    const m = new Mesh(new SphereGeometry(1, 32, 24).toNonIndexed(), new MeshStandardMaterial())
    const before = tris(m)
    await applyAdapt(new Group().add(m), [{ op: 'simplify', ratio: 0.3 }])
    expect(tris(m)).toBeLessThan(before * 0.5)
  })

  it('snapColors reduces material, vertex and kit colours to the palette', async () => {
    const g = new BoxGeometry(1, 1, 1)
    const n = g.getAttribute('position').count
    const colors = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) colors.set([new Color().setHSL(i / n, 0.7, 0.5).r, new Color().setHSL(i / n, 0.7, 0.5).g, new Color().setHSL(i / n, 0.7, 0.5).b], i * 3)
    g.setAttribute('color', new BufferAttribute(colors, 3))
    const m = new Mesh(g, new MeshStandardMaterial({ color: '#fe0102' }))
    m.userData.color = '#fe0102'
    const palette = ['#ff0000', '#00ff00', '#0000ff']
    await applyAdapt(new Group().add(m), [{ op: 'snapColors', palette }])
    const allowed = new Set(palette.map((h) => new Color(h).getHexString()))
    expect(allowed.has((m.material as MeshStandardMaterial).color.getHexString())).toBe(true)
    expect(m.userData.color).toBe('#ff0000')
    const used = new Set<string>()
    const c = g.getAttribute('color')
    for (let i = 0; i < c.count; i++) used.add(new Color(c.getX(i), c.getY(i), c.getZ(i)).getHexString())
    expect(used.size).toBeLessThanOrEqual(3)
    for (const u of used) expect(allowed.has(u)).toBe(true)
  })

  it('snapColors accepts a named palette and warns on a missing one', async () => {
    const m = sphere()
    const r = await applyAdapt(new Group().add(m), [{ op: 'snapColors', palette: 'ink-brown' }])
    expect(r.warnings).toEqual([])
    const bad = await applyAdapt(new Group().add(sphere()), [{ op: 'snapColors', palette: 'nope' }])
    expect(bad.warnings[0]).toContain('unknown')
  })

  it('leaves ground meshes alone and does not throw on empty groups', async () => {
    const ground = new Mesh(new BoxGeometry(4, 0.1, 4), new MeshStandardMaterial())
    ground.userData.ground = true
    const t = tris(ground)
    await applyAdapt(new Group().add(ground), [{ op: 'simplify', ratio: 0.5 }, { op: 'facet' }])
    expect(tris(ground)).toBe(t)
    await expect(applyAdapt(new Group(), [{ op: 'facet' }])).resolves.toMatchObject({ warnings: [] })
  })
})

describe('adapt schema', () => {
  it('requires exactly one of ratio and triangles and a known palette', () => {
    expect(adaptSchema.safeParse([{ op: 'simplify' }]).success).toBe(false)
    expect(adaptSchema.safeParse([{ op: 'simplify', ratio: 0.5, triangles: 10 }]).success).toBe(false)
    expect(adaptSchema.safeParse([{ op: 'simplify', ratio: 0.5 }]).success).toBe(true)
    expect(adaptSchema.safeParse([{ op: 'snapColors', palette: 'nope' }]).success).toBe(false)
    expect(adaptSchema.safeParse([{ op: 'snapColors', palette: ['#112233'] }]).success).toBe(true)
  })

  it('round-trips through the object file and files without adapt load unchanged', () => {
    const file = defaultObjectFile('x', 'X', { kind: 'primitive', primitive: 'box' })
    expect(serializeObjectFile(file)).not.toContain('adapt')
    const withAdapt = { ...file, adapt: [{ op: 'facet' as const }, { op: 'smooth' as const, creaseAngle: 40 }] }
    const text = serializeObjectFile(withAdapt)
    const back = parseObjectFile(JSON.parse(text), 'x.object.json')
    expect(back.adapt).toEqual(withAdapt.adapt)
    expect(parseObjectFile(JSON.parse(serializeObjectFile(file)), 'x').adapt).toBeUndefined()
    expect(objectFileSchema.safeParse({ ...file, adapt: [{ op: 'bogus' }] }).success).toBe(false)
  })
})

describe('adapt: simplify with material groups', () => {
  it('simplifies each group of a character (skin, outfit) and keeps both groups', async () => {
    const { buildMannequin } = await import('../src/rig/mannequin.js')
    const { mesh } = buildMannequin('stylized', {} as never, { skin: '#ffffff', outfit: '#000000' })
    const before = tris(mesh)
    const report = await applyAdapt(mesh, [{ op: 'simplify', triangles: 400 }])
    expect(report.warnings.filter((w) => w.includes('skipped'))).toEqual([])
    expect(tris(mesh)).toBeLessThan(before / 4)
    expect(mesh.geometry.groups.map((g) => g.materialIndex)).toEqual([0, 1])
    expect(mesh.geometry.groups.reduce((n, g) => n + g.count, 0)).toBe(mesh.geometry.index!.count)
    expect(mesh.geometry.getAttribute('skinIndex')).toBeDefined()
  })
})
