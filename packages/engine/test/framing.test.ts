import { BoxGeometry, Group, MathUtils, Mesh, MeshStandardMaterial, OrthographicCamera, PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { boundsWithShadow, lightDirection } from '../src/lighting/illustration.js'
import { resolveLook } from '../src/schema/look.js'
import { PartExplode } from '../src/rig/explode.js'
import { Stage } from '../src/stage/Stage.js'

describe('boundsWithShadow', () => {
  it('adds the projection of the box corners along the light onto the ground', () => {
    // Light from +X at 45°: a 1-high box casts a shadow 1 unit toward -X.
    const l: [number, number, number] = [Math.SQRT1_2, Math.SQRT1_2, 0]
    const b = boundsWithShadow([0, 0, 0], [1, 1, 1], l, 0)
    expect(b.min[0]).toBeCloseTo(-1, 9)
    expect(b.max).toEqual([1, 1, 1])
    expect(b.min[1]).toBe(0)
    expect(b.min[2]).toBeCloseTo(0, 9)
  })

  it('leaves the box alone for a light straight above, and ignores corners below the ground', () => {
    expect(boundsWithShadow([0, 0, 0], [1, 2, 1], [0, 1, 0], 0)).toEqual({ min: [0, 0, 0], max: [1, 2, 1] })
    expect(boundsWithShadow([0, -1, 0], [1, 0, 1], [1, 0.1, 0], 0)).toEqual({ min: [0, -1, 0], max: [1, 0, 1] })
  })
})

/** A Stage without a renderer: what `frameObject` touches. */
function framingStage(shadow: 'flat' | 'none') {
  const stage = Object.create(Stage.prototype) as Stage
  const object = new Group()
  object.add(new Mesh(new BoxGeometry(0.4, 3, 0.4).translate(0, 1.5, 0), new MeshStandardMaterial()))
  object.updateMatrixWorld(true)
  const perspective = new PerspectiveCamera(45, 1, 0.1, 100)
  const orthographic = new OrthographicCamera()
  perspective.position.set(3, 3, 3)
  const target = new Vector3()
  Object.assign(stage, {
    modeValue: 'object',
    object,
    motion: null,
    instances: new Map(),
    lookValue: resolveLook({ style: 'illustration', shadow, light: { azimuth: -30, elevation: 25 } }),
    camera: perspective,
    perspective,
    orthographic,
    controls: { target, update() {} },
    width: 400,
    height: 400,
  })
  ;(stage as unknown as { frameObject(): void }).frameObject()
  const radius = (perspective.position.distanceTo(target) * Math.sin(MathUtils.degToRad(45 / 2))) / 1.2
  return { target, radius }
}

describe('Stage object framing', () => {
  it('includes the flat cast shadow, which a box-only framing leaves out', () => {
    const look = resolveLook({ light: { azimuth: -30, elevation: 25 } })
    const l = lightDirection(look.light)
    const tip = new Vector3(-l[0] / l[1], 0, -l[2] / l[1]).multiplyScalar(3) // shadow of the top centre
    const plain = framingStage('none')
    expect(plain.target.distanceTo(tip)).toBeGreaterThan(plain.radius)
    const framed = framingStage('flat')
    expect(framed.target.distanceTo(tip)).toBeLessThanOrEqual(framed.radius + 1e-6)
    expect(framed.radius).toBeGreaterThan(plain.radius)
  })
})

describe('Stage object framing with an exploded view', () => {
  /** Three stacked boxes; `amount` > 0 spreads them along y through a PartExplode like the Stage builds. */
  function explodedStage(amount: number) {
    const stage = Object.create(Stage.prototype) as Stage
    const object = new Group()
    ;[0, 1, 2].forEach((i) => {
      const m = new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial())
      m.position.y = i * 1.1
      object.add(m)
    })
    object.updateMatrixWorld(true)
    const explode = new PartExplode(object)
    explode.setSpec(amount > 0 ? { amount, axis: 'y' } : null)
    if (amount > 0) explode.apply()
    const perspective = new PerspectiveCamera(45, 1, 0.1, 100)
    perspective.position.set(3, 3, 3)
    const target = new Vector3()
    Object.assign(stage, {
      modeValue: 'object',
      object,
      motion: null,
      explode,
      instances: new Map(),
      lookValue: null,
      camera: perspective,
      perspective,
      orthographic: new OrthographicCamera(),
      controls: { target, update() {} },
      width: 400,
      height: 400,
    })
    ;(stage as unknown as { frameObject(): void }).frameObject()
    const radius = (perspective.position.distanceTo(target) * Math.sin(MathUtils.degToRad(45 / 2))) / 1.2
    const top = object.children.at(-1)!.position.y + 0.5
    const after = object.children.map((c) => c.position.y)
    return { radius, top, target, after }
  }

  it('frames the spread parts: the radius grows and the top part stays inside', () => {
    const assembled = explodedStage(0)
    const spread = explodedStage(1)
    expect(spread.radius).toBeGreaterThan(assembled.radius)
    expect(Math.abs(spread.top - spread.target.y)).toBeLessThanOrEqual(spread.radius + 1e-6)
  })

  it('leaves the exploded view applied afterwards', () => {
    const spread = explodedStage(1)
    expect(spread.after[2]! - spread.after[0]!).toBeGreaterThan(2.2)
  })
})
