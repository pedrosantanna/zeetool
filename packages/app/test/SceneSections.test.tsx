// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { defaultSceneFile, type SceneCamera, type SceneFile } from '@zee-tool/engine'
import type { Stage } from '@zee-tool/engine/stage'
import { CameraSection } from '../src/scene/sections/CameraSection'
import { LightingSection } from '../src/scene/sections/LightingSection'
import { EnvironmentSection } from '../src/scene/sections/EnvironmentSection'
import { PostSection } from '../src/scene/sections/PostSection'
import type { SceneSectionProps } from '../src/scene/sections'

const VIEW: SceneCamera = { projection: 'orthographic', fov: 60, position: [1, 2, 3], target: [0, 1, 0] }

function setup(Section: (p: SceneSectionProps) => React.ReactNode, patch: (f: SceneFile) => SceneFile = (f) => f, extra: Partial<SceneSectionProps> = {}) {
  const file = patch(defaultSceneFile('shot', 'Shot'))
  const updateScene = vi.fn()
  const cameraFromView = vi.fn(() => VIEW)
  const stage = { updateScene, cameraFromView } as unknown as Stage
  const onChange = vi.fn()
  const onCommit = vi.fn()
  const onReload = vi.fn()
  const props: SceneSectionProps = { scenePath: 'scenes/x.scene.json', file, selected: null, report: null, stage, onChange, onCommit, onReload, externalChange: 0, ...extra }
  render(<Section {...props} />)
  return { file, updateScene, onChange, onCommit, onReload }
}

const field = (key: string) => screen.getByTestId(`param-${key}`) as HTMLInputElement
const last = <T,>(fn: { mock: { calls: T[][] } }) => fn.mock.calls[fn.mock.calls.length - 1]!

afterEach(cleanup)

describe('CameraSection', () => {
  it('typing fov is live and commits once on Enter with label Camera', async () => {
    const user = userEvent.setup()
    const { updateScene, onChange, onCommit } = setup(CameraSection)
    await user.clear(field('camera-fov'))
    await user.type(field('camera-fov'), '70')
    expect(onCommit).not.toHaveBeenCalled()
    expect((last(updateScene)[0] as SceneFile).camera.fov).toBe(70)
    expect((last(onChange)[0] as SceneFile).camera.fov).toBe(70)
    await user.keyboard('{Enter}')
    expect(onCommit).toHaveBeenCalledTimes(1)
    expect((onCommit.mock.calls[0]![0] as SceneFile).camera.fov).toBe(70)
    expect(onCommit.mock.calls[0]![1]).toBe('Camera')
  })

  it('clamps fov to 10-120', async () => {
    const user = userEvent.setup()
    const { onCommit } = setup(CameraSection)
    await user.clear(field('camera-fov'))
    await user.type(field('camera-fov'), '500{Enter}')
    expect((onCommit.mock.calls[0]![0] as SceneFile).camera.fov).toBe(120)
  })

  it('projection pick commits', async () => {
    const user = userEvent.setup()
    const { onCommit, updateScene } = setup(CameraSection)
    await user.click(screen.getByTestId('scene-camera-projection-orthographic'))
    expect(onCommit).toHaveBeenCalledTimes(1)
    expect((onCommit.mock.calls[0]![0] as SceneFile).camera.projection).toBe('orthographic')
    expect(updateScene).toHaveBeenCalled()
  })

  it('Set from view writes stage.cameraFromView() and commits', async () => {
    const user = userEvent.setup()
    const { onCommit, updateScene } = setup(CameraSection)
    await user.click(screen.getByTestId('scene-camera-from-view'))
    expect(onCommit).toHaveBeenCalledTimes(1)
    expect((onCommit.mock.calls[0]![0] as SceneFile).camera).toEqual(VIEW)
    expect(onCommit.mock.calls[0]![1]).toBe('Camera')
    expect((last(updateScene)[0] as SceneFile).camera).toEqual(VIEW)
  })

  it('Reset view writes the default camera', async () => {
    const user = userEvent.setup()
    const { onCommit } = setup(CameraSection, (f) => ({ ...f, camera: VIEW }))
    await user.click(screen.getByTestId('scene-camera-reset'))
    expect((onCommit.mock.calls[0]![0] as SceneFile).camera).toEqual(defaultSceneFile('x', 'x').camera)
  })

  it('Reset view on the default camera commits nothing', async () => {
    const user = userEvent.setup()
    const { onCommit } = setup(CameraSection)
    await user.click(screen.getByTestId('scene-camera-reset'))
    expect(onCommit).not.toHaveBeenCalled()
  })

  it('an outside change during a gesture reloads instead of committing', async () => {
    const user = userEvent.setup()
    const file = defaultSceneFile('shot', 'Shot')
    const props = { file, selected: null, report: null, stage: null, onChange: vi.fn(), onCommit: vi.fn(), onReload: vi.fn(), externalChange: 0 }
    const { rerender } = render(<CameraSection {...props} />)
    await user.clear(field('camera-fov'))
    await user.type(field('camera-fov'), '70')
    rerender(<CameraSection {...props} externalChange={1} />)
    await user.keyboard('{Enter}')
    expect(props.onReload).toHaveBeenCalledTimes(1)
    expect(props.onCommit).not.toHaveBeenCalled()
  })
})

describe('LightingSection', () => {
  it('shows presets with engine labels and commits a pick', async () => {
    const user = userEvent.setup()
    const { onCommit } = setup(LightingSection)
    const buttons = screen.getAllByTestId(/^scene-lighting-preset-/)
    expect(buttons.map((b) => b.textContent)).toEqual(['Studio', 'Softbox', 'Rim', 'Flat', 'Dramatic', 'Outdoor', 'None'].map((l) => expect.stringMatching(new RegExp(l, 'i'))))
    expect(screen.getByTestId('scene-lighting-preset-studio').getAttribute('aria-pressed')).toBe('true')
    await user.click(screen.getByTestId('scene-lighting-preset-rim'))
    expect(onCommit).toHaveBeenCalledTimes(1)
    expect((onCommit.mock.calls[0]![0] as SceneFile).lighting.preset).toBe('rim')
    expect(onCommit.mock.calls[0]![1]).toBe('Lighting')
  })

  it('intensity clamps to 0-10 and rotation to -180..180', async () => {
    const user = userEvent.setup()
    const { onCommit } = setup(LightingSection)
    await user.clear(field('lighting-intensity'))
    await user.type(field('lighting-intensity'), '99{Enter}')
    await user.clear(field('lighting-rotation'))
    await user.type(field('lighting-rotation'), '-400{Enter}')
    expect((onCommit.mock.calls[0]![0] as SceneFile).lighting.intensity).toBe(10)
    expect((onCommit.mock.calls[1]![0] as SceneFile).lighting.rotation).toBe(-180)
  })

  it('scrubbing rotation is live, 1 degree per pixel, one commit on pointer-up', () => {
    const { updateScene, onCommit } = setup(LightingSection)
    const handle = screen.getByTestId('param-lighting-rotation-scrub')
    fireEvent.pointerDown(handle, { pointerId: 1, button: 0, clientX: 100 })
    fireEvent.pointerMove(handle, { pointerId: 1, clientX: 110 })
    fireEvent.pointerMove(handle, { pointerId: 1, clientX: 115 })
    expect((last(updateScene)[0] as SceneFile).lighting.rotation).toBe(15)
    expect(onCommit).not.toHaveBeenCalled()
    fireEvent.pointerUp(handle, { pointerId: 1 })
    expect(onCommit).toHaveBeenCalledTimes(1)
    expect((onCommit.mock.calls[0]![0] as SceneFile).lighting.rotation).toBe(15)
  })
})

describe('EnvironmentSection', () => {
  it('kind pick commits; HDRI path field only for hdri', async () => {
    const user = userEvent.setup()
    const { onCommit } = setup(EnvironmentSection)
    expect(screen.queryByTestId('scene-env-hdri')).toBeNull()
    await user.click(screen.getByTestId('scene-env-kind-sky'))
    expect((onCommit.mock.calls[0]![0] as SceneFile).environment.kind).toBe('sky')
    expect(onCommit.mock.calls[0]![1]).toBe('Environment')
  })

  it('picking HDRI shows the path field and commits kind+hdri only with a path', async () => {
    const user = userEvent.setup()
    const { onCommit } = setup(EnvironmentSection)
    await user.click(screen.getByTestId('scene-env-kind-hdri'))
    expect(onCommit).not.toHaveBeenCalled()
    await user.type(screen.getByTestId('scene-env-hdri'), './sky.hdr{Enter}')
    expect(onCommit).toHaveBeenCalledTimes(1)
    const env = (onCommit.mock.calls[0]![0] as SceneFile).environment
    expect(env.kind).toBe('hdri')
    expect(env.hdri).toBe('./sky.hdr')
  })

  it('shows the hdri field for an hdri scene', () => {
    setup(EnvironmentSection, (f) => ({ ...f, environment: { ...f.environment, kind: 'hdri', hdri: 'a.hdr' } }))
    expect((screen.getByTestId('scene-env-hdri') as HTMLInputElement).value).toBe('a.hdr')
  })

  it('intensity, blur clamp; background pick commits; color hex commits', async () => {
    const user = userEvent.setup()
    const { onCommit } = setup(EnvironmentSection)
    await user.clear(field('env-intensity'))
    await user.type(field('env-intensity'), '50{Enter}')
    expect((onCommit.mock.calls[0]![0] as SceneFile).environment.intensity).toBe(10)
    await user.clear(field('env-blur'))
    await user.type(field('env-blur'), '3{Enter}')
    expect((onCommit.mock.calls[1]![0] as SceneFile).environment.blur).toBe(1)
    await user.click(screen.getByTestId('scene-env-background-transparent'))
    expect((onCommit.mock.calls[2]![0] as SceneFile).environment.background).toBe('transparent')
    await user.clear(field('env-color'))
    await user.type(field('env-color'), '#ff0000{Enter}')
    expect((onCommit.mock.calls[3]![0] as SceneFile).environment.color).toBe('#ff0000')
  })
})

describe('PostSection', () => {
  const withEffects = (f: SceneFile): SceneFile => ({
    ...f,
    post: { effects: [{ kind: 'bloom', strength: 0.6, radius: 0.4, threshold: 0.85 }, { kind: 'grain', amount: 0.15 }] },
  })

  it('adds each effect kind with its defaults', async () => {
    const user = userEvent.setup()
    const expected: Record<string, unknown> = {
      bloom: { kind: 'bloom', strength: 0.6, radius: 0.4, threshold: 0.85 },
      vignette: { kind: 'vignette', amount: 0.35, softness: 0.5 },
      colorGrade: { kind: 'colorGrade', exposure: 0, contrast: 1, saturation: 1 },
      pixelate: { kind: 'pixelate', size: 6 },
      grain: { kind: 'grain', amount: 0.15 },
    }
    const { onCommit, updateScene } = setup(PostSection)
    let n = 0
    for (const [kind, eff] of Object.entries(expected)) {
      await user.selectOptions(screen.getByTestId('scene-post-add'), kind)
      const f = onCommit.mock.calls[n]![0] as SceneFile
      expect(f.post.effects).toEqual([eff])
      expect(onCommit.mock.calls[n]![1]).toBe('Post')
      n++
    }
    expect(updateScene).toHaveBeenCalledTimes(5)
  })

  it('lists effects in order with fields; editing is live and commits once', async () => {
    const user = userEvent.setup()
    const { onCommit, updateScene } = setup(PostSection, withEffects)
    expect(screen.getByTestId('scene-post-effect-0').dataset.kind).toBe('bloom')
    expect(screen.getByTestId('scene-post-effect-1').dataset.kind).toBe('grain')
    await user.clear(field('post-0-strength'))
    await user.type(field('post-0-strength'), '2')
    expect(onCommit).not.toHaveBeenCalled()
    expect(((last(updateScene)[0] as SceneFile).post.effects[0] as { strength: number }).strength).toBe(2)
    await user.keyboard('{Enter}')
    expect(onCommit).toHaveBeenCalledTimes(1)
    expect(onCommit.mock.calls[0]![1]).toBe('Post')
  })

  it('clamps ranges and keeps pixelate size an integer', async () => {
    const user = userEvent.setup()
    const { onCommit } = setup(PostSection, (f) => ({ ...f, post: { effects: [{ kind: 'pixelate', size: 6 }, { kind: 'bloom', strength: 1, radius: 0.5, threshold: 0.5 }] } }))
    await user.clear(field('post-0-size'))
    await user.type(field('post-0-size'), '200{Enter}')
    expect(((onCommit.mock.calls[0]![0] as SceneFile).post.effects[0] as { size: number }).size).toBe(64)
    await user.clear(field('post-1-strength'))
    await user.type(field('post-1-strength'), '9{Enter}')
    expect(((onCommit.mock.calls[1]![0] as SceneFile).post.effects[1] as { strength: number }).strength).toBe(3)
  })

  it('removes and reorders', async () => {
    const user = userEvent.setup()
    const { onCommit } = setup(PostSection, withEffects)
    await user.click(screen.getByTestId('scene-post-down-0'))
    expect((onCommit.mock.calls[0]![0] as SceneFile).post.effects.map((e) => e.kind)).toEqual(['grain', 'bloom'])
    await user.click(screen.getByTestId('scene-post-up-1'))
    expect((onCommit.mock.calls[1]![0] as SceneFile).post.effects.map((e) => e.kind)).toEqual(['grain', 'bloom'])
    await user.click(screen.getByTestId('scene-post-remove-0'))
    expect((onCommit.mock.calls[2]![0] as SceneFile).post.effects.map((e) => e.kind)).toEqual(['grain'])
    expect((screen.getByTestId('scene-post-up-0') as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByTestId('scene-post-down-1') as HTMLButtonElement).disabled).toBe(true)
  })
})
