import { describe, expect, it } from 'vitest'
import { SchemaError } from '../src/schema/errors.js'
import {
  SCENE_FILE_SUFFIX,
  defaultSceneFile,
  parseSceneFile,
  sceneFileSchema,
  serializeSceneFile,
  type SceneFile,
} from '../src/schema/scene.js'

const inst = (id: string) => ({
  id,
  object: `../objects/${id}.object.json`,
  transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
  visible: true,
})

function withScene(patch: (s: Record<string, any>) => void): unknown {
  const s = JSON.parse(serializeSceneFile(defaultSceneFile('s', 'S')))
  patch(s)
  return s
}

function issuePaths(json: unknown): string[] {
  try {
    parseSceneFile(json, 'zee/scenes/s.scene.json')
  } catch (e) {
    expect(e).toBeInstanceOf(SchemaError)
    return (e as SchemaError).issues.map((i) => i.path)
  }
  return []
}

describe('scene schema', () => {
  it('has the file suffix', () => {
    expect(SCENE_FILE_SUFFIX).toBe('.scene.json')
  })

  it('round-trips the default scene with the documented defaults', () => {
    const file = defaultSceneFile('studio-shot', 'Studio shot')
    expect(file).toMatchObject({
      version: 1,
      instances: [],
      camera: { projection: 'perspective', fov: 45, position: [3, 2.2, 3], target: [0, 0.5, 0] },
      lighting: { preset: 'studio', intensity: 1, rotation: 0 },
      environment: { kind: 'studio', intensity: 1, background: 'color', color: '#1e1e1e', blur: 0.4 },
      post: { effects: [] },
      timeline: { duration: 4, fps: 30, loop: true, tracks: [] },
    })
    const text = serializeSceneFile(file)
    expect(text.endsWith('}\n')).toBe(true)
    expect(Object.keys(JSON.parse(text))).toEqual(['version', 'id', 'name', 'instances', 'camera', 'lighting', 'environment', 'post', 'timeline'])
    expect(parseSceneFile(JSON.parse(text), 'x')).toEqual(file)
    expect(serializeSceneFile(parseSceneFile(JSON.parse(text), 'x'))).toBe(text)
  })

  it('fills defaults from a minimal file', () => {
    const parsed = parseSceneFile({ version: 1, id: 'a', name: 'A' }, 'x')
    expect(parsed).toEqual(defaultSceneFile('a', 'A'))
    const withInst = parseSceneFile({ version: 1, id: 'a', name: 'A', instances: [{ id: 'hero', object: '../objects/hero.object.json' }] }, 'x')
    expect(withInst.instances[0]).toMatchObject({ visible: true, transform: { scale: [1, 1, 1] } })
  })

  it('rejects an unsupported version at path "version"', () => {
    expect(issuePaths({ version: 2, id: 'a', name: 'A' })).toEqual(['version'])
  })

  it('rejects an unknown top-level key and unknown nested keys', () => {
    expect(issuePaths(withScene((s) => (s.extra = 1)))).toEqual([''])
    expect(issuePaths(withScene((s) => (s.camera.zoom = 2)))).toEqual(['camera'])
  })

  it('rejects duplicate instance ids at instances.1.id', () => {
    expect(issuePaths(withScene((s) => (s.instances = [inst('hero'), inst('hero')])))).toEqual(['instances.1.id'])
  })

  it('rejects a non-kebab instance id', () => {
    expect(issuePaths(withScene((s) => (s.instances = [inst('Hero')])))).toEqual(['instances.0.id'])
  })

  it('rejects a bad track target', () => {
    const paths = issuePaths(
      withScene((s) => (s.timeline.tracks = [{ target: 'instance:hero.color', keys: [{ t: 0, value: 1, ease: 'linear' }] }])),
    )
    expect(paths).toEqual(['timeline.tracks.0.target'])
  })

  it('rejects a key past the duration', () => {
    const paths = issuePaths(
      withScene((s) => (s.timeline.tracks = [{ target: 'camera.fov', keys: [{ t: 4.5, value: 50, ease: 'linear' }] }])),
    )
    expect(paths).toEqual(['timeline.tracks.0.keys.0.t'])
  })

  it('rejects a number value on a vector track and a vector on a number track', () => {
    const vec = issuePaths(
      withScene((s) => (s.timeline.tracks = [{ target: 'instance:hero.position', keys: [{ t: 0, value: 1, ease: 'linear' }] }])),
    )
    expect(vec).toEqual(['timeline.tracks.0.keys.0.value'])
    const num = issuePaths(
      withScene((s) => (s.timeline.tracks = [{ target: 'camera.fov', keys: [{ t: 0, value: [1, 2, 3], ease: 'linear' }] }])),
    )
    expect(num).toEqual(['timeline.tracks.0.keys.0.value'])
  })

  it('accepts valid tracks and defaults ease to linear', () => {
    const parsed = parseSceneFile(
      withScene((s) => {
        s.instances = [inst('hero')]
        s.timeline.tracks = [
          { target: 'instance:hero.rotation', keys: [{ t: 0, value: [0, 0, 0] }, { t: 4, value: [0, 360, 0], ease: 'ease-in-out' }] },
          { target: 'environment.intensity', keys: [{ t: 2, value: 2, ease: 'step' }] },
        ]
      }),
      'x',
    )
    expect(parsed.timeline.tracks[0]!.keys[0]!.ease).toBe('linear')
  })

  it('enforces ranges', () => {
    expect(issuePaths(withScene((s) => (s.camera.fov = 5)))).toEqual(['camera.fov'])
    expect(issuePaths(withScene((s) => (s.camera.fov = 121)))).toEqual(['camera.fov'])
    expect(issuePaths(withScene((s) => (s.timeline.duration = 0)))).toEqual(['timeline.duration'])
    expect(issuePaths(withScene((s) => (s.timeline.duration = 601)))).toEqual(['timeline.duration'])
    expect(issuePaths(withScene((s) => (s.timeline.fps = 25)))).not.toEqual([])
    expect(issuePaths(withScene((s) => (s.lighting.intensity = 11)))).toEqual(['lighting.intensity'])
    expect(issuePaths(withScene((s) => (s.environment.blur = 2)))).toEqual(['environment.blur'])
    expect(issuePaths(withScene((s) => (s.environment.color = 'red')))).toEqual(['environment.color'])
    expect(issuePaths(withScene((s) => (s.lighting.preset = 'neon')))).toEqual(['lighting.preset'])
  })

  it('validates post effects per kind', () => {
    const ok: SceneFile['post']['effects'] = [
      { kind: 'bloom', strength: 1, radius: 0.5, threshold: 0.8 },
      { kind: 'vignette', amount: 0.3, softness: 0.5 },
      { kind: 'colorGrade', exposure: -1, contrast: 1.1, saturation: 1.2 },
      { kind: 'pixelate', size: 8 },
      { kind: 'grain', amount: 0.2 },
    ]
    expect(parseSceneFile(withScene((s) => (s.post.effects = ok)), 'x').post.effects).toEqual(ok)
    expect(issuePaths(withScene((s) => (s.post.effects = [{ kind: 'pixelate', size: 1.5 }])))).toEqual(['post.effects.0.size'])
    expect(issuePaths(withScene((s) => (s.post.effects = [{ kind: 'pixelate', size: 65 }])))).toEqual(['post.effects.0.size'])
    expect(issuePaths(withScene((s) => (s.post.effects = [{ kind: 'bloom', strength: 4, radius: 0, threshold: 0 }])))).toEqual(['post.effects.0.strength'])
    expect(issuePaths(withScene((s) => (s.post.effects = [{ kind: 'colorGrade', exposure: 6, contrast: 1, saturation: 1 }])))).toEqual(['post.effects.0.exposure'])
    expect(issuePaths(withScene((s) => (s.post.effects = [{ kind: 'blur' }])))).not.toEqual([])
  })

  it('requires hdri when the environment kind is hdri', () => {
    expect(issuePaths(withScene((s) => (s.environment.kind = 'hdri')))).toEqual(['environment.hdri'])
    const ok = parseSceneFile(withScene((s) => { s.environment.kind = 'hdri'; s.environment.hdri = '../hdr/a.hdr' }), 'x')
    expect(ok.environment.hdri).toBe('../hdr/a.hdr')
  })

  it('exposes described fields', () => {
    const shape = sceneFileSchema.shape
    for (const key of Object.keys(shape) as (keyof typeof shape)[]) {
      expect(shape[key].description, String(key)).toBeTruthy()
    }
  })

  it('accepts an optional instance animation and defaults it to absent', () => {
    const base = { version: 1, id: 'a', name: 'A' }
    const anim = { id: 'walk', offset: 0.5, speed: 1.5 }
    const f = parseSceneFile({ ...base, instances: [{ id: 'hero', object: '../objects/hero.object.json', animation: anim }] }, 'x')
    expect(f.instances[0]!.animation).toEqual(anim)
    const none = parseSceneFile({ ...base, instances: [{ id: 'hero', object: '../objects/hero.object.json', animation: null }] }, 'x')
    expect(none.instances[0]!.animation).toBeNull()
    const absent = parseSceneFile({ ...base, instances: [{ id: 'hero', object: '../objects/hero.object.json' }] }, 'x')
    expect(absent.instances[0]!.animation).toBeUndefined()
    expect(serializeSceneFile(f)).toContain('"animation"')
    expect(serializeSceneFile(absent)).not.toContain('"animation"')
  })

  it('rejects a bad instance animation speed', () => {
    expect(
      issuePaths({ version: 1, id: 'a', name: 'A', instances: [{ id: 'h', object: 'o', animation: { id: 'w', offset: 0, speed: 9 } }] }),
    ).toEqual(['instances.0.animation.speed'])
  })
})
