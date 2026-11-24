import { posix } from 'node:path'
import { describe, expect, it } from 'vitest'
import { SchemaError } from '../src/schema/errors.js'
import { defaultSceneFile, type SceneFile, type SceneInstance } from '../src/schema/scene.js'
import {
  animatedState,
  diffInstances,
  environmentKey,
  instanceLoadError,
  isClick,
  resolveInstancePath,
  resolveSceneAsset,
  toSceneTransform,
} from '../src/stage/sceneGraph.js'

const inst = (id: string, over: Partial<SceneInstance> = {}): SceneInstance => ({
  id,
  object: `../objects/${id}.object.json`,
  transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
  visible: true,
  ...over,
})

describe('resolveInstancePath', () => {
  it('joins the path relative to the scene file directory', () => {
    expect(resolveInstancePath('zee/scenes/hero.scene.json', '../objects/hero.object.json')).toBe(
      'zee/objects/hero.object.json',
    )
    expect(resolveInstancePath('zee/scenes/hero.scene.json', 'local.object.json')).toBe('zee/scenes/local.object.json')
    expect(resolveInstancePath('zee/scenes/hero.scene.json', './a/./b/../c.object.json')).toBe(
      'zee/scenes/a/c.object.json',
    )
  })

  it('matches posix.join(dirname(scenePath), rel) for edge cases', () => {
    const cases: [string, string][] = [
      ['hero.scene.json', '../x.object.json'],
      ['a/b.scene.json', '../../../x.object.json'],
      ['zee/scenes/s.scene.json', 'sub//deep/x.object.json'],
      ['zee/scenes/s.scene.json', '..'],
      ['s.scene.json', 'x.object.json'],
      ['zee/scenes/s.scene.json', 'sub/'],
    ]
    for (const [scene, rel] of cases) {
      expect(resolveInstancePath(scene, rel), `${scene} + ${rel}`).toBe(posix.join(posix.dirname(scene), rel))
    }
  })

  it('resolveSceneAsset is the same rule (used for hdri paths)', () => {
    expect(resolveSceneAsset('zee/scenes/s.scene.json', '../env/sky.hdr')).toBe('zee/env/sky.hdr')
  })
})

describe('diffInstances', () => {
  it('reports added and removed ids in order', () => {
    const d = diffInstances([inst('a'), inst('b')], [inst('b'), inst('c'), inst('d')])
    expect(d).toEqual({ added: ['c', 'd'], removed: ['a'], changed: [], transformOnly: [] })
  })

  it('identical lists produce no differences', () => {
    expect(diffInstances([inst('a')], [inst('a')])).toEqual({ added: [], removed: [], changed: [], transformOnly: [] })
  })

  it('object path or materials changes are "changed"', () => {
    const d = diffInstances(
      [inst('a'), inst('b'), inst('c')],
      [
        inst('a', { object: '../objects/other.object.json' }),
        inst('b', { materials: [{ id: 'm', preset: 'toon', params: {} }] }),
        inst('c', { transform: { position: [1, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] } }),
      ],
    )
    expect(d.changed).toEqual(['a', 'b'])
    expect(d.transformOnly).toEqual(['c'])
  })

  it('transform and visible changes are "transformOnly"; a material change wins over a transform change', () => {
    const d = diffInstances(
      [inst('a'), inst('b'), inst('c')],
      [
        inst('a', { visible: false }),
        inst('b', { transform: { position: [0, 0, 0], rotation: [0, 90, 0], scale: [1, 1, 1] } }),
        inst('c', {
          transform: { position: [0, 2, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
          materials: [{ id: 'm', preset: 'clay', params: {} }],
        }),
      ],
    )
    expect(d.transformOnly).toEqual(['a', 'b'])
    expect(d.changed).toEqual(['c'])
  })

  it('removing a materials override is "changed"', () => {
    const withMat = inst('a', { materials: [{ id: 'm', preset: 'pbr', params: {} }] })
    expect(diffInstances([withMat], [inst('a')]).changed).toEqual(['a'])
  })
})

describe('instanceLoadError', () => {
  it('uses the schema message for SchemaError', () => {
    const err = new SchemaError('zee/objects/a.object.json', [{ path: 'mesh', message: 'Invalid input' }])
    expect(instanceLoadError(err, 'zee/objects/a.object.json')).toBe('zee/objects/a.object.json: mesh: Invalid input')
  })

  it('recognises a SchemaError by name across bundles', () => {
    const err = Object.assign(new Error('x.object.json: id: bad'), { name: 'SchemaError' })
    expect(instanceLoadError(err, 'x.object.json')).toBe('x.object.json: id: bad')
  })

  it('anything else is a missing object', () => {
    expect(instanceLoadError(new Error('GET failed: 404'), 'zee/objects/a.object.json')).toBe(
      'Missing object: zee/objects/a.object.json',
    )
    expect(instanceLoadError('nope', 'p.object.json')).toBe('Missing object: p.object.json')
  })
})

describe('animatedState', () => {
  const scene = (): SceneFile => {
    const f = defaultSceneFile('s', 'S')
    f.instances = [
      inst('a', { transform: { position: [1, 2, 3], rotation: [10, 20, 30], scale: [1, 1, 1] } }),
      inst('b'),
    ]
    f.lighting = { preset: 'studio', intensity: 2, rotation: 15 }
    f.environment.intensity = 0.5
    f.timeline = { duration: 2, fps: 30, loop: false, tracks: [] }
    return f
  }

  it('without tracks returns the static file values and no camera override', () => {
    const s = animatedState(scene(), 1)
    expect(s.instances.get('a')).toEqual({ position: [1, 2, 3], rotation: [10, 20, 30], scale: [1, 1, 1] })
    expect(s.instances.get('b')).toEqual({ position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] })
    expect(s.camera).toBeNull()
    expect(s.lighting).toEqual({ intensity: 2, rotation: 15 })
    expect(s.environmentIntensity).toBe(0.5)
  })

  it('tracks override only the animated property of the animated instance', () => {
    const f = scene()
    f.timeline.tracks = [
      {
        target: 'instance:a.rotation',
        keys: [
          { t: 0, value: [0, 0, 0], ease: 'linear' },
          { t: 2, value: [0, 360, 0], ease: 'linear' },
        ],
      },
    ]
    const s = animatedState(f, 1)
    expect(s.instances.get('a')).toEqual({ position: [1, 2, 3], rotation: [0, 180, 0], scale: [1, 1, 1] })
    expect(s.instances.get('b')!.rotation).toEqual([0, 0, 0])
  })

  it('camera, lighting and environment tracks', () => {
    const f = scene()
    f.timeline.tracks = [
      { target: 'camera.fov', keys: [{ t: 0, value: 30, ease: 'linear' }, { t: 2, value: 50, ease: 'linear' }] },
      { target: 'camera.target', keys: [{ t: 0, value: [0, 1, 0], ease: 'step' }] },
      { target: 'lighting.rotation', keys: [{ t: 0, value: 0, ease: 'linear' }, { t: 2, value: 90, ease: 'linear' }] },
      { target: 'lighting.intensity', keys: [{ t: 0, value: 4, ease: 'linear' }] },
      { target: 'environment.intensity', keys: [{ t: 0, value: 3, ease: 'linear' }] },
    ]
    const s = animatedState(f, 1)
    expect(s.camera).toEqual({ position: f.camera.position, target: [0, 1, 0], fov: 40 })
    expect(s.lighting).toEqual({ intensity: 4, rotation: 45 })
    expect(s.environmentIntensity).toBe(3)
  })

  it('tracks for unknown instances are ignored; loop wraps the evaluation time', () => {
    const f = scene()
    f.timeline.loop = true
    f.timeline.tracks = [
      { target: 'instance:ghost.position', keys: [{ t: 0, value: [9, 9, 9], ease: 'linear' }] },
      {
        target: 'instance:b.position',
        keys: [
          { t: 0, value: [0, 0, 0], ease: 'linear' },
          { t: 2, value: [2, 0, 0], ease: 'linear' },
        ],
      },
    ]
    const s = animatedState(f, 2.5)
    expect(s.instances.has('ghost')).toBe(false)
    expect(s.instances.get('b')!.position).toEqual([0.5, 0, 0])
  })

  it('returns copies, never the file arrays', () => {
    const f = scene()
    const s = animatedState(f, 0)
    s.instances.get('a')!.position[0] = 99
    expect(f.instances[0]!.transform.position[0]).toBe(1)
  })
})

describe('toSceneTransform', () => {
  it('converts radians to degrees and rounds to 4 decimals without negative zero', () => {
    const t = toSceneTransform([0.1 + 0.2, -0.00000001, 1], [Math.PI / 2, -Math.PI, 0], [1.000000001, 2, 0.5])
    expect(t).toEqual({ position: [0.3, 0, 1], rotation: [90, -180, 0], scale: [1, 2, 0.5] })
    expect(Object.is(t.position[1], 0)).toBe(true)
  })
})

describe('isClick', () => {
  it('accepts movements up to 4 px', () => {
    expect(isClick({ x: 10, y: 10 }, { x: 13, y: 12 })).toBe(true)
    expect(isClick({ x: 10, y: 10 }, { x: 14, y: 10 })).toBe(true)
    expect(isClick({ x: 10, y: 10 }, { x: 15, y: 10 })).toBe(false)
  })
})

describe('environmentKey', () => {
  it('changes only for kind, hdri and blur', () => {
    const env = defaultSceneFile('s', 'S').environment
    const k = environmentKey(env)
    expect(environmentKey({ ...env, intensity: 3, color: '#ffffff', background: 'environment' })).toBe(k)
    expect(environmentKey({ ...env, kind: 'sky' })).not.toBe(k)
    expect(environmentKey({ ...env, blur: 0.1 })).not.toBe(k)
    expect(environmentKey({ ...env, kind: 'hdri', hdri: 'a.hdr' })).not.toBe(environmentKey({ ...env, kind: 'hdri', hdri: 'b.hdr' }))
  })
})
