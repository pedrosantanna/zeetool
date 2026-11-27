// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Vec3Field } from '@/zee/controls'

afterEach(cleanup)
const setup = (extra: Partial<React.ComponentProps<typeof Vec3Field>> = {}) => {
  const onEdit = vi.fn()
  render(<Vec3Field label="Position" onEdit={onEdit} testId="p" value={[1, 2, 3]} {...extra} />)
  return onEdit
}

describe('Vec3Field', () => {
  it('typing then Enter emits one discrete', () => {
    const onEdit = setup()
    const x = screen.getByTestId('p-x')
    fireEvent.change(x, { target: { value: '5' } })
    fireEvent.keyDown(x, { key: 'Enter' })
    fireEvent.blur(x)
    expect(onEdit).toHaveBeenCalledTimes(1)
    expect(onEdit).toHaveBeenCalledWith([5, 2, 3], 'discrete')
  })
  it('scrub emits live then end', () => {
    const onEdit = setup()
    const s = screen.getByTestId('p-y-scrub')
    fireEvent.pointerDown(s, { clientX: 0, pointerId: 1 })
    fireEvent.pointerMove(s, { clientX: 100 })
    fireEvent.pointerMove(s, { clientX: 200 })
    fireEvent.pointerUp(s)
    expect(onEdit.mock.calls.map((c) => c[1])).toEqual(['live', 'live', 'end'])
    expect(onEdit.mock.calls[2]![0]).toEqual([1, 4, 3])
  })
  it('a click on the letter without moving emits nothing', () => {
    const onEdit = setup()
    const s = screen.getByTestId('p-x-scrub')
    fireEvent.pointerDown(s, { clientX: 0, pointerId: 1 })
    fireEvent.pointerUp(s)
    expect(onEdit).not.toHaveBeenCalled()
  })
  it('escape restores the start value', () => {
    const onEdit = setup()
    const s = screen.getByTestId('p-z-scrub')
    fireEvent.pointerDown(s, { clientX: 0, pointerId: 1 })
    fireEvent.pointerMove(s, { clientX: 50 })
    fireEvent.keyDown(s, { key: 'Escape' })
    fireEvent.pointerUp(s)
    expect(onEdit.mock.calls.map((c) => c[1])).toEqual(['live', 'cancel'])
    expect(onEdit.mock.calls[1]![0]).toEqual([1, 2, 3])
    // typed text also restores on Escape
    const x = screen.getByTestId('p-x') as HTMLInputElement
    fireEvent.change(x, { target: { value: '9' } })
    fireEvent.keyDown(x, { key: 'Escape' })
    fireEvent.blur(x)
    expect(x.value).toBe('1')
    expect(onEdit).toHaveBeenCalledTimes(2)
  })
  it('rejects a non-number and restores the text', () => {
    const onEdit = setup()
    const x = screen.getByTestId('p-x') as HTMLInputElement
    fireEvent.change(x, { target: { value: 'abc' } })
    fireEvent.blur(x)
    expect(onEdit).not.toHaveBeenCalled()
    expect(x.value).toBe('1')
  })
  it('arrow keys step, Shift steps by ten', () => {
    const onEdit = setup({ step: 0.5 })
    const x = screen.getByTestId('p-x')
    fireEvent.keyDown(x, { key: 'ArrowUp' })
    fireEvent.keyDown(x, { key: 'ArrowDown', shiftKey: true })
    expect(onEdit.mock.calls).toEqual([[[1.5, 2, 3], 'discrete'], [[-4, 2, 3], 'discrete']])
  })
  it('disabled blocks input and scrub', () => {
    const onEdit = setup({ disabled: true })
    expect((screen.getByTestId('p-x') as HTMLInputElement).disabled).toBe(true)
    const s = screen.getByTestId('p-x-scrub')
    fireEvent.pointerDown(s, { clientX: 0, pointerId: 1 })
    fireEvent.pointerMove(s, { clientX: 50 })
    fireEvent.pointerUp(s)
    expect(onEdit).not.toHaveBeenCalled()
  })
  it('focus style applies', () => {
    setup()
    const x = screen.getByTestId('p-x')
    fireEvent.focus(x)
    expect(x.parentElement!.hasAttribute('data-focus-visible')).toBe(true)
    fireEvent.blur(x)
    expect(x.parentElement!.hasAttribute('data-focus-visible')).toBe(false)
  })
})
