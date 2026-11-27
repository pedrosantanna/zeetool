import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, type Object3D } from 'three'
import { describe, expect, it } from 'vitest'
import {
  ENTRY_DAMP,
  ENTRY_DAMPING_RATIO,
  ENTRY_DROP,
  ENTRY_SETTLE,
  ENTRY_SPRING,
  IDLE_BOB,
  PartMotion,
  entryDuration,
  entrySpring,
  entrySpringRaw,
  entrySquash,
  findEntryParts,
  idleBob,
} from '../src/rig/entry.js'
import { loadModelFromSource } from '../src/model/loadModel.js'
import { parseObjectFile, serializeObjectFile } from '../src/schema/object.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const MODEL_FIXTURES = path.resolve(here, 'fixtures/models')

const box = (w: number, h: number, d: number, y = 0) => {
  const m = new Mesh(new BoxGeometry(w, h, d).translate(0, h / 2, 0), new MeshStandardMaterial())
  m.position.y = y
  return m
}

/** World matrices and visibility of every node under `root`, rounded. */
function snapshot(root: Object3D): string[] {
  root.updateMatrixWorld(true)
  const out: string[] = []
  root.traverse((n) => out.push(`${n.visible}:${n.matrixWorld.toArray().map((x) => x.toFixed(6)).join(',')}`))
  return out
}

async function buildExample(id: string): Promise<Object3D> {
  const file = parseObjectFile(JSON.parse(fs.readFileSync(path.join(MODEL_FIXTURES, `${id}.object.json`), 'utf8')), id)
  if (file.mesh.kind !== 'model') throw new Error('expected a model mesh')
  const source = fs.readFileSync(path.resolve(MODEL_FIXTURES, file.mesh.module), 'utf8')
  const content = await loadModelFromSource(source, { module: file.mesh.module, params: file.mesh.params })
  // The Stage runs motion on the content under zeeRoot, under the file transform.
  const outer = new Group()
  const zeeRoot = new Group()
  zeeRoot.name = 'zeeRoot'
  outer.add(zeeRoot)
  zeeRoot.add(content)
  outer.position.set(0.3, 0, -0.2)
  return content
}

describe('entry spring', () => {
  it('uses the reference constants', () => {
    expect(ENTRY_DROP).toBe(2.2)
    expect(ENTRY_SPRING).toBe(150)
    expect(ENTRY_DAMPING_RATIO).toBe(0.38)
    expect(ENTRY_DAMP).toBeCloseTo(2 * 0.38 * Math.sqrt(150), 12)
    expect(ENTRY_SETTLE).toBe(1.5)
  })

  it('starts at the drop height at rest and waits there before its delay', () => {
    expect(entrySpring(0)).toEqual({ y: ENTRY_DROP, v: 0 })
    expect(entrySpring(-1)).toEqual({ y: ENTRY_DROP, v: 0 })
    const early = entrySpring(1e-4)
    expect(early.y).toBeCloseTo(ENTRY_DROP, 3)
    expect(early.v).toBeLessThan(0)
  })

  it('solves y" = -k y - c y\' (matches a fine numerical integration)', () => {
    let y = ENTRY_DROP
    let v = 0
    const h = 1e-5
    for (let t = 0; t < 0.6 - 1e-9; t += h) {
      v += (-ENTRY_SPRING * y - ENTRY_DAMP * v) * h
      y += v * h
    }
    expect(entrySpringRaw(0.6)).toBeCloseTo(y, 3)
    expect(entrySpring(0.6).y).toBeCloseTo(y, 3) // the settle fade only acts in the last 0.3 s
  })

  it('overshoots below rest once (a visible bounce)', () => {
    let min = Infinity
    for (let t = 0; t < ENTRY_SETTLE; t += 0.005) min = Math.min(min, entrySpring(t).y)
    expect(min).toBeLessThan(-0.1)
  })

  it('settles within tolerance by 1.5 s and is exactly at rest from then on', () => {
    // The raw spring is within 5 mm of rest at 1.5 s (0.25 % of the drop) and stays there.
    for (let t = ENTRY_SETTLE; t < ENTRY_SETTLE + 2; t += 0.01) expect(Math.abs(entrySpringRaw(t))).toBeLessThan(0.005)
    for (const t of [ENTRY_SETTLE, ENTRY_SETTLE + 0.001, 3, 100]) expect(entrySpring(t)).toEqual({ y: 0, v: 0 })
    // Continuous into rest: no visible jump in the last frames.
    expect(Math.abs(entrySpring(ENTRY_SETTLE - 1 / 60).y)).toBeLessThan(0.001)
  })

  it('squashes below rest, stretches while falling, never squashes rigid parts', () => {
    expect(entrySquash(0, 0)).toBe(1)
    expect(entrySquash(-0.05, 0)).toBeCloseTo(0.88, 6)
    expect(entrySquash(-1, 0)).toBeCloseTo(0.8, 6) // capped
    expect(entrySquash(1, -5)).toBeCloseTo(1.05, 6)
    expect(entrySquash(1, -50)).toBeCloseTo(1.1, 6) // capped
    expect(entrySquash(0.075, -5)).toBeCloseTo(1.025, 6) // fades out over the last 15 cm
    expect(entrySquash(-0.05, 0, true)).toBe(1)
    expect(entrySquash(Number.NaN, 0)).toBe(1)
  })

  it('lasts the last delay plus the settle time', () => {
    expect(entryDuration([0, 0.16, 0.38])).toBeCloseTo(0.38 + ENTRY_SETTLE, 12)
    expect(entryDuration([])).toBe(0)
  })

  it('bobs gently from rest and loops', () => {
    expect(idleBob(0, 2)).toBe(0)
    expect(idleBob(IDLE_BOB.period / 2, 2)).toBeCloseTo(IDLE_BOB.amplitude * 2, 9)
    expect(idleBob(IDLE_BOB.period, 2)).toBeCloseTo(0, 9)
  })
})

describe('PartMotion', () => {
  function stack() {
    const root = new Group()
    const base = box(2, 1, 2)
    base.userData.entryDelay = 0
    const top = box(0.5, 0.2, 0.5, 1) // rests on the base
    top.userData.entryDelay = 0.1
    const side = box(0.4, 0.4, 0.4)
    side.position.x = 3
    side.userData.entryDelay = 0.5
    root.add(base, top, side)
    return { root, base, top, side }
  }

  it('finds the topmost tagged parts', () => {
    const { root, base } = stack()
    const inner = box(0.1, 0.1, 0.1)
    inner.userData.entryDelay = 9
    base.add(inner)
    expect(findEntryParts(root).map((p) => p.delay)).toEqual([0, 0.1, 0.5])
  })

  it('hides parts before their delay, drops them, and rests exactly after the entry', () => {
    const { root, base, top, side } = stack()
    const rest = snapshot(root)
    const m = new PartMotion(root, { entry: true, idle: false })
    expect(m.entryDuration).toBeCloseTo(0.5 + ENTRY_SETTLE, 12)
    m.pose(0)
    expect(base.visible).toBe(true)
    expect(top.visible).toBe(false)
    expect(side.visible).toBe(false)
    expect(base.position.y).toBeCloseTo(ENTRY_DROP, 6)
    m.pose(0.2)
    expect(top.visible).toBe(true)
    expect(side.visible).toBe(false)
    m.pose(m.entryDuration)
    expect(snapshot(root)).toEqual(rest)
    m.pose(50)
    expect(snapshot(root)).toEqual(rest)
  })

  it('squashes a landing part about its base and carries the part resting on it', () => {
    const { root, base, top } = stack()
    const m = new PartMotion(root, { entry: true, idle: false })
    // The base's first trough (deepest squash).
    let trough = 0
    let minY = Infinity
    for (let s = 0; s < 1; s += 0.001) {
      const y = entrySpring(s).y
      if (y < minY) {
        minY = y
        trough = s
      }
    }
    m.pose(trough)
    expect(base.scale.y).toBeLessThan(1)
    expect(base.scale.x).toBeGreaterThan(1)
    expect(base.position.y).toBeCloseTo(0, 9) // squash about its own base: the bottom stays on the ground
    // The top part (still falling or landing) rides on the squashed base: its motion includes the base's scale.
    const sy = base.scale.y
    const topAlone = entrySpring(trough - 0.1)
    const own = entrySquash(topAlone.y, topAlone.v)
    expect(top.scale.y).toBeCloseTo(own * sy, 9)
  })

  it('is deterministic: the same time gives the same transforms whatever came before', async () => {
    for (const id of ['box', 'parts']) {
      const content = await buildExample(id)
      const m = new PartMotion(content, { entry: true, idle: true })
      const times = [0.05, 0.4, 0.9, m.entryDuration - 0.01, m.entryDuration + 1.3, m.entryDuration + 7.7]
      const first = times.map((t) => {
        m.pose(t)
        return snapshot(content)
      })
      // Again in another order, after other times.
      for (const [i, t] of [...times.entries()].reverse()) {
        m.pose(t * 1.37 + 0.2)
        m.pose(t)
        expect(snapshot(content)).toEqual(first[i])
      }
      // A fresh build posed straight at a time matches too.
      const again = await buildExample(id)
      const m2 = new PartMotion(again, { entry: true, idle: true })
      m2.pose(times[2]!)
      expect(snapshot(again)).toEqual(first[2])
    }
  })

  it('calls idle functions with the idle time after the entry', () => {
    const { root, side } = stack()
    const calls: number[] = []
    side.userData.idle = (o: Object3D, t: number) => {
      calls.push(t)
      o.rotation.y = t
    }
    const m = new PartMotion(root, { entry: true, idle: true })
    m.pose(0.2)
    expect(calls).toEqual([])
    m.pose(m.entryDuration + 1.25)
    expect(calls.at(-1)).toBeCloseTo(1.25, 12)
    expect(side.rotation.y).toBeCloseTo(1.25, 12)
    m.restPose()
    expect(side.rotation.y).toBe(0)
  })

  it('bobs the whole object when it has no idle function; a throwing idle stops quietly', () => {
    const { root } = stack()
    const m = new PartMotion(root, { entry: false, idle: true })
    expect(m.entryDuration).toBe(0)
    m.pose(IDLE_BOB.period / 2)
    expect(root.position.y).toBeCloseTo(IDLE_BOB.amplitude * 1.2, 6) // height of the stack: 1.2
    const other = stack()
    other.root.userData.idle = () => {
      throw new Error('boom')
    }
    const m2 = new PartMotion(other.root, { entry: false, idle: true })
    expect(() => m2.pose(1)).not.toThrow()
    expect(other.root.position.y).toBe(0)
  })

  it('treats an untagged object as one part with delay 0', () => {
    const root = new Group()
    root.add(box(1, 1, 1))
    const m = new PartMotion(root, { entry: true, idle: false })
    expect(m.delays).toEqual([0])
    m.pose(0)
    expect(root.position.y).toBeCloseTo(ENTRY_DROP, 6)
  })
})

describe('object file motion', () => {
  const base = {
    version: 3,
    id: 'thing',
    name: 'Thing',
    mesh: { kind: 'primitive', primitive: 'box' },
  }

  it('is optional and stays absent when absent', () => {
    const file = parseObjectFile(base, 'thing.object.json')
    expect(file.motion).toBeUndefined()
    expect(serializeObjectFile(file)).not.toContain('motion')
  })

  it('defaults both flags to true and round-trips', () => {
    const file = parseObjectFile({ ...base, motion: {} }, 'thing.object.json')
    expect(file.motion).toEqual({ entry: true, idle: true })
    const off = parseObjectFile({ ...base, motion: { idle: false } }, 'thing.object.json')
    expect(off.motion).toEqual({ entry: true, idle: false })
    expect(parseObjectFile(JSON.parse(serializeObjectFile(off)), 'thing.object.json')).toEqual(off)
    expect(() => parseObjectFile({ ...base, motion: { entry: 'yes' } }, 'thing.object.json')).toThrow()
    expect(() => parseObjectFile({ ...base, motion: { spin: true } }, 'thing.object.json')).toThrow()
  })

  it('parts fixture finds three entry parts with delays [0, 0.1, 0.5]', async () => {
    const content = await buildExample('parts')
    expect(findEntryParts(content).map((p) => p.delay)).toEqual([0, 0.1, 0.5])
    const file = parseObjectFile(JSON.parse(fs.readFileSync(path.join(MODEL_FIXTURES, 'parts.object.json'), 'utf8')), 'parts')
    expect(file.motion).toEqual({ entry: true, idle: true })
  })

  it('is on for every model fixture, which opens with a look and round-trips byte for byte', () => {
    const styles = new Set<string>()
    for (const f of fs.readdirSync(MODEL_FIXTURES).filter((x) => x.endsWith('.object.json'))) {
      const raw = fs.readFileSync(path.join(MODEL_FIXTURES, f), 'utf8')
      const file = parseObjectFile(JSON.parse(raw), f)
      expect(file.motion, f).toEqual({ entry: true, idle: true })
      expect(file.look, f).toBeDefined()
      styles.add(file.look!.style)
      expect(serializeObjectFile(file)).toBe(raw)
    }
    expect(styles.has('illustration')).toBe(true)
  })
})
