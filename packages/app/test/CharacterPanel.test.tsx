// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { defaultObjectFile, parseObjectFile, serializeObjectFile, type ObjectFile } from '@zee-tool/engine'
import { CharacterPanel, newCharacterFile, randomCharacterParams } from '../src/components/CharacterPanel'
import { createTrailingThrottle, type ObjectSectionProps } from '../src/components/objectSections'

type CharacterMesh = Extract<ObjectFile['mesh'], { kind: 'character' }>
const meshOf = (f: ObjectFile) => f.mesh as CharacterMesh

function setup(file: ObjectFile = newCharacterFile('hero', 'Hero')) {
  const onCommit = vi.fn<ObjectSectionProps['onCommit']>()
  const onReload = vi.fn<ObjectSectionProps['onReload']>()
  const onLive = vi.fn<ObjectSectionProps['onLive']>()
  const onGestureChange = vi.fn<(active: boolean) => void>()
  const utils = render(
    <CharacterPanel file={file} externalChange={0} onCommit={onCommit} onReload={onReload} onLive={onLive} onGestureChange={onGestureChange} />,
  )
  return { ...utils, file, onCommit, onReload, onLive, onGestureChange }
}

const input = (id: string) => screen.getByTestId(id) as HTMLInputElement

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('newCharacterFile', () => {
  it('writes the default character: procedural rig, idle loop active', () => {
    const file = newCharacterFile('hero-girl', 'Hero Girl')
    expect(file).toEqual({
      ...defaultObjectFile('hero-girl', 'Hero Girl', {
        kind: 'character',
        style: 'stylized',
        params: { height: 0.5, build: 0.5, genderPresentation: 0, headScale: 0.5, legLength: 0.5, shoulderWidth: 0.5 },
        skin: '#e8b996',
        outfit: '#3b5bdb',
      }),
      rig: { kind: 'procedural' },
      animations: [{ id: 'idle', source: { kind: 'loop', loop: 'idle' }, speed: 1, loop: true }],
      activeAnimation: 'idle',
    })
  })

  it('round-trips through the v3 schema', () => {
    const file = newCharacterFile('hero', 'Hero')
    const parsed = parseObjectFile(JSON.parse(serializeObjectFile(file)), 'objects/hero.object.json')
    expect(parsed).toEqual(file)
  })
})

describe('randomCharacterParams', () => {
  it('is deterministic per seed and in range', () => {
    expect(randomCharacterParams(3)).toEqual(randomCharacterParams(3))
    expect(randomCharacterParams(1)).not.toEqual(randomCharacterParams(2))
    for (let seed = 1; seed < 40; seed++) {
      const p = randomCharacterParams(seed)
      for (const [k, v] of Object.entries(p)) {
        if (k === 'genderPresentation') expect(v >= -1 && v <= 1).toBe(true)
        else expect(v >= 0 && v <= 1).toBe(true)
        expect(Math.round(v * 100) / 100).toBe(v)
      }
    }
  })
})

describe('createTrailingThrottle', () => {
  beforeEach(() => vi.useFakeTimers())

  it('emits the latest value once per window', () => {
    const fn = vi.fn()
    const t = createTrailingThrottle(fn, 150)
    t.push(1)
    t.push(2)
    expect(fn).not.toHaveBeenCalled()
    vi.advanceTimersByTime(150)
    expect(fn).toHaveBeenCalledTimes(1)
    expect(fn).toHaveBeenLastCalledWith(2)
    t.push(3)
    vi.advanceTimersByTime(100)
    t.push(4)
    vi.advanceTimersByTime(50)
    expect(fn).toHaveBeenCalledTimes(2)
    expect(fn).toHaveBeenLastCalledWith(4)
  })

  it('flush emits the pending value now; cancel drops it', () => {
    const fn = vi.fn()
    const t = createTrailingThrottle(fn, 150)
    t.push(1)
    t.flush()
    expect(fn).toHaveBeenLastCalledWith(1)
    t.push(2)
    t.cancel()
    vi.advanceTimersByTime(500)
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('with 0 ms emits synchronously', () => {
    const fn = vi.fn()
    createTrailingThrottle(fn, 0).push(7)
    expect(fn).toHaveBeenCalledWith(7)
  })
})

describe('CharacterPanel', () => {
  it('renders nothing for a non-character object', () => {
    const { container } = setup(defaultObjectFile('box', 'Box', { kind: 'primitive', primitive: 'box' }))
    expect(container.textContent).toBe('')
  })

  it('shows the style, a field per param, skin and outfit', () => {
    setup()
    for (const s of ['stylized', 'realistic', 'videogame']) expect(screen.getByTestId(`character-style-${s}`)).toBeTruthy()
    for (const k of ['height', 'build', 'genderPresentation', 'headScale', 'legLength', 'shoulderWidth', 'skin', 'outfit']) {
      expect(screen.getByTestId(`character-param-${k}`)).toBeTruthy()
    }
    expect(screen.getByLabelText('Masculine ↔ Feminine presentation')).toBe(input('character-param-genderPresentation'))
    expect(screen.getByText('Masculine ↔ Feminine presentation')).toBeTruthy()
    expect(input('character-param-skin').value).toBe('#e8b996')
  })

  it('style pick commits once', () => {
    const { onCommit } = setup()
    fireEvent.click(screen.getByTestId('character-style-videogame'))
    expect(onCommit).toHaveBeenCalledTimes(1)
    expect(meshOf(onCommit.mock.calls[0]![0]).style).toBe('videogame')
    expect(onCommit.mock.calls[0]![1]).toBe('Character style')
  })

  it('typing a param rebuilds live through a 150 ms trailing throttle and commits once on Enter', () => {
    vi.useFakeTimers()
    const { onLive, onCommit, onGestureChange } = setup()
    fireEvent.change(input('character-param-height'), { target: { value: '0.7' } })
    fireEvent.change(input('character-param-height'), { target: { value: '0.8' } })
    expect(onGestureChange).toHaveBeenCalledWith(true)
    expect(onLive).not.toHaveBeenCalled()
    vi.advanceTimersByTime(150)
    expect(onLive).toHaveBeenCalledTimes(1)
    expect(meshOf(onLive.mock.calls[0]![0]).params.height).toBe(0.8)
    fireEvent.keyDown(input('character-param-height'), { key: 'Enter' })
    expect(onCommit).toHaveBeenCalledTimes(1)
    expect(meshOf(onCommit.mock.calls[0]![0]).params.height).toBe(0.8)
    expect(onCommit.mock.calls[0]![1]).toBe('Character')
    vi.advanceTimersByTime(500)
    expect(onLive).toHaveBeenCalledTimes(1) // nothing pending after the commit
  })

  it('clamps genderPresentation to -1..1 and other params to 0..1', () => {
    const { onCommit } = setup()
    fireEvent.change(input('character-param-genderPresentation'), { target: { value: '-5' } })
    fireEvent.keyDown(input('character-param-genderPresentation'), { key: 'Enter' })
    fireEvent.change(input('character-param-build'), { target: { value: '3' } })
    fireEvent.keyDown(input('character-param-build'), { key: 'Enter' })
    expect(meshOf(onCommit.mock.calls[0]![0]).params.genderPresentation).toBe(-1)
    expect(meshOf(onCommit.mock.calls[1]![0]).params.build).toBe(1)
  })

  it('Escape cancels and puts the Stage back on the committed file', () => {
    vi.useFakeTimers()
    const { onLive, onCommit, file } = setup()
    fireEvent.change(input('character-param-headScale'), { target: { value: '0.9' } })
    vi.advanceTimersByTime(150)
    fireEvent.keyDown(input('character-param-headScale'), { key: 'Escape' })
    expect(onCommit).not.toHaveBeenCalled()
    expect(onLive).toHaveBeenLastCalledWith(file)
    vi.advanceTimersByTime(500)
    expect(onLive).toHaveBeenLastCalledWith(file)
  })

  it('a typed color commits skin', () => {
    const { onCommit } = setup()
    fireEvent.change(input('character-param-skin'), { target: { value: '#112233' } })
    fireEvent.keyDown(input('character-param-skin'), { key: 'Enter' })
    expect(meshOf(onCommit.mock.calls[0]![0]).skin).toBe('#112233')
  })

  it('Randomize writes seeded params in one commit per click', () => {
    const { onCommit, file } = setup()
    fireEvent.click(screen.getByTestId('character-randomize'))
    fireEvent.click(screen.getByTestId('character-randomize'))
    expect(onCommit).toHaveBeenCalledTimes(2)
    expect(onCommit.mock.calls[0]![1]).toBe('Randomize character')
    expect(meshOf(onCommit.mock.calls[0]![0]).params).toEqual(randomCharacterParams(1))
    expect(meshOf(onCommit.mock.calls[1]![0]).params).toEqual(randomCharacterParams(2))
    expect(meshOf(onCommit.mock.calls[0]![0]).style).toBe(meshOf(file).style)
  })

  it('a gesture ended after an outside change reloads instead of committing', () => {
    const file = newCharacterFile('hero', 'Hero')
    const onCommit = vi.fn()
    const onReload = vi.fn()
    const props = { file, onCommit, onReload, onLive: vi.fn() }
    const { rerender } = render(<CharacterPanel {...props} externalChange={0} />)
    fireEvent.change(input('character-param-height'), { target: { value: '0.2' } })
    rerender(<CharacterPanel {...props} externalChange={1} />)
    fireEvent.keyDown(input('character-param-height'), { key: 'Enter' })
    expect(onCommit).not.toHaveBeenCalled()
    expect(onReload).toHaveBeenCalledTimes(1)
    expect(meshOf(onReload.mock.calls[0]![0]).params.height).toBe(0.2)
  })
})
