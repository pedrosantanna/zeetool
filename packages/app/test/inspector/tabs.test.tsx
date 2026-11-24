// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { defaultObjectFile, defaultSceneFile, resolveLook, type ObjectFile, type SceneFile } from '@zee-tool/engine'
import type { Stage } from '@zee-tool/engine/stage'
import { Inspector } from '../../src/components/Inspector'
import { ObjectModelTab, ObjectVisualTab, type ObjectTabProps } from '../../src/components/inspector/ObjectTabs'
import { SceneModelTab, SceneVisualTab } from '../../src/components/inspector/SceneTabs'
import { ExportSection } from '../../src/components/inspector/ExportSection'
import type { SceneSectionProps } from '../../src/scene/sections'

const model = (patch: Partial<ObjectFile> = {}): ObjectFile => ({ ...defaultObjectFile('bench', 'Bench', { kind: 'model', module: './bench.model.js' }), ...patch })

function objectProps(file: ObjectFile) {
  const stage = { setLook: vi.fn(), replayEntry: vi.fn() } as unknown as Stage
  const props: ObjectTabProps = {
    file,
    externalChange: 0,
    stage,
    onCommit: vi.fn(),
    onReload: vi.fn(),
    onLive: vi.fn(),
    onGestureChange: vi.fn(),
    onMaterialsLive: vi.fn(),
  }
  return props
}

const committed = (fn: ObjectTabProps['onCommit']) => {
  const calls = vi.mocked(fn).mock.calls
  return calls[calls.length - 1]!
}

beforeEach(() => localStorage.clear())
afterEach(cleanup)

describe('Inspector', () => {
  it('shows Model first, switches tabs and remembers the choice', async () => {
    const user = userEvent.setup()
    const tabs = { model: <p>model body</p>, visual: <p>visual body</p>, export: <p>export body</p> }
    render(<Inspector title="Bench" tabs={tabs} />)
    expect(screen.getByText('model body')).toBeTruthy()
    await user.click(screen.getByRole('tab', { name: 'Visual' }))
    expect(screen.getByText('visual body')).toBeTruthy()
    expect(screen.queryByText('model body')).toBeNull()
    cleanup()
    render(<Inspector title="Bench" tabs={tabs} />)
    expect(screen.getByText('visual body')).toBeTruthy()
  })

  it('without tabs shows the empty message', () => {
    render(<Inspector tabs={null} emptyMessage="Loading…" />)
    expect(screen.getByText('Loading…')).toBeTruthy()
    expect(screen.queryByRole('tab')).toBeNull()
  })
})

describe('ObjectVisualTab', () => {
  const renderVisual = (file: ObjectFile) => {
    const props = objectProps(file)
    render(<ObjectVisualTab {...props} material={<div data-testid="material-preset-toon">material</div>} />)
    return props
  }

  it('a style tile writes the material preset (keeping no look)', async () => {
    const user = userEvent.setup()
    const props = renderVisual(model())
    await user.click(screen.getByTestId('style-toon'))
    const [next, label] = committed(props.onCommit)
    expect(next.materials).toEqual([{ id: 'main', preset: 'toon', params: {} }])
    expect(next.look).toBeUndefined()
    expect(label).toBe('Style')
  })

  it('Illustration keeps the model colours and writes the look', async () => {
    const user = userEvent.setup()
    const props = renderVisual(model())
    await user.click(screen.getByTestId('style-illustration'))
    const [next] = committed(props.onCommit)
    expect(next.materials).toEqual([])
    expect(next.look).toMatchObject({ style: 'illustration', outline: { enabled: true }, shadow: 'flat' })
  })

  it('a colour swatch writes the preset colour', async () => {
    const user = userEvent.setup()
    const props = renderVisual(model({ materials: [{ id: 'main', preset: 'toon', params: {} }] }))
    await user.click(screen.getByRole('radio', { name: '#ef4444' }))
    expect(committed(props.onCommit)[0].materials).toEqual([{ id: 'main', preset: 'toon', params: { color: '#ef4444' } }])
  })

  it('light preset, background swatch and shadow write the look', async () => {
    const user = userEvent.setup()
    const file = model({ look: resolveLook({ style: 'illustration' }) })
    const props = renderVisual(file)
    await user.click(screen.getByTestId('look-light-preset'))
    await user.click(await screen.findByRole('option', { name: 'Side' }))
    expect(committed(props.onCommit)[0].look?.light).toEqual({ azimuth: 90, elevation: 25, followCamera: false })
    await user.click(within(screen.getByRole('radiogroup', { name: 'Background' })).getByRole('radio', { name: '#ffffff' }))
    expect(committed(props.onCommit)[0].look?.background).toEqual({ color: '#ffffff', dark: '#1a1714' })
    await user.click(screen.getByRole('radio', { name: 'Contact' }))
    expect(committed(props.onCommit)[0].look?.shadow).toBe('contact')
    await user.click(screen.getByTestId('look-light-follow'))
    expect(committed(props.onCommit)[0].look?.light.followCamera).toBe(true)
  })

  it('a first light edit on an object without a look adds a neutral one', async () => {
    const user = userEvent.setup()
    const props = renderVisual(model())
    await user.click(screen.getByRole('radio', { name: 'Flat' }))
    expect(committed(props.onCommit)[0].look).toMatchObject({ style: 'source', shadow: 'flat', outline: { enabled: false } })
  })

  it('Advanced is collapsed by default and holds the material section', async () => {
    const user = userEvent.setup()
    renderVisual(model())
    const trigger = screen.getByTestId('visual-advanced')
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByTestId('material-preset-toon')).toBeNull()
    await user.click(trigger)
    expect(screen.getByTestId('material-preset-toon')).toBeTruthy()
  })
})

describe('ObjectModelTab', () => {
  const renderModel = (file: ObjectFile) => {
    const props = objectProps(file)
    render(
      <ObjectModelTab
        {...props}
        warnings={['No humanoid bone map']}
        transform={<div data-testid="transform-position-x" />}
        animations={<div data-testid="animation-add" />}
        deformers={<div data-testid="deformer-add" />}
      />,
    )
    return props
  }

  it('shows info, warnings and transform at the first level', () => {
    renderModel(model())
    expect(screen.getByTestId('object-warnings').textContent).toContain('No humanoid bone map')
    expect(screen.getByTestId('transform-position-x')).toBeTruthy()
  })

  it('a motion preset adds and plays it', async () => {
    const user = userEvent.setup()
    const props = renderModel(model())
    await user.click(screen.getByTestId('motion-preset-bounce'))
    const [next, label] = committed(props.onCommit)
    expect(next.animations).toEqual([{ id: 'bounce', source: { kind: 'motion', motion: 'bounce' }, speed: 1, loop: true }])
    expect(next.activeAnimation).toBe('bounce')
    expect(label).toBe('Motion: Bounce')
  })

  it('entry and idle switches write motion; Replay calls the stage', async () => {
    const user = userEvent.setup()
    const props = renderModel(model({ motion: { entry: true, idle: false } }))
    await user.click(screen.getByTestId('motion-replay'))
    expect(props.stage!.replayEntry).toHaveBeenCalled()
    await user.click(screen.getByTestId('motion-idle'))
    expect(committed(props.onCommit)[0].motion).toEqual({ entry: true, idle: true })
  })

  it('Advanced is collapsed by default and holds animations and deformers', async () => {
    const user = userEvent.setup()
    renderModel(model())
    expect(screen.queryByTestId('animation-add')).toBeNull()
    await user.click(screen.getByTestId('model-advanced'))
    expect(screen.getByTestId('animation-add')).toBeTruthy()
    expect(screen.getByTestId('deformer-add')).toBeTruthy()
  })
})

describe('scene tabs', () => {
  const scene = (): SceneFile => ({
    ...defaultSceneFile('shot', 'Shot'),
    instances: [{ id: 'ball', object: '../objects/ball.object.json', transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] }, visible: true }],
  })
  function sceneProps(selected: string | null = 'ball') {
    const props: SceneSectionProps = {
      scenePath: 'scenes/shot.scene.json',
      file: scene(),
      selected,
      report: null,
      stage: { updateScene: vi.fn() } as unknown as Stage,
      onChange: vi.fn(),
      onCommit: vi.fn(),
      onReload: vi.fn(),
      externalChange: 0,
    }
    return props
  }
  const lastScene = (p: SceneSectionProps) => vi.mocked(p.onCommit).mock.calls.at(-1)!

  it('Visual: a style for the selected instance writes its material override', async () => {
    const user = userEvent.setup()
    const props = sceneProps()
    render(<SceneVisualTab {...props} />)
    await user.click(screen.getByTestId('style-clay'))
    const [next, label] = lastScene(props)
    expect(next.instances[0]!.materials).toEqual([{ id: 'main', preset: 'clay', params: {} }])
    expect(label).toBe('Instance material')
  })

  it('Visual: scene style, transparent background and light rig write the scene', async () => {
    const user = userEvent.setup()
    const props = sceneProps(null)
    render(<SceneVisualTab {...props} />)
    expect(screen.queryByTestId('style-clay')).toBeNull()
    await user.click(screen.getByRole('radio', { name: 'Illustration' }))
    expect(lastScene(props)[0].look?.style).toBe('illustration')
    await user.click(screen.getByTestId('scene-background-transparent'))
    expect(lastScene(props)[0].environment.background).toBe('transparent')
    await user.click(screen.getByTestId('scene-light-rig'))
    await user.click(await screen.findByRole('option', { name: 'Dramatic' }))
    expect(lastScene(props)[0].lighting.preset).toBe('dramatic')
  })

  it('Model: the selected instance first; camera under a collapsed Advanced', () => {
    render(<SceneModelTab {...sceneProps()} />)
    expect(screen.getByTestId('instance-name').textContent).toBe('ball')
    expect(screen.getByTestId('scene-model-advanced').getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByTestId('scene-camera-from-view')).toBeNull()
  })
})

describe('ExportSection', () => {
  it('exports an image at the chosen quality into renders/ and a GLB into exports/', async () => {
    const user = userEvent.setup()
    URL.createObjectURL = vi.fn(() => 'blob:x')
    URL.revokeObjectURL = vi.fn()
    const blob = new Blob(['x'])
    const renderImage = vi.fn(async () => ({ blob, width: 1080, height: 1080 }))
    const saveRender = vi.fn(async (name: string) => `renders/${name}`)
    const exportModel = vi.fn(async () => ({ blob, warnings: [] }))
    const saveExport = vi.fn(async (name: string) => `exports/${name}`)
    render(
      <ExportSection
        assetId="bench"
        renderImage={renderImage as never}
        renderVideo={vi.fn() as never}
        exportModel={exportModel}
        saveRender={saveRender}
        saveExport={saveExport}
      />,
    )
    await user.click(within(screen.getByRole('radiogroup', { name: 'Quality' })).getByRole('radio', { name: 'Max' }))
    await user.click(screen.getByTestId('export-image'))
    await waitFor(() => expect(screen.getByTestId('export-image-saved').textContent).toBe('Saved to renders/bench-instagram-post.png'))
    expect(renderImage).toHaveBeenCalledWith(expect.objectContaining({ id: 'instagram-post', supersample: 4 }))
    await user.click(screen.getByTestId('export-model'))
    await waitFor(() => expect(screen.getByTestId('export-model-saved').textContent).toBe('Saved to exports/bench.glb'))
    expect(exportModel).toHaveBeenCalledWith('glb', { optimize: 'none', animations: true })
  })

  it('records a turntable video with the chosen mode', async () => {
    const user = userEvent.setup()
    URL.createObjectURL = vi.fn(() => 'blob:x')
    const renderVideo = vi.fn(async () => ({ blob: new Blob(['v']), width: 1080, height: 1080, frames: 90 }))
    render(
      <ExportSection
        assetId="bench"
        renderImage={vi.fn() as never}
        renderVideo={renderVideo as never}
        exportModel={vi.fn() as never}
        saveRender={async (n) => `renders/${n}`}
        saveExport={async (n) => `exports/${n}`}
      />,
    )
    await user.click(screen.getByRole('radio', { name: '3 s' }))
    await user.click(screen.getByRole('radio', { name: 'Turntable' }))
    await user.click(screen.getByRole('radio', { name: '1:1' }))
    await user.click(screen.getByTestId('export-video'))
    await waitFor(() => expect(renderVideo).toHaveBeenCalled())
    expect(renderVideo.mock.calls[0]![0]).toMatchObject({ container: 'mp4', duration: 3, camera: 'turntable', width: 1080, height: 1080, fps: 30, supersample: 2 })
  })
})
