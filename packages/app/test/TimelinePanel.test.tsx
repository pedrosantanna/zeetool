// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { defaultSceneFile, type SceneFile, type SceneTransform, type Track } from '@zee-tool/engine'
import type { Stage } from '@zee-tool/engine/stage'
import { TimelinePanel } from '../src/scene/TimelinePanel'
import { rulerTicks, snapToFrame, withDuration } from '../src/scene/timeline/model'

const HERO_POSE: SceneTransform = { position: [1, 2, 3], rotation: [0, 45, 0], scale: [2, 2, 2] }

function sceneFile(tracks: Track[] = [], patch: Partial<SceneFile['timeline']> = {}): SceneFile {
  const f = defaultSceneFile('shot', 'Shot')
  return {
    ...f,
    instances: [
      {
        id: 'hero',
        object: '../objects/hero.object.json',
        transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        visible: true,
      },
    ],
    timeline: { ...f.timeline, ...patch, tracks },
  }
}

interface FakeStage {
  time: number
  playing: boolean
  selected: string | null
  play: ReturnType<typeof vi.fn>
  pause: ReturnType<typeof vi.fn>
  setTime: ReturnType<typeof vi.fn>
  onTime(cb: (t: number, playing: boolean) => void): () => void
  instanceTransform: ReturnType<typeof vi.fn>
  cameraFromView: ReturnType<typeof vi.fn>
  emit(t: number, playing?: boolean): void
}

function fakeStage(): FakeStage {
  const listeners = new Set<(t: number, playing: boolean) => void>()
  const s: FakeStage = {
    time: 0,
    playing: false,
    selected: null,
    play: vi.fn(() => {
      s.playing = true
      listeners.forEach((cb) => cb(s.time, true))
    }),
    pause: vi.fn(() => {
      s.playing = false
      listeners.forEach((cb) => cb(s.time, false))
    }),
    setTime: vi.fn((t: number) => {
      s.time = t
      listeners.forEach((cb) => cb(s.time, s.playing))
    }),
    onTime(cb) {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    instanceTransform: vi.fn(() => structuredClone(HERO_POSE)),
    cameraFromView: vi.fn(() => ({ projection: 'perspective', fov: 45, position: [4, 3, 2], target: [0, 1, 0] })),
    emit(t, playing = s.playing) {
      s.time = t
      s.playing = playing
      listeners.forEach((cb) => cb(t, playing))
    },
  }
  return s
}

function setup(opts: { file?: SceneFile; selected?: string | null; stage?: FakeStage | null; expanded?: boolean } = {}) {
  localStorage.setItem('zee.timeline.expanded', opts.expanded === false ? '0' : '1')
  const stage = opts.stage === undefined ? fakeStage() : opts.stage
  const onCommit = vi.fn<(next: SceneFile, label: string) => void>()
  const file = opts.file ?? sceneFile()
  const utils = render(
    <TimelinePanel
      file={file}
      stage={stage as unknown as Stage | null}
      selected={opts.selected === undefined ? 'hero' : opts.selected}
      onCommit={onCommit}
    />,
  )
  return { stage: stage!, onCommit, file, ...utils }
}

/** The scrubber's lane box: 0 px = 0 s, 400 px = duration. */
function mockLane(el: HTMLElement, width = 400) {
  el.getBoundingClientRect = () =>
    ({ left: 0, top: 0, right: width, bottom: 20, width, height: 20, x: 0, y: 0, toJSON() {} }) as DOMRect
}

/** Opens the Key menu and picks an entry. */
async function pickKey(user: ReturnType<typeof userEvent.setup>, id: string) {
  await user.click(screen.getByTestId('timeline-key'))
  await user.click(await screen.findByTestId(id))
}

const lastCommit = (fn: ReturnType<typeof vi.fn>) => fn.mock.lastCall as [SceneFile, string]

afterEach(() => {
  cleanup()
  try {
    localStorage.clear()
  } catch {
    /* ignore */
  }
})

describe('TimelinePanel', () => {
  it('shows the time and frame readouts at the scene fps', () => {
    const { stage } = setup({ file: sceneFile([], { duration: 4, fps: 24 }) })
    expect(screen.getByTestId('timeline-time').textContent).toBe('00:00.00 / 00:04.00')
    expect(screen.getByTestId('timeline-frame').textContent).toContain('0 / 96')
    act(() => stage.emit(1.5))
    expect(screen.getByTestId('timeline-time').textContent).toBe('00:01.12 / 00:04.00')
    expect(screen.getByTestId('timeline-frame').textContent).toContain('36 / 96')
  })

  it('play toggles playback and follows the stage', async () => {
    const user = userEvent.setup()
    const { stage } = setup()
    const play = screen.getByTestId('timeline-play')
    expect(play.getAttribute('aria-label')).toBe('Play')
    await user.click(play)
    expect(stage.play).toHaveBeenCalledTimes(1)
    expect(play.getAttribute('aria-label')).toBe('Pause')
    await user.click(play)
    expect(stage.pause).toHaveBeenCalledTimes(1)
    expect(play.getAttribute('aria-label')).toBe('Play')
  })

  it('Space toggles play unless focus is in a text input', async () => {
    const user = userEvent.setup()
    const { stage } = setup()
    ;(document.activeElement as HTMLElement | null)?.blur()
    await user.keyboard(' ')
    expect(stage.play).toHaveBeenCalledTimes(1)
    await user.keyboard(' ')
    expect(stage.pause).toHaveBeenCalledTimes(1)
    const duration = screen.getByTestId('timeline-duration')
    await user.click(duration)
    await user.keyboard(' ')
    expect(stage.play).toHaveBeenCalledTimes(1)
  })

  it('go to start seeks to 0', async () => {
    const user = userEvent.setup()
    const { stage } = setup()
    act(() => stage.emit(2))
    await user.click(screen.getByTestId('timeline-start'))
    expect(stage.setTime).toHaveBeenLastCalledWith(0)
  })

  it('scrubbing pauses playback and seeks live, snapped to frames', () => {
    const { stage } = setup()
    act(() => stage.emit(0.5, true))
    const scrubber = screen.getByTestId('timeline-scrubber')
    mockLane(scrubber.querySelector<HTMLElement>('[data-lane]')!)
    fireEvent.pointerDown(scrubber, { clientX: 100, button: 0, pointerId: 1 })
    expect(stage.pause).toHaveBeenCalled()
    expect(stage.setTime).toHaveBeenLastCalledWith(1) // 100/400 × 4 s
    fireEvent.pointerMove(scrubber, { clientX: 201, pointerId: 1 })
    expect(stage.setTime).toHaveBeenLastCalledWith(2) // 2.01 s snapped to 30 fps
    fireEvent.pointerUp(scrubber, { clientX: 201, pointerId: 1 })
    fireEvent.pointerMove(scrubber, { clientX: 300, pointerId: 1 })
    expect(stage.setTime).toHaveBeenCalledTimes(2)
    expect(screen.getByTestId('timeline-time').textContent).toBe('00:02.00 / 00:04.00')
  })

  it('arrow keys on the scrubber step one frame', async () => {
    const user = userEvent.setup()
    const { stage } = setup({ file: sceneFile([], { fps: 24 }) })
    act(() => stage.emit(1))
    screen.getByTestId('timeline-scrubber').focus()
    await user.keyboard('{ArrowRight}')
    expect(stage.setTime).toHaveBeenLastCalledWith(snapToFrame(1 + 1 / 24, 24, 4))
    await user.keyboard('{End}')
    expect(stage.setTime).toHaveBeenLastCalledWith(4)
  })

  it('renders a ruler with second labels', () => {
    setup()
    const labels = screen.getAllByTestId('timeline-ruler-label').map((e) => e.textContent)
    expect(labels).toEqual(['0s', '1s', '2s', '3s', '4s'])
  })

  it('Key position commits a track with one key at the playhead', async () => {
    const user = userEvent.setup()
    const { stage, onCommit } = setup()
    act(() => stage.emit(1.5))
    await pickKey(user, 'timeline-key-position')
    expect(stage.instanceTransform).toHaveBeenCalledWith('hero')
    const [next, label] = lastCommit(onCommit)
    expect(label).toBe('Keyframe')
    expect(next.timeline.tracks).toEqual([
      { target: 'instance:hero.position', keys: [{ t: 1.5, value: [1, 2, 3], ease: 'ease-in-out' }] },
    ])
  })

  it('Key rotation and Key scale record their own values', async () => {
    const user = userEvent.setup()
    const { stage, onCommit } = setup()
    act(() => stage.emit(1))
    await pickKey(user, 'timeline-key-rotation')
    expect(lastCommit(onCommit)[0].timeline.tracks).toEqual([
      { target: 'instance:hero.rotation', keys: [{ t: 1, value: [0, 45, 0], ease: 'ease-in-out' }] },
    ])
    await pickKey(user, 'timeline-key-scale')
    expect(lastCommit(onCommit)[0].timeline.tracks).toEqual([
      { target: 'instance:hero.scale', keys: [{ t: 1, value: [2, 2, 2], ease: 'ease-in-out' }] },
    ])
  })

  it('keying an existing track adds to it and replaces a key at the same time', async () => {
    const user = userEvent.setup()
    const file = sceneFile([
      { target: 'instance:hero.position', keys: [{ t: 0, value: [0, 0, 0], ease: 'linear' }, { t: 2, value: [5, 5, 5], ease: 'step' }] },
    ])
    const { stage, onCommit } = setup({ file })
    act(() => stage.emit(2))
    await pickKey(user, 'timeline-key-position')
    expect(lastCommit(onCommit)[0].timeline.tracks[0].keys).toEqual([
      { t: 0, value: [0, 0, 0], ease: 'linear' },
      { t: 2, value: [1, 2, 3], ease: 'step' },
    ])
  })

  it('instance key entries are disabled without a selection; camera is not', async () => {
    const user = userEvent.setup()
    setup({ selected: null })
    await user.click(screen.getByTestId('timeline-key'))
    for (const id of ['timeline-key-position', 'timeline-key-rotation', 'timeline-key-scale']) {
      expect((await screen.findByTestId(id)).getAttribute('aria-disabled')).toBe('true')
    }
    expect((await screen.findByTestId('timeline-key-camera')).getAttribute('aria-disabled')).toBeNull()
  })

  it('everything that needs the stage is disabled without one', () => {
    setup({ stage: null })
    for (const id of ['timeline-play', 'timeline-start', 'timeline-key']) {
      expect((screen.getByTestId(id) as HTMLButtonElement).disabled).toBe(true)
    }
  })

  it('Key camera records the view position and target as two tracks', async () => {
    const user = userEvent.setup()
    const { stage, onCommit } = setup({ selected: null })
    act(() => stage.emit(0.5))
    await pickKey(user, 'timeline-key-camera')
    const [next, label] = lastCommit(onCommit)
    expect(label).toBe('Keyframe')
    expect(next.timeline.tracks).toEqual([
      { target: 'camera.position', keys: [{ t: 0.5, value: [4, 3, 2], ease: 'ease-in-out' }] },
      { target: 'camera.target', keys: [{ t: 0.5, value: [0, 1, 0], ease: 'ease-in-out' }] },
    ])
  })

  it('renders one marker per key with its target and time', () => {
    setup({
      file: sceneFile([
        { target: 'instance:hero.position', keys: [{ t: 0, value: [0, 0, 0], ease: 'linear' }, { t: 2, value: [1, 0, 0], ease: 'linear' }] },
        { target: 'camera.fov', keys: [{ t: 1, value: 50, ease: 'linear' }] },
      ]),
    })
    const markers = screen.getAllByTestId('timeline-marker')
    expect(markers.map((m) => [m.dataset.target, m.dataset.t])).toEqual([
      ['instance:hero.position', '0'],
      ['instance:hero.position', '2'],
      ['camera.fov', '1'],
    ])
    expect(markers[1].style.left).toBe('50%')
  })

  it('selecting a marker and pressing Delete removes that key (and not the instance)', async () => {
    const user = userEvent.setup()
    const file = sceneFile([
      { target: 'instance:hero.position', keys: [{ t: 0, value: [0, 0, 0], ease: 'linear' }, { t: 2, value: [1, 0, 0], ease: 'linear' }] },
    ])
    const { onCommit } = setup({ file })
    const docListener = vi.fn((e: KeyboardEvent) => e.defaultPrevented)
    document.addEventListener('keydown', docListener)
    await user.click(screen.getAllByTestId('timeline-marker')[1])
    await user.keyboard('{Delete}')
    document.removeEventListener('keydown', docListener)
    const [next, label] = lastCommit(onCommit)
    expect(label).toBe('Keyframe')
    expect(next.timeline.tracks).toEqual([{ target: 'instance:hero.position', keys: [{ t: 0, value: [0, 0, 0], ease: 'linear' }] }])
    expect(docListener.mock.results.at(-1)?.value).toBe(true) // useSceneTab's Delete handler skips prevented events
  })

  it('removing the last key of a track removes the track', async () => {
    const user = userEvent.setup()
    const { onCommit } = setup({ file: sceneFile([{ target: 'camera.fov', keys: [{ t: 1, value: 50, ease: 'linear' }] }]) })
    await user.click(screen.getByTestId('timeline-marker'))
    await user.keyboard('{Backspace}')
    expect(lastCommit(onCommit)[0].timeline.tracks).toEqual([])
  })

  it("a marker's ease is editable from its popover", async () => {
    const user = userEvent.setup()
    const file = sceneFile([
      { target: 'instance:hero.position', keys: [{ t: 0, value: [0, 0, 0], ease: 'linear' }, { t: 2, value: [1, 0, 0], ease: 'linear' }] },
    ])
    const { onCommit } = setup({ file })
    await user.click(screen.getAllByTestId('timeline-marker')[0])
    const popover = await screen.findByTestId('timeline-key-popover')
    expect(within(popover).getByTestId('timeline-ease-linear').getAttribute('aria-pressed')).toBe('true')
    await user.click(within(popover).getByTestId('timeline-ease-step'))
    const [next, label] = lastCommit(onCommit)
    expect(label).toBe('Keyframe')
    expect(next.timeline.tracks[0].keys[0]).toEqual({ t: 0, value: [0, 0, 0], ease: 'step' })
    expect(next.timeline.tracks[0].keys[1].ease).toBe('linear')
  })

  it('the popover can delete the key', async () => {
    const user = userEvent.setup()
    const { onCommit } = setup({ file: sceneFile([{ target: 'camera.fov', keys: [{ t: 1, value: 50, ease: 'linear' }] }]) })
    await user.click(screen.getByTestId('timeline-marker'))
    await user.click(await screen.findByTestId('timeline-key-delete'))
    expect(lastCommit(onCommit)).toEqual([expect.objectContaining({ timeline: expect.objectContaining({ tracks: [] }) }), 'Keyframe'])
  })

  it('a shorter duration clamps keys past the end and warns', async () => {
    const user = userEvent.setup()
    const file = sceneFile([
      {
        target: 'instance:hero.position',
        keys: [
          { t: 1, value: [1, 0, 0], ease: 'linear' },
          { t: 3, value: [3, 0, 0], ease: 'linear' },
          { t: 3.5, value: [4, 0, 0], ease: 'ease-out' },
        ],
      },
      { target: 'camera.fov', keys: [{ t: 2.5, value: 50, ease: 'linear' }] },
    ])
    const { onCommit } = setup({ file })
    const input = screen.getByTestId('timeline-duration') as HTMLInputElement
    await user.clear(input)
    await user.type(input, '2{Enter}')
    const [next, label] = lastCommit(onCommit)
    expect(label).toBe('Timeline')
    expect(next.timeline.duration).toBe(2)
    expect(next.timeline.tracks[0].keys).toEqual([
      { t: 1, value: [1, 0, 0], ease: 'linear' },
      { t: 2, value: [4, 0, 0], ease: 'ease-out' },
    ])
    expect(next.timeline.tracks[1].keys).toEqual([{ t: 2, value: 50, ease: 'linear' }])
    expect(screen.getByTestId('timeline-warning').textContent).toContain('Moved 3 keys to the new end')
  })

  it('the clamp warning is singular for one key', async () => {
    const user = userEvent.setup()
    const file = sceneFile([{ target: 'camera.fov', keys: [{ t: 3, value: 50, ease: 'linear' }] }])
    setup({ file })
    const input = screen.getByTestId('timeline-duration') as HTMLInputElement
    await user.clear(input)
    await user.type(input, '2{Enter}')
    expect(screen.getByTestId('timeline-warning').textContent).toContain('Moved 1 key to the new end')
    expect(screen.getByTestId('timeline-warning').textContent).not.toContain('keys')
  })

  it('a longer duration commits without a warning; an invalid one does not commit', async () => {
    const user = userEvent.setup()
    const { onCommit } = setup()
    const input = screen.getByTestId('timeline-duration') as HTMLInputElement
    await user.clear(input)
    await user.type(input, 'abc{Enter}')
    expect(onCommit).not.toHaveBeenCalled()
    await user.clear(input)
    await user.type(input, '6{Enter}')
    expect(lastCommit(onCommit)[0].timeline.duration).toBe(6)
    expect(lastCommit(onCommit)[1]).toBe('Timeline')
    expect(screen.queryByTestId('timeline-warning')).toBeNull()
  })

  it('Escape in the duration field restores it without committing', async () => {
    const user = userEvent.setup()
    const { onCommit } = setup()
    const input = screen.getByTestId('timeline-duration') as HTMLInputElement
    await user.clear(input)
    await user.type(input, '9{Escape}')
    expect(onCommit).not.toHaveBeenCalled()
    expect(input.value).toBe('4')
    expect(document.activeElement).not.toBe(input)
  })

  it('fps and loop commit as Timeline', async () => {
    const user = userEvent.setup()
    const { onCommit } = setup()
    await user.click(screen.getByRole('radio', { name: '60' }))
    expect(lastCommit(onCommit)[0].timeline.fps).toBe(60)
    expect(lastCommit(onCommit)[1]).toBe('Timeline')
    const loop = screen.getByTestId('timeline-loop')
    expect(loop.getAttribute('aria-pressed')).toBe('true')
    await user.click(loop)
    expect(lastCommit(onCommit)[0].timeline.loop).toBe(false)
    expect(lastCommit(onCommit)[1]).toBe('Timeline')
  })

  it('is compact by default and expands to the track view', async () => {
    const user = userEvent.setup()
    setup({ expanded: false, file: sceneFile([{ target: 'camera.fov', keys: [{ t: 1, value: 50, ease: 'linear' }] }]) })
    const toggle = screen.getByTestId('timeline-collapse')
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByTestId('timeline-marker')).toBeNull()
    expect(screen.queryByTestId('timeline-duration')).toBeNull()
    expect(screen.getByTestId('timeline-play')).toBeTruthy()
    expect(screen.getByTestId('timeline-time').textContent).toBe('00:00.00 / 00:04.00')
    expect(screen.getAllByTestId('timeline-key-tick')).toHaveLength(1)
    await user.click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getAllByTestId('timeline-marker')).toHaveLength(1)
    expect(screen.getByTestId('timeline-duration')).toBeTruthy()
    expect(screen.getAllByTestId('timeline-scrubber')).toHaveLength(1)
  })

  it('the compact scrubber seeks the stage', () => {
    const { stage } = setup({ expanded: false })
    const scrubber = screen.getByTestId('timeline-scrubber')
    mockLane(scrubber.querySelector<HTMLElement>('[data-lane]')!)
    fireEvent.pointerDown(scrubber, { clientX: 200, button: 0, pointerId: 1 })
    expect(stage.setTime).toHaveBeenLastCalledWith(2)
  })
})

describe('timeline model', () => {
  it('snapToFrame rounds to the frame grid and clamps to the duration', () => {
    expect(snapToFrame(2.01, 30, 4)).toBe(2)
    expect(snapToFrame(0.04, 24, 4)).toBe(0.0417)
    expect(snapToFrame(9, 30, 4)).toBe(4)
    expect(snapToFrame(-1, 30, 4)).toBe(0)
  })

  it('rulerTicks: one label per second and a tick per frame when there is room', () => {
    const r = rulerTicks(4, 30, 1200)
    expect(r.labels.map((l) => l.label)).toEqual(['0s', '1s', '2s', '3s', '4s'])
    expect(r.ticks.length).toBe(121)
    expect(r.ticks[1]).toBeCloseTo(1 / 30)
  })

  it('rulerTicks thins frames and labels on narrow or long timelines', () => {
    const narrow = rulerTicks(4, 60, 200)
    expect(narrow.ticks.length).toBeLessThanOrEqual(200 / 4 + 1)
    const long = rulerTicks(600, 30, 800)
    expect(long.labels.length).toBeLessThanOrEqual(800 / 40 + 1)
    expect(long.labels[1].t).toBeGreaterThan(1)
  })

  it('withDuration reports how many keys moved', () => {
    const file = sceneFile([{ target: 'camera.fov', keys: [{ t: 1, value: 40, ease: 'linear' }, { t: 3, value: 50, ease: 'linear' }] }])
    const { file: next, moved } = withDuration(file, 2)
    expect(moved).toBe(1)
    expect(next.timeline.tracks[0].keys.map((k) => k.t)).toEqual([1, 2])
    expect(withDuration(file, 5).moved).toBe(0)
  })
})

describe('focus request', () => {
  it('expands a compact timeline and focuses the play button', async () => {
    setup({ expanded: false })
    expect(screen.getByTestId('timeline-collapse').getAttribute('aria-expanded')).toBe('false')
    act(() => {
      window.dispatchEvent(new Event('zee:focus-timeline'))
    })
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('timeline-play')))
    expect(screen.getByTestId('timeline-collapse').getAttribute('aria-expanded')).toBe('true')
  })
})
