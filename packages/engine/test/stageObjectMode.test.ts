import { describe, expect, it } from 'vitest'
import { Group } from 'three'
import { shouldFrameObject, Stage } from '../src/stage/Stage.js'

/** A Stage without a renderer: only the object-mode animation state the methods under test touch. */
function fakeStage(state: Record<string, unknown>): Stage {
  const stage = Object.create(Stage.prototype) as Stage
  Object.assign(stage, { modeValue: 'object', animClock: 0, animPlaying: false, lastAnimTick: null, ...state })
  return stage
}

const player = () => {
  const poses: number[] = []
  return { poses, pose: (t: number) => void poses.push(t) }
}

describe('Stage object-mode animation pause', () => {
  it('pauseAnimation stops the clock and keeps the pose', () => {
    const p = player()
    const stage = fakeStage({ animPlaying: true, animClock: 0.7, lastAnimTick: 12, objectRuntime: { player: p } })
    expect(stage.animationPlaying).toBe(true)
    stage.pauseAnimation()
    expect(stage.animationPlaying).toBe(false)
    expect((stage as unknown as { animClock: number }).animClock).toBe(0.7)
    expect(p.poses).toEqual([])
  })

  it('setAnimationTime poses and pauses playback', () => {
    const p = player()
    const stage = fakeStage({ animPlaying: true, objectRuntime: { player: p } })
    stage.setAnimationTime(0.4)
    expect(p.poses).toEqual([0.4])
    expect(stage.animationPlaying).toBe(false)
  })

  it('pauseAnimation is ignored in scene mode', () => {
    const stage = fakeStage({ modeValue: 'scene', animPlaying: true })
    stage.pauseAnimation()
    expect((stage as unknown as { animPlaying: boolean }).animPlaying).toBe(true)
  })
})

describe('Stage.glbClipNames', () => {
  it('lists the zeeClips names of the current object', () => {
    const obj = new Group()
    obj.userData.zeeClips = [{ name: 'Run' }, { name: 'Idle' }]
    expect(fakeStage({ object: obj }).glbClipNames()).toEqual(['Run', 'Idle'])
  })

  it('is empty without clips, without an object, and in scene mode', () => {
    expect(fakeStage({ object: new Group() }).glbClipNames()).toEqual([])
    expect(fakeStage({ object: null }).glbClipNames()).toEqual([])
    const obj = new Group()
    obj.userData.zeeClips = [{ name: 'Run' }]
    expect(fakeStage({ object: obj, modeValue: 'scene' }).glbClipNames()).toEqual([])
  })
})

describe('shouldFrameObject', () => {
  it('frames unless keepCamera is set', () => {
    expect(shouldFrameObject()).toBe(true)
    expect(shouldFrameObject({})).toBe(true)
    expect(shouldFrameObject({ keepCamera: false })).toBe(true)
    expect(shouldFrameObject({ keepCamera: true })).toBe(false)
  })
})

describe('Stage part motion (entry/idle)', () => {
  const motionStage = async (extra: Record<string, unknown> = {}) => {
    const { PartMotion } = await import('../src/rig/entry.js')
    const { BoxGeometry, Mesh, MeshStandardMaterial } = await import('three')
    const root = new Group()
    const part = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
    part.userData.entryDelay = 0.2
    root.add(part)
    const motion = new PartMotion(root, { entry: true, idle: false })
    const stage = fakeStage({ motion, motionClock: 0, motionPlaying: true, lastMotionTick: null, ...extra })
    return { stage, part, motion }
  }

  it('setMotionTime poses deterministically and pauses; replayEntry restarts from 0', async () => {
    const { stage, part, motion } = await motionStage()
    stage.setMotionTime(0.1)
    expect(part.visible).toBe(false)
    expect(stage.motionState).toEqual({ entry: true, idle: false, entryDuration: motion.entryDuration, time: 0.1, playing: false })
    stage.setMotionTime(0.5)
    const y = part.position.y
    stage.setMotionTime(1.1)
    stage.setMotionTime(0.5)
    expect(part.position.y).toBe(y)
    stage.replayEntry()
    expect(stage.motionState).toMatchObject({ time: 0, playing: true })
    expect(part.visible).toBe(false)
  })

  it('has no motion state in scene mode or without motion', async () => {
    expect(fakeStage({ motion: null }).motionState).toBeNull()
    const { stage } = await motionStage({ modeValue: 'scene' })
    expect(stage.motionState).toBeNull()
  })
})

describe('Stage.setObject reuse of model meshes', () => {
  it('keeps a model mesh at the same module version and reloads it at another', async () => {
    const mesh = { kind: 'model', module: './a.model.js' } as const
    const file = { mesh } as never
    const object = new Group()
    const calls: string[] = []
    const stage = fakeStage({
      object,
      loadToken: 0,
      sceneToken: 0,
      modelVersion: 3,
      objectRuntime: { meshKey: JSON.stringify(mesh), baseUrl: 'http://x/', modelVersion: 3 },
      updateObject: async () => {
        calls.push('update')
        return { warnings: [], error: null }
      },
    })
    await stage.setObject(file, 'http://x/')
    await stage.setObject(file, 'http://x/', { modelVersion: 3 })
    expect(calls).toEqual(['update', 'update'])
    // Another version: a fresh load (which fails here without a server), not the kept mesh.
    const fetchMock = async () => new Response('', { status: 404 })
    const g = globalThis as { fetch: unknown }
    const saved = g.fetch
    g.fetch = fetchMock
    try {
      await expect(stage.setObject(file, 'http://x/', { modelVersion: 4 })).rejects.toThrow(/Failed to load mesh/)
    } finally {
      g.fetch = saved
    }
    expect(calls).toEqual(['update', 'update'])
  })
})

describe('Stage view options', () => {
  const viewStage = async (extra: Record<string, unknown> = {}) => {
    const { Color, GridHelper, Scene } = await import('three')
    const grid = new GridHelper(1, 1)
    const modes: string[] = []
    let clearAlpha = 1
    const scene = new Scene()
    const defaultBackground = new Color(0x1e1e1e)
    scene.background = defaultBackground
    const stage = fakeStage({
      helpers: [grid],
      scene,
      defaultBackground,
      lookBackground: new Color(),
      viewBackgroundColor: new Color(),
      view: { grid: true, background: 'default', contactShadow: false },
      lookValue: null,
      exporting: false,
      lookShadows: { setMode: (m: string) => modes.push(m), setColors() {} },
      renderer: { setClearAlpha: (a: number) => void (clearAlpha = a) },
      controls: { mouseButtons: { LEFT: 0, MIDDLE: 1, RIGHT: 2 } },
      ...extra,
    })
    return { stage, grid, modes, scene, defaultBackground, alpha: () => clearAlpha }
  }

  it('toggles the grid, sets the background and the contact shadow in the viewport only', async () => {
    const { stage, grid, modes, scene, defaultBackground, alpha } = await viewStage()
    stage.setViewOptions({ grid: false })
    expect(grid.visible).toBe(false)
    stage.setViewOptions({ background: 'light', contactShadow: true })
    expect((scene.background as { getHexString(): string }).getHexString()).toBe('f4f1ed')
    expect(modes.at(-1)).toBe('contact')
    stage.setViewOptions({ background: 'transparent' })
    expect(scene.background).toBeNull()
    expect(alpha()).toBe(0)
    stage.setViewOptions({ background: { color: '#336699' } })
    expect((scene.background as { getHexString(): string }).getHexString()).toBe('336699')
    expect(alpha()).toBe(1)
    expect(stage.viewOptions).toEqual({ grid: false, background: { color: '#336699' }, contactShadow: true })
    // A render sees the stage background, no grid and no view shadow.
    ;(stage as unknown as { exporting: boolean }).exporting = true
    stage.setViewOptions({ grid: true })
    expect(scene.background).toBe(defaultBackground)
    expect(grid.visible).toBe(false)
    expect(modes.at(-1)).toBe('none')
  })

  it('an illustration look hides the grid and keeps its own background', async () => {
    const { resolveLook } = await import('../src/schema/look.js')
    const { stage, grid, scene } = await viewStage({ lookValue: resolveLook({ style: 'illustration', background: { color: '#96a2ff', dark: '#222169' } }) })
    stage.setViewOptions({ grid: true, background: 'light' })
    expect(grid.visible).toBe(false)
    expect((scene.background as { getHexString(): string }).getHexString()).toBe('96a2ff')
  })

  it('sets the primary-button navigate tool', async () => {
    const { stage } = await viewStage()
    const buttons = (stage as unknown as { controls: { mouseButtons: Record<string, number> } }).controls.mouseButtons
    stage.setNavigateTool('pan')
    expect(buttons.LEFT).toBe(2)
    stage.setNavigateTool('zoom')
    expect(buttons.LEFT).toBe(1)
    stage.setNavigateTool('orbit')
    expect(buttons.LEFT).toBe(0)
    expect(stage.navigate).toBe('orbit')
  })
})
