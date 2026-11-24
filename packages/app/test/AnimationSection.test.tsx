// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { AnimationSpec, ObjectFile } from '@zee-tool/engine'
import { AnimationSection, type AnimationStage } from '../src/components/AnimationSection'
import { newCharacterFile } from '../src/components/CharacterPanel'
import type { ObjectSectionProps } from '../src/components/objectSections'

const WALK: AnimationSpec = { id: 'walk', source: { kind: 'loop', loop: 'walk' }, speed: 1, loop: true }

function setup(patch: Partial<ObjectFile> = {}, glbClips: string[] = []) {
  const file: ObjectFile = { ...newCharacterFile('hero', 'Hero'), ...patch }
  const stage: AnimationStage = {
    playAnimation: vi.fn(),
    setAnimationTime: vi.fn(),
    animations: file.animations.map((a) => ({ id: a.id, duration: 2 })),
  }
  const onCommit = vi.fn<ObjectSectionProps['onCommit']>()
  const onLive = vi.fn<ObjectSectionProps['onLive']>()
  render(
    <AnimationSection file={file} externalChange={0} stage={stage} glbClips={glbClips} onCommit={onCommit} onReload={vi.fn()} onLive={onLive} />,
  )
  return { file, stage, onCommit, onLive }
}

const committed = (fn: { mock: { calls: [ObjectFile, string][] } }, i = 0) => fn.mock.calls[i]![0]
const label = (fn: { mock: { calls: [ObjectFile, string][] } }, i = 0) => fn.mock.calls[i]![1]
const rows = () => screen.getAllByTestId('animation-row')

afterEach(cleanup)

describe('AnimationSection', () => {
  it('lists the animations with id and source', () => {
    setup({ animations: [newCharacterFile('a', 'A').animations[0]!, WALK] })
    expect(rows().map((r) => r.dataset.id)).toEqual(['idle', 'walk'])
    expect(within(rows()[1]!).getByText(/walk/i, { selector: '[data-source]' })).toBeTruthy()
  })

  it('adds a loop with a unique id', () => {
    const { onCommit } = setup()
    const add = screen.getByTestId('animation-add') as HTMLSelectElement
    fireEvent.change(add, { target: { value: 'loop:walk' } })
    expect(label(onCommit)).toBe('Add animation')
    expect(committed(onCommit).animations.at(-1)).toEqual(WALK)
    fireEvent.change(add, { target: { value: 'loop:idle' } })
    expect(committed(onCommit, 1).animations.at(-1)).toEqual({ id: 'idle-2', source: { kind: 'loop', loop: 'idle' }, speed: 1, loop: true })
  })

  it('lists loops with their durations, and GLB clips when present', () => {
    setup({}, ['Run Fast'])
    const add = screen.getByTestId('animation-add') as HTMLSelectElement
    const texts = Array.from(add.options).map((o) => o.textContent)
    expect(texts.some((t) => t?.includes('walk') && t.includes('1.1'))).toBe(true)
    expect(Array.from(add.options).map((o) => o.value)).toContain('glb:Run Fast')
  })

  it('lists GLB clips under "From file"', () => {
    setup({}, ['Run Fast'])
    const group = Array.from(screen.getByTestId('animation-add').querySelectorAll('optgroup')).find((g) => g.label === 'From file')
    expect(group).toBeTruthy()
    expect(Array.from(group!.querySelectorAll('option')).map((o) => o.value)).toEqual(['glb:Run Fast'])
  })

  it('adds a GLB clip', () => {
    const { onCommit } = setup({}, ['Run Fast'])
    fireEvent.change(screen.getByTestId('animation-add'), { target: { value: 'glb:Run Fast' } })
    expect(committed(onCommit).animations.at(-1)).toEqual({ id: 'run-fast', source: { kind: 'glb', clip: 'Run Fast' }, speed: 1, loop: true })
  })

  it('makes the first added animation active when none is', () => {
    const { onCommit } = setup({ animations: [], activeAnimation: null })
    fireEvent.change(screen.getByTestId('animation-add'), { target: { value: 'loop:wave' } })
    expect(committed(onCommit).activeAnimation).toBe('wave')
  })

  it('play/stop toggles activeAnimation', () => {
    const { onCommit, stage } = setup({ animations: [newCharacterFile('a', 'A').animations[0]!, WALK] })
    expect(screen.getByTestId('animation-play-idle').getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByTestId('animation-play-walk'))
    expect(committed(onCommit).activeAnimation).toBe('walk')
    expect(label(onCommit)).toBe('Play walk')
    expect(stage.playAnimation).toHaveBeenCalledWith('walk')
    fireEvent.click(screen.getByTestId('animation-play-idle'))
    expect(committed(onCommit, 1).activeAnimation).toBe(null)
    expect(label(onCommit, 1)).toBe('Stop idle')
    expect(stage.playAnimation).toHaveBeenLastCalledWith(null)
  })

  it('loop switch and remove commit', () => {
    const { onCommit } = setup({ animations: [newCharacterFile('a', 'A').animations[0]!, WALK] })
    fireEvent.click(within(rows()[1]!).getByTestId('animation-loop'))
    expect(committed(onCommit).animations[1]!.loop).toBe(false)
    fireEvent.click(within(rows()[0]!).getByTestId('animation-remove'))
    expect(committed(onCommit, 1).animations.map((a) => a.id)).toEqual(['walk'])
    expect(committed(onCommit, 1).activeAnimation).toBe(null)
    expect(label(onCommit, 1)).toBe('Remove animation idle')
  })

  it('speed is clamped to 0.1-4 and commits once', () => {
    const { onCommit } = setup()
    const speed = screen.getByTestId('animation-speed-idle') as HTMLInputElement
    fireEvent.change(speed, { target: { value: '9' } })
    fireEvent.keyDown(speed, { key: 'Enter' })
    expect(onCommit).toHaveBeenCalledTimes(1)
    expect(committed(onCommit).animations[0]!.speed).toBe(4)
    expect(label(onCommit)).toBe('Animation speed')
  })

  it('the scrub slider poses the active animation and pauses; play resumes without a commit', () => {
    const { onCommit, stage } = setup()
    const scrub = screen.getByTestId('animation-scrub') as HTMLInputElement
    expect(Number(scrub.max)).toBe(2)
    fireEvent.change(scrub, { target: { value: '1.5' } })
    expect(stage.setAnimationTime).toHaveBeenCalledWith(1.5)
    expect(screen.getByTestId('animation-play-idle').getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(screen.getByTestId('animation-play-idle'))
    expect(stage.playAnimation).toHaveBeenCalledWith('idle')
    expect(onCommit).not.toHaveBeenCalled()
    expect(screen.getByTestId('animation-play-idle').getAttribute('aria-pressed')).toBe('true')
  })

  it('shows paused after a scrub when the Stage reports it paused, and playing again after resume', () => {
    const file: ObjectFile = newCharacterFile('hero', 'Hero')
    let playing = true
    const stage: AnimationStage = {
      playAnimation: vi.fn(() => {
        playing = true
      }),
      setAnimationTime: vi.fn(() => {
        playing = false
      }),
      get animationPlaying() {
        return playing
      },
      animations: file.animations.map((a) => ({ id: a.id, duration: 2 })),
    }
    render(<AnimationSection file={file} externalChange={0} stage={stage} onCommit={vi.fn()} onReload={vi.fn()} onLive={vi.fn()} />)
    const button = () => screen.getByTestId('animation-play-idle')
    expect(button().getAttribute('aria-pressed')).toBe('true')
    fireEvent.change(screen.getByTestId('animation-scrub'), { target: { value: '1' } })
    expect(button().getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(button())
    expect(stage.playAnimation).toHaveBeenCalledWith('idle')
    expect(button().getAttribute('aria-pressed')).toBe('true')
  })

  it('disables the scrub slider without an active animation', () => {
    setup({ activeAnimation: null })
    expect((screen.getByTestId('animation-scrub') as HTMLInputElement).disabled).toBe(true)
  })
})
