// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { defaultSceneFile, type SceneFile, type SceneInstance } from '@zee-tool/engine'
import type { Stage } from '@zee-tool/engine/stage'
import { newCharacterFile } from '../src/components/CharacterPanel'
import { fetchObject } from '../src/workspace/client'
import { InstanceSection } from '../src/scene/sections/InstanceSection'
import type { SceneSectionProps } from '../src/scene/sections'

const hero = {
  ...newCharacterFile('hero', 'Hero'),
  animations: [
    { id: 'idle', source: { kind: 'loop' as const, loop: 'idle' as const }, speed: 1, loop: true },
    { id: 'walk', source: { kind: 'loop' as const, loop: 'walk' as const }, speed: 1, loop: true },
  ],
}

vi.mock('../src/workspace/client', () => ({
  fetchObject: vi.fn(async () => hero),
}))

function setup(animation?: SceneInstance['animation']) {
  const instance: SceneInstance = {
    id: 'hero-1',
    object: '../objects/hero.object.json',
    transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    visible: true,
    ...(animation !== undefined ? { animation } : {}),
  } as SceneInstance
  const file: SceneFile = { ...defaultSceneFile('shot', 'Shot'), instances: [instance] }
  const onCommit = vi.fn<SceneSectionProps['onCommit']>()
  const onChange = vi.fn<SceneSectionProps['onChange']>()
  const stage = { updateScene: vi.fn() } as unknown as Stage
  render(
    <InstanceSection scenePath="scenes/x.scene.json" file={file} selected="hero-1" report={null} stage={stage} onChange={onChange} onCommit={onCommit} onReload={vi.fn()} externalChange={0} />,
  )
  return { file, onCommit, onChange }
}

const anim = (f: SceneFile) => f.instances[0]!.animation

afterEach(cleanup)

describe('InstanceSection animation', () => {
  it('resolves the instance object against the scene file before fetching', async () => {
    setup()
    const picker = screen.getByTestId('instance-animation') as HTMLSelectElement
    await waitFor(() => expect(Array.from(picker.options).map((o) => o.value)).toEqual(['__default', '__none', 'idle', 'walk']))
    expect(vi.mocked(fetchObject)).toHaveBeenCalledWith('objects/hero.object.json')
  })

  it("offers the object's animations and commits the pick", async () => {
    const { onCommit } = setup()
    const picker = screen.getByTestId('instance-animation') as HTMLSelectElement
    await waitFor(() => expect(Array.from(picker.options).map((o) => o.value)).toContain('walk'))
    fireEvent.change(picker, { target: { value: 'walk' } })
    expect(anim(onCommit.mock.calls[0]![0])).toEqual({ id: 'walk', offset: 0, speed: 1 })
    expect(onCommit.mock.calls[0]![1]).toBe('Animation hero-1')
  })

  it('none stores null; the object default removes the field', async () => {
    const { onCommit } = setup({ id: 'walk', offset: 0.5, speed: 2 })
    const picker = screen.getByTestId('instance-animation') as HTMLSelectElement
    await waitFor(() => expect(picker.value).toBe('walk'))
    fireEvent.change(picker, { target: { value: '__none' } })
    expect(anim(onCommit.mock.calls[0]![0])).toBe(null)
    fireEvent.change(picker, { target: { value: '__default' } })
    expect(anim(onCommit.mock.calls[1]![0])).toBeUndefined()
  })

  it('edits offset and speed, one commit each', async () => {
    const { onCommit } = setup({ id: 'walk', offset: 0, speed: 1 })
    const offset = screen.getByTestId('instance-animation-offset') as HTMLInputElement
    fireEvent.change(offset, { target: { value: '1.25' } })
    fireEvent.keyDown(offset, { key: 'Enter' })
    expect(anim(onCommit.mock.calls[0]![0])).toEqual({ id: 'walk', offset: 1.25, speed: 1 })
    const speed = screen.getByTestId('instance-animation-speed') as HTMLInputElement
    fireEvent.change(speed, { target: { value: '0.5' } })
    fireEvent.keyDown(speed, { key: 'Enter' })
    expect(anim(onCommit.mock.calls[1]![0])).toEqual({ id: 'walk', offset: 0, speed: 0.5 })
    expect(onCommit.mock.calls[1]![1]).toBe('Animation hero-1')
  })

  it('hides offset and speed without an explicit animation', () => {
    setup()
    expect(screen.queryByTestId('instance-animation-offset')).toBeNull()
  })
})
