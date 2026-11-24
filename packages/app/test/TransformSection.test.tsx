// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TransformSection, type Transform } from '../src/components/TransformSection'

const ZERO: Transform = { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] }

function setup(externalChange = 0) {
  const onChange = vi.fn<(t: Transform) => void>()
  const onCommit = vi.fn<(t: Transform) => void>()
  const onReload = vi.fn<(t: Transform) => void>()
  const props = { value: ZERO, onChange, onCommit, onReload }
  const utils = render(<TransformSection {...props} externalChange={externalChange} />)
  return { ...props, ...utils, props }
}

const input = (group: string, axis: string) => screen.getByTestId(`transform-${group}-${axis}`) as HTMLInputElement
const scrub = (group: string, axis: string) => screen.getByTestId(`transform-${group}-${axis}-scrub`)
const last = (fn: ReturnType<typeof vi.fn>) => fn.mock.lastCall![0] as Transform

afterEach(cleanup)

describe('TransformSection', () => {
  it('renders every axis input with its current value', () => {
    setup()
    expect(input('position', 'x').value).toBe('0')
    expect(input('scale', 'z').value).toBe('1')
    expect(input('rotation', 'y').value).toBe('0')
  })

  it('typing 2 + Enter changes position x and commits once', async () => {
    const user = userEvent.setup()
    const { onChange, onCommit, onReload } = setup()
    await user.clear(input('position', 'x'))
    await user.type(input('position', 'x'), '2{Enter}')
    expect(last(onChange).position).toEqual([2, 0, 0])
    expect(onCommit).toHaveBeenCalledTimes(1)
    expect(onCommit.mock.lastCall![0].position).toEqual([2, 0, 0])
    expect(onReload).not.toHaveBeenCalled()
  })

  it('blur commits a typed edit', async () => {
    const user = userEvent.setup()
    const { onCommit } = setup()
    await user.clear(input('scale', 'y'))
    await user.type(input('scale', 'y'), '3')
    expect(onCommit).not.toHaveBeenCalled()
    await user.tab()
    expect(onCommit).toHaveBeenCalledTimes(1)
    expect(onCommit.mock.lastCall![0].scale).toEqual([1, 3, 1])
  })

  it('Escape reverts a typed edit without committing', async () => {
    const user = userEvent.setup()
    const { onChange, onCommit } = setup()
    await user.clear(input('position', 'y'))
    await user.type(input('position', 'y'), '5{Escape}')
    expect(last(onChange).position).toEqual([0, 0, 0])
    expect(input('position', 'y').value).toBe('0')
    await user.tab()
    expect(onCommit).not.toHaveBeenCalled()
  })

  it('a 100 px drag with Shift scrubs 10x the base step and commits once at pointer-up', () => {
    const { onChange, onCommit } = setup()
    const label = scrub('position', 'x')
    fireEvent.pointerDown(label, { clientX: 0, button: 0, pointerId: 1, shiftKey: true })
    fireEvent.pointerMove(label, { clientX: 40, pointerId: 1, shiftKey: true })
    fireEvent.pointerMove(label, { clientX: 100, pointerId: 1, shiftKey: true })
    expect(onChange).toHaveBeenCalledTimes(2)
    expect(onCommit).not.toHaveBeenCalled()
    fireEvent.pointerUp(label, { clientX: 100, pointerId: 1, shiftKey: true })
    expect(last(onChange).position[0]).toBeCloseTo(10) // 100 px * 0.01 * 10
    expect(onCommit).toHaveBeenCalledTimes(1)
    expect(onCommit.mock.lastCall![0].position[0]).toBeCloseTo(10)
  })

  it('scrubs rotation at 0.5 deg/px, x0.1 with Alt', () => {
    const { onChange, onCommit } = setup()
    const label = scrub('rotation', 'z')
    fireEvent.pointerDown(label, { clientX: 0, button: 0, pointerId: 1 })
    fireEvent.pointerMove(label, { clientX: 10, pointerId: 1 })
    expect(last(onChange).rotation[2]).toBeCloseTo(5) // 10 px * 0.5
    fireEvent.pointerMove(label, { clientX: 110, pointerId: 1, altKey: true })
    expect(last(onChange).rotation[2]).toBeCloseTo(10) // + 100 px * 0.5 * 0.1
    fireEvent.pointerUp(label, { clientX: 110, pointerId: 1 })
    expect(onCommit).toHaveBeenCalledTimes(1)
  })

  it('an external change during a drag reloads from disk instead of committing', () => {
    const { onCommit, onReload, rerender, props } = setup(0)
    const label = scrub('position', 'z')
    fireEvent.pointerDown(label, { clientX: 0, button: 0, pointerId: 1 })
    fireEvent.pointerMove(label, { clientX: 50, pointerId: 1 })
    rerender(<TransformSection {...props} externalChange={1} />)
    fireEvent.pointerMove(label, { clientX: 60, pointerId: 1 })
    fireEvent.pointerUp(label, { clientX: 60, pointerId: 1 })
    expect(onCommit).not.toHaveBeenCalled()
    expect(onReload).toHaveBeenCalledTimes(1)
  })

  it('an external change outside a gesture does not trigger a reload', () => {
    const { onReload, rerender, props } = setup(0)
    rerender(<TransformSection {...props} externalChange={1} />)
    const label = scrub('position', 'x')
    fireEvent.pointerDown(label, { clientX: 0, button: 0, pointerId: 1 })
    fireEvent.pointerMove(label, { clientX: 5, pointerId: 1 })
    fireEvent.pointerUp(label, { clientX: 5, pointerId: 1 })
    expect(onReload).not.toHaveBeenCalled()
    expect(props.onCommit).toHaveBeenCalledTimes(1)
  })

  it('disables every input when disabled', () => {
    render(<TransformSection value={ZERO} onChange={() => {}} onCommit={() => {}} onReload={() => {}} externalChange={0} disabled />)
    expect(input('position', 'x').disabled).toBe(true)
  })
})
