import { describe, expect, it } from 'vitest'
import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three'
import { explodeShifts, PartExplode } from '../src/rig/explode.js'
import { PartMotion } from '../src/rig/entry.js'
import { parseSceneFile, serializeSceneFile } from '../src/schema/scene.js'
import { resolveLook } from '../src/schema/look.js'

const stack = () => {
  const g = new Group()
  ;[0, 1, 2].forEach((i) => {
    const m = new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial())
    m.position.y = i * 1.2
    g.add(m)
  })
  return g
}

describe('explodeShifts', () => {
  it('is the identity at 0, symmetric about the centre and ordered', () => {
    expect(explodeShifts([0, 1, 2], 3, 0)).toEqual([0, 0, 0])
    const s = explodeShifts([0, 1, 2], 3, 1)
    expect(s[1]).toBeCloseTo(0)
    expect(s[0]).toBeCloseTo(-s[2]!)
    expect(s[0]!).toBeLessThan(0)
  })
  it('separates parts that share a centre in index order', () => {
    const s = explodeShifts([5, 5, 5], 1, 1)
    expect(s[0]!).toBeLessThan(s[1]!)
    expect(s[1]!).toBeLessThan(s[2]!)
  })
  it('does not move fewer than two parts and is deterministic', () => {
    expect(explodeShifts([1], 1, 2)).toEqual([0])
    expect(explodeShifts([0, 2, 1], 2, 0.7)).toEqual(explodeShifts([0, 2, 1], 2, 0.7))
  })
})

describe('PartExplode', () => {
  it('spreads direct children along the axis and restores them', () => {
    const g = stack()
    const e = new PartExplode(g)
    expect(e.partCount).toBe(3)
    const rest = g.children.map((c) => c.position.y)
    e.setSpec({ amount: 1, axis: 'y' })
    e.apply()
    const moved = g.children.map((c) => c.position.y)
    expect(moved[2]! - moved[0]!).toBeGreaterThan(rest[2]! - rest[0]!)
    e.apply() // idempotent
    expect(g.children.map((c) => c.position.y)).toEqual(moved)
    e.setSpec(null)
    e.apply()
    g.children.forEach((c, i) => expect(c.position.y).toBeCloseTo(rest[i]!))
  })
  it('keeps userData.part groups together and ground fixed', () => {
    const g = stack()
    g.children[1]!.userData.part = 'a'
    g.children[2]!.userData.part = 'a'
    const ground = new Mesh(new BoxGeometry(9, 0.1, 9), new MeshStandardMaterial())
    ground.userData.ground = true
    g.add(ground)
    const e = new PartExplode(g)
    expect(e.partCount).toBe(2)
    e.setSpec({ amount: 1, axis: 'y' })
    e.apply()
    expect(ground.position.y).toBe(0)
    expect(g.children[2]!.position.y - g.children[1]!.position.y).toBeCloseTo(1.2)
  })
  it('descends through single-child wrappers', () => {
    const outer = new Group().add(new Group().add(stack()))
    expect(new PartExplode(outer).partCount).toBe(3)
  })
  it('composes with PartMotion: same time, same pose, and rest pose clears it', () => {
    const g = stack()
    g.children.forEach((c, i) => (c.userData.entryDelay = i * 0.1))
    const m = new PartMotion(g, { entry: true, idle: true })
    const e = new PartExplode(g)
    m.explode = e
    e.setSpec({ amount: 1, axis: 'y' })
    m.pose(3)
    const a = g.children.map((c) => c.position.y)
    m.pose(0.2)
    m.pose(3)
    expect(g.children.map((c) => c.position.y)).toEqual(a)
    m.restPose()
    expect(g.children[0]!.position.y).toBeCloseTo(0)
  })
})

describe('look.explode', () => {
  it('parses, defaults and round-trips; absent stays absent', () => {
    expect(resolveLook({}).explode).toBeUndefined()
    expect(resolveLook({ explode: { amount: 0.5 } }).explode).toEqual({ amount: 0.5, axis: 'y' })
    expect(() => resolveLook({ explode: { amount: 9 } })).toThrow()
    const scene = parseSceneFile(
      { version: 1, id: 's', name: 'S', look: { style: 'wire', explode: { amount: 1, axis: 'x' } } },
      's.scene.json',
    )
    const back = parseSceneFile(JSON.parse(serializeSceneFile(scene)), 's.scene.json')
    expect(back.look?.explode).toEqual({ amount: 1, axis: 'x' })
  })
})
