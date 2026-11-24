// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  defaultObjectFile,
  defaultSceneFile,
  parseSceneFile,
  serializeObjectFile,
  serializeSceneFile,
  type SceneFile,
  type WorkspaceEvent,
} from '@zee-tool/engine'
import { relativePath, resolveScenePath, toKebabId, uniqueId } from '../src/scene/useSceneTab'

// ---------------------------------------------------------------------------------------------
// Fakes: an in-memory workspace behind the client module, and a Stage that records calls.
// ---------------------------------------------------------------------------------------------
type Transform = SceneFile['instances'][number]['transform']
type GizmoEvent = { instanceId: string; transform: Transform; phase: 'start' | 'change' | 'end' }

const fakes = vi.hoisted(() => {
  const files = new Map<string, string>()
  const listeners = new Set<(e: unknown) => void>()

  class FakeStage {
    static instances: FakeStage[] = []
    static async create() {
      const s = new FakeStage()
      FakeStage.instances.push(s)
      return s
    }
    stats = { fps: 60, frameMs: 16 }
    time = 0
    playing = false
    timeCbs = new Set<(time: number, playing: boolean) => void>()
    onTime(cb: (time: number, playing: boolean) => void) {
      this.timeCbs.add(cb)
      return () => void this.timeCbs.delete(cb)
    }
    backend = 'webgpu'
    gizmoCbs = new Set<(e: unknown) => void>()
    pickCbs = new Set<(id: string | null) => void>()
    calls: { method: string; args: unknown[] }[] = []
    selectedId: string | null = null
    private log(method: string, args: unknown[]) {
      this.calls.push({ method, args })
    }
    async setScene(file: { instances: { id: string }[] }, path: string, deps: unknown) {
      this.log('setScene', [file, path, deps])
      return {
        instances: Object.fromEntries(
          file.instances.map((i) => [i.id, { warnings: [], error: i.id === 'ghost' ? 'Missing object: objects/ghost.object.json' : null }]),
        ),
        warnings: [],
      }
    }
    updateScene(file: unknown) {
      this.log('updateScene', [file])
    }
    select(id: string | null) {
      this.selectedId = id
      this.log('select', [id])
    }
    get selected() {
      return this.selectedId
    }
    setGizmoMode(mode: string) {
      this.log('setGizmoMode', [mode])
    }
    onPick(cb: (id: string | null) => void) {
      this.pickCbs.add(cb)
      return () => void this.pickCbs.delete(cb)
    }
    onGizmo(cb: (e: unknown) => void) {
      this.gizmoCbs.add(cb)
      return () => void this.gizmoCbs.delete(cb)
    }
    setProjection() {}
    setCameraPreset() {}
    start() {}
    stop() {}
    resize() {}
    dispose() {}
    async setObject() {
      return { warnings: [], error: null }
    }
    applyTransform() {}
    async applyMaterials() {
      return { warnings: [], error: null }
    }
    currentModuleParams() {
      return null
    }
    gizmo(e: unknown) {
      for (const cb of [...this.gizmoCbs]) cb(e)
    }
    pick(id: string | null) {
      for (const cb of [...this.pickCbs]) cb(id)
    }
    count(method: string) {
      return this.calls.filter((c) => c.method === method).length
    }
    last(method: string) {
      return [...this.calls].reverse().find((c) => c.method === method)?.args
    }
  }
  return { files, listeners, FakeStage }
})

vi.mock('@zee-tool/engine/stage', () => ({
  CAMERA_PRESETS: { front: {}, back: {}, left: {}, right: {}, top: {}, bottom: {}, iso: {} },
  MeshLoadError: class MeshLoadError extends Error {
    src = ''
  },
  Stage: fakes.FakeStage,
}))

vi.mock('../src/workspace/client', async () => {
  const engine = await import('@zee-tool/engine')
  class NotFoundError extends Error {}
  const read = (p: string) => {
    const t = fakes.files.get(p)
    if (t === undefined) throw new NotFoundError(`${p}: not found`)
    return JSON.parse(t) as unknown
  }
  const index = () => {
    const paths = [...fakes.files.keys()].sort()
    return {
      objects: paths
        .filter((p) => p.endsWith('.object.json'))
        .map((p) => {
          const f = engine.parseObjectFile(read(p), p)
          return { path: p, id: f.id, name: f.name, error: null, meshKind: f.mesh.kind }
        }),
      scenes: paths
        .filter((p) => p.endsWith('.scene.json'))
        .map((p) => {
          const f = engine.parseSceneFile(read(p), p)
          return { path: p, id: f.id, name: f.name, error: null, instances: f.instances.length }
        }),
    }
  }
  return {
    NotFoundError,
    fetchIndex: vi.fn(async () => index()),
    fetchObject: vi.fn(async (p: string) => engine.parseObjectFile(read(p), p)),
    fetchScene: vi.fn(async (p: string) => engine.parseSceneFile(read(p), p)),
    saveObject: vi.fn(async (p: string, f: Parameters<typeof engine.serializeObjectFile>[0]) => {
      fakes.files.set(p, engine.serializeObjectFile(f))
    }),
    saveScene: vi.fn(async (p: string, f: Parameters<typeof engine.serializeSceneFile>[0]) => {
      fakes.files.set(p, engine.serializeSceneFile(f))
    }),
    fetchText: vi.fn(async (p: string) => fakes.files.get(p) ?? null),
    saveText: vi.fn(async (p: string, t: string) => {
      fakes.files.set(p, t)
    }),
    saveBinary: vi.fn(async () => {}),
    assetUrl: (o: string, r: string) => `/__zee/asset/${o}/${r}`,
    objectBaseUrl: (o: string) => `http://localhost/__zee/asset/${o.split('/').slice(0, -1).join('/')}/`,
    subscribe: (cb: (e: unknown) => void) => {
      fakes.listeners.add(cb)
      return () => void fakes.listeners.delete(cb)
    },
  }
})

// Imported after the mocks so App sees the fakes.
const client = await import('../src/workspace/client')
const { App } = await import('../src/App')
const FakeStage = fakes.FakeStage

const SCENE = 'scenes/shot.scene.json'
const HERO = 'objects/hero.object.json'
const CRATE = 'objects/crate.object.json'
const T0: Transform = { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] }

function sceneWith(instances: SceneFile['instances']): SceneFile {
  return { ...defaultSceneFile('shot', 'Hero shot'), instances }
}
const inst = (id: string, object = '../objects/hero.object.json', transform: Transform = T0) => ({
  id,
  object,
  transform,
  visible: true,
})

function writeScene(file: SceneFile) {
  fakes.files.set(SCENE, serializeSceneFile(file))
}
function diskScene(path = SCENE): SceneFile {
  return parseSceneFile(JSON.parse(fakes.files.get(path)!), path)
}
function emit(e: WorkspaceEvent) {
  act(() => {
    for (const cb of [...fakes.listeners]) cb(e)
  })
}

async function openScene() {
  render(<App />)
  const row = await screen.findByTestId('inventory-scene-row')
  fireEvent.click(row)
  await screen.findByTestId('scene-viewport')
  await waitFor(() => expect(stage()?.count('setScene')).toBeGreaterThan(0))
  return stage()!
}
const stage = () => FakeStage.instances[FakeStage.instances.length - 1]

beforeEach(() => {
  fakes.files.clear()
  fakes.listeners.clear()
  FakeStage.instances = []
  vi.clearAllMocks()
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
  // base-ui's ScrollArea reads animations, which jsdom does not implement.
  Element.prototype.getAnimations ??= () => []
  fakes.files.set(HERO, serializeObjectFile(defaultObjectFile('hero', 'Hero', { kind: 'primitive', primitive: 'box' })))
  fakes.files.set(CRATE, serializeObjectFile(defaultObjectFile('crate', 'Crate', { kind: 'primitive', primitive: 'box' })))
  writeScene(sceneWith([inst('hero')]))
})
afterEach(cleanup)

// ---------------------------------------------------------------------------------------------
describe('scene path helpers', () => {
  it('resolves instance paths relative to the scene file', () => {
    expect(resolveScenePath(SCENE, '../objects/hero.object.json')).toBe(HERO)
    expect(resolveScenePath(SCENE, './props/a.object.json')).toBe('scenes/props/a.object.json')
    expect(resolveScenePath('scenes/sub/x.scene.json', '../../objects//b.object.json')).toBe('objects/b.object.json')
  })

  it('makes object paths relative to the scene file', () => {
    expect(relativePath(SCENE, HERO)).toBe('../objects/hero.object.json')
    expect(relativePath(SCENE, 'scenes/props/a.object.json')).toBe('props/a.object.json')
    expect(relativePath('x.scene.json', HERO)).toBe('objects/hero.object.json')
  })

  it('derives kebab-case ids and makes them unique', () => {
    expect(toKebabId('Hero Shot')).toBe('hero-shot')
    expect(toKebabId('  Café — Night #2 ')).toBe('cafe-night-2')
    expect(toKebabId('!!!')).toBe('scene')
    expect(uniqueId('hero', [])).toBe('hero')
    expect(uniqueId('hero', ['hero'])).toBe('hero-2')
    expect(uniqueId('hero', ['hero', 'hero-2'])).toBe('hero-3')
  })
})

describe('scene tabs', () => {
  it('opening a scene from the inventory loads it into a scene tab and the Stage', async () => {
    const s = await openScene()
    expect(client.fetchScene).toHaveBeenCalledWith(SCENE)
    expect(screen.getByTestId('tab').textContent).toContain('Hero shot')
    const [file, path, deps] = s.last('setScene') as [SceneFile, string, { loadObject(p: string): Promise<unknown>; objectBaseUrl(p: string): string }]
    expect(path).toBe(SCENE)
    expect(file.instances.map((i) => i.id)).toEqual(['hero'])
    await expect(deps.loadObject(HERO)).resolves.toMatchObject({ id: 'hero' })
    expect(client.fetchObject).toHaveBeenCalledWith(HERO)
    expect(deps.objectBaseUrl(HERO)).toBe('http://localhost/__zee/asset/objects/')
  })

  it('a gizmo drag updates the Instance section live and commits once with "Move <id>"', async () => {
    const s = await openScene()
    act(() => s.pick('hero'))
    expect(s.last('select')).toEqual(['hero'])
    expect(await screen.findByTestId('transform-position-x')).toHaveProperty('value', '0')
    const moved = (x: number): Transform => ({ ...T0, position: [x, 0, 0] })
    act(() => s.gizmo({ instanceId: 'hero', transform: T0, phase: 'start' } satisfies GizmoEvent))
    act(() => s.gizmo({ instanceId: 'hero', transform: moved(1), phase: 'change' } satisfies GizmoEvent))
    act(() => s.gizmo({ instanceId: 'hero', transform: moved(2), phase: 'change' } satisfies GizmoEvent))
    expect(screen.getByTestId('transform-position-x')).toHaveProperty('value', '2')
    expect(client.saveScene).not.toHaveBeenCalled()
    act(() => s.gizmo({ instanceId: 'hero', transform: moved(2), phase: 'end' } satisfies GizmoEvent))
    expect(client.saveScene).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(diskScene().instances[0]!.transform.position).toEqual([2, 0, 0]))
    expect(screen.getByTestId('undo').getAttribute('aria-label')).toContain('Undo Move hero')
  })

  it('a gizmo end keys animated properties at the playhead and leaves the rest transform', async () => {
    writeScene({
      ...sceneWith([inst('hero')]),
      timeline: {
        duration: 4,
        fps: 30,
        loop: true,
        tracks: [{ target: 'instance:hero.position', keys: [{ t: 0, value: [0, 0, 0], ease: 'linear' }] }],
      },
    })
    const s = await openScene()
    act(() => s.pick('hero'))
    s.time = 1
    act(() => s.gizmo({ instanceId: 'hero', transform: T0, phase: 'start' } satisfies GizmoEvent))
    act(() =>
      s.gizmo({ instanceId: 'hero', transform: { ...T0, position: [3, 0, 0], scale: [2, 2, 2] }, phase: 'end' } satisfies GizmoEvent),
    )
    await waitFor(() => expect(client.saveScene).toHaveBeenCalledTimes(1))
    const saved = diskScene()
    expect(saved.instances[0]!.transform.position).toEqual([0, 0, 0])
    expect(saved.instances[0]!.transform.scale).toEqual([2, 2, 2])
    expect(saved.timeline.tracks[0]!.keys).toEqual([
      { t: 0, value: [0, 0, 0], ease: 'linear' },
      { t: 1, value: [3, 0, 0], ease: 'ease-in-out' },
    ])
    expect(screen.getByTestId('undo').getAttribute('aria-label')).toContain('Undo Key position hero')
  })

  it('rotate and scale gizmo modes label the commit Rotate / Scale', async () => {
    const s = await openScene()
    act(() => s.pick('hero'))
    fireEvent.keyDown(document.body, { key: 'e' })
    expect(s.last('setGizmoMode')).toEqual(['rotate'])
    act(() => s.gizmo({ instanceId: 'hero', transform: T0, phase: 'start' }))
    act(() => s.gizmo({ instanceId: 'hero', transform: { ...T0, rotation: [0, 45, 0] }, phase: 'end' }))
    expect(screen.getByTestId('undo').getAttribute('aria-label')).toContain('Undo Rotate hero')
    fireEvent.click(screen.getByTestId('gizmo-mode-scale'))
    expect(s.last('setGizmoMode')).toEqual(['scale'])
    expect(screen.getByTestId('gizmo-mode-scale').getAttribute('aria-pressed')).toBe('true')
  })

  it('an outside edit during a gizmo drag wins: re-read at the end instead of saving', async () => {
    const s = await openScene()
    act(() => s.pick('hero'))
    const fetchesBefore = vi.mocked(client.fetchScene).mock.calls.length
    act(() => s.gizmo({ instanceId: 'hero', transform: T0, phase: 'start' }))
    act(() => s.gizmo({ instanceId: 'hero', transform: { ...T0, position: [5, 0, 0] }, phase: 'change' }))
    // An agent writes the scene while the user drags.
    writeScene(sceneWith([inst('hero', '../objects/hero.object.json', { ...T0, position: [0, 9, 0] })]))
    emit({ type: 'scene-changed', path: SCENE })
    // The re-fetch waits for the gesture's end.
    expect(vi.mocked(client.fetchScene).mock.calls.length).toBe(fetchesBefore)
    act(() => s.gizmo({ instanceId: 'hero', transform: { ...T0, position: [5, 0, 0] }, phase: 'end' }))
    await waitFor(() => expect(screen.getByTestId('transform-position-y')).toHaveProperty('value', '9'))
    expect(screen.getByTestId('transform-position-x')).toHaveProperty('value', '0')
    expect(client.saveScene).not.toHaveBeenCalled()
    expect(diskScene().instances[0]!.transform.position).toEqual([0, 9, 0])
  })

  it('the echo of our own save during a drag does not lose the drag', async () => {
    const s = await openScene()
    act(() => s.pick('hero'))
    act(() => s.gizmo({ instanceId: 'hero', transform: T0, phase: 'start' }))
    act(() => s.gizmo({ instanceId: 'hero', transform: { ...T0, position: [1, 0, 0] }, phase: 'end' }))
    expect(client.saveScene).toHaveBeenCalledTimes(1)
    // Second drag starts before the watcher reports the first save.
    act(() => s.gizmo({ instanceId: 'hero', transform: { ...T0, position: [1, 0, 0] }, phase: 'start' }))
    emit({ type: 'scene-changed', path: SCENE })
    act(() => s.gizmo({ instanceId: 'hero', transform: { ...T0, position: [3, 0, 0] }, phase: 'end' }))
    await waitFor(() => expect(client.saveScene).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(diskScene().instances[0]!.transform.position).toEqual([3, 0, 0]))
  })

  it('Add to scene adds an instance with a relative path and a deduplicated id', async () => {
    await openScene()
    const heroRow = screen.getAllByTestId('inventory-row').find((r) => r.dataset.path === HERO)!
    const add = within(heroRow.closest('li')!).getByTestId('inventory-add-to-scene')
    fireEvent.click(add)
    await waitFor(() => expect(diskScene().instances.map((i) => i.id)).toEqual(['hero', 'hero-2']))
    expect(diskScene().instances[1]).toEqual({ id: 'hero-2', object: '../objects/hero.object.json', transform: T0, visible: true })
    const crateRow = screen.getAllByTestId('inventory-row').find((r) => r.dataset.path === CRATE)!
    fireEvent.click(within(crateRow.closest('li')!).getByTestId('inventory-add-to-scene'))
    await waitFor(() => expect(diskScene().instances.map((i) => i.id)).toEqual(['hero', 'hero-2', 'crate']))
    expect(diskScene().instances[2]!.object).toBe('../objects/crate.object.json')
    expect(screen.getByTestId('undo').getAttribute('aria-label')).toContain('Undo Add crate')
  })

  it('a transform commit takes the cheap updateScene path; adding an instance rebuilds with setScene', async () => {
    const s = await openScene()
    act(() => s.pick('hero'))
    const rebuilds = s.count('setScene')
    act(() => s.gizmo({ instanceId: 'hero', transform: T0, phase: 'start' }))
    act(() => s.gizmo({ instanceId: 'hero', transform: { ...T0, position: [4, 0, 0] }, phase: 'end' }))
    await waitFor(() => expect((s.last('updateScene')?.[0] as SceneFile).instances[0]!.transform.position).toEqual([4, 0, 0]))
    expect(s.count('setScene')).toBe(rebuilds)
    const crateRow = screen.getAllByTestId('inventory-row').find((r) => r.dataset.path === CRATE)!
    fireEvent.click(within(crateRow.closest('li')!).getByTestId('inventory-add-to-scene'))
    await waitFor(() => expect(s.count('setScene')).toBe(rebuilds + 1))
    expect(s.last('select')).toEqual(['crate'])
  })

  it('O on a scene tab toggles the scene camera projection in the file', async () => {
    await openScene()
    expect(screen.getByTestId('projection-toggle').dataset.projection).toBe('perspective')
    fireEvent.keyDown(document.body, { key: 'o' })
    await waitFor(() => expect(diskScene().camera.projection).toBe('orthographic'))
    expect(screen.getByTestId('projection-toggle').dataset.projection).toBe('orthographic')
    expect(screen.getByTestId('undo').getAttribute('aria-label')).toContain('Undo Projection')
  })

  it('Add to scene is disabled while no scene tab is active', async () => {
    render(<App />)
    const rows = await screen.findAllByTestId('inventory-add-to-scene')
    expect(rows.every((b) => (b as HTMLButtonElement).disabled)).toBe(true)
  })

  it('Delete removes the selected instance; W/E/R and Escape are ignored while typing', async () => {
    writeScene(sceneWith([inst('hero'), inst('crate', '../objects/crate.object.json')]))
    const s = await openScene()
    act(() => s.pick('crate'))
    const field = await screen.findByTestId('transform-position-x')
    field.focus()
    fireEvent.keyDown(field, { key: 'r' })
    fireEvent.keyDown(field, { key: 'Backspace' })
    expect(s.count('setGizmoMode')).toBe(1) // only the initial sync
    expect(client.saveScene).not.toHaveBeenCalled()
    field.blur()
    fireEvent.keyDown(document.body, { key: 'Delete' })
    await waitFor(() => expect(diskScene().instances.map((i) => i.id)).toEqual(['hero']))
    expect(screen.getByTestId('undo').getAttribute('aria-label')).toContain('Undo Remove crate')
    expect(s.last('select')).toEqual([null])
  })

  it('Escape deselects', async () => {
    const s = await openScene()
    act(() => s.pick('hero'))
    await screen.findByTestId('transform-position-x')
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(s.last('select')).toEqual([null])
    expect(screen.queryByTestId('transform-position-x')).toBeNull()
  })

  it('the Instance section removes an instance and shows a missing object error', async () => {
    writeScene(sceneWith([inst('hero'), inst('ghost', '../objects/ghost.object.json')]))
    const s = await openScene()
    act(() => s.pick('ghost'))
    expect((await screen.findByTestId('instance-error')).textContent).toBe('Missing object: objects/ghost.object.json')
    fireEvent.click(screen.getByTestId('instance-remove'))
    await waitFor(() => expect(diskScene().instances.map((i) => i.id)).toEqual(['hero']))
  })

  it('has no create affordance: a scene the agent writes appears in the Library live and opens', async () => {
    render(<App />)
    await screen.findByTestId('inventory-scene-row')
    expect(screen.queryByTestId('inventory-new-scene')).toBeNull()
    expect(screen.queryByTestId('home-new')).toBeNull()
    expect(screen.queryByRole('button', { name: /^New\b/ })).toBeNull()
    // The agent writes a second scene; the watcher's event refreshes the index.
    fakes.files.set('scenes/night.scene.json', serializeSceneFile(defaultSceneFile('night', 'Night')))
    emit({ type: 'scene-changed', path: 'scenes/night.scene.json' })
    const row = await waitFor(() => {
      const r = screen.getAllByTestId('inventory-scene-row').find((el) => el.dataset.path === 'scenes/night.scene.json')
      expect(r).toBeTruthy()
      return r!
    })
    fireEvent.click(row)
    await waitFor(() => expect(stage()?.last('setScene')?.[1]).toBe('scenes/night.scene.json'))
    expect(screen.getAllByTestId('tab').find((t) => t.dataset.active === 'true')!.textContent).toContain('Night')
    expect(client.saveText).not.toHaveBeenCalled()
  })
})

// ---------------------------------------------------------------------------------------------
describe('app shell layout', () => {
  afterEach(() => localStorage.clear())

  it('[ and ] collapse the side columns, ⌘. hides all chrome, and the layout is persisted', async () => {
    localStorage.clear()
    await openScene()
    expect(screen.getByTestId('library-column')).toBeTruthy()
    expect(screen.getByTestId('inspector-column')).toBeTruthy()

    fireEvent.keyDown(document.body, { key: '[' })
    expect(screen.queryByTestId('library-column')).toBeNull()
    fireEvent.keyDown(document.body, { key: ']' })
    expect(screen.queryByTestId('inspector-column')).toBeNull()
    expect(JSON.parse(localStorage.getItem('zee.layout.v1')!)).toMatchObject({ library: { collapsed: true }, inspector: { collapsed: true } })
    fireEvent.keyDown(document.body, { key: '[' })
    fireEvent.keyDown(document.body, { key: ']' })
    expect(screen.getByTestId('library-column')).toBeTruthy()
    expect(screen.getByTestId('inspector-column')).toBeTruthy()

    fireEvent.keyDown(document.body, { key: '.', metaKey: true })
    expect(screen.queryByTestId('top-bar')).toBeNull()
    expect(screen.queryByTestId('library-column')).toBeNull()
    expect(screen.queryByTestId('inspector-column')).toBeNull()
    fireEvent.click(screen.getByTestId('show-interface'))
    expect(screen.getByTestId('top-bar')).toBeTruthy()
    fireEvent.keyDown(document.body, { key: '.', ctrlKey: true })
    expect(screen.queryByTestId('top-bar')).toBeNull()
    fireEvent.keyDown(document.body, { key: '.', ctrlKey: true })
    expect(screen.getByTestId('top-bar')).toBeTruthy()
  })

  it('ignores the layout keys while typing in a field', async () => {
    localStorage.clear()
    await openScene()
    const search = screen.getByTestId('library-search')
    fireEvent.keyDown(search, { key: '[' })
    expect(screen.getByTestId('library-column')).toBeTruthy()
  })
})
