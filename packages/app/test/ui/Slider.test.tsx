// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { Slider, type SliderProps } from '../../src/ui/Slider'

afterEach(cleanup)

function Controlled(props: Partial<SliderProps> & { initial: number }) {
  const { initial, onChange, ...rest } = props
  const [v, setV] = useState(initial)
  return (
    <Slider
      label="Roughness"
      min={0}
      max={1}
      step={0.1}
      {...rest}
      value={v}
      onChange={(n) => {
        setV(n)
        onChange?.(n)
      }}
    />
  )
}

describe('Slider', () => {
  it('exposes slider semantics', () => {
    render(<Controlled initial={0.5} />)
    const s = screen.getByRole('slider', { name: 'Roughness' })
    expect(s.getAttribute('aria-valuenow')).toBe('0.5')
    expect(s.getAttribute('aria-valuemin')).toBe('0')
    expect(s.getAttribute('aria-valuemax')).toBe('1')
  })

  it('arrow keys step, and a held key commits once on key-up', () => {
    const onChange = vi.fn()
    const onCommit = vi.fn()
    render(<Controlled initial={0.5} onChange={onChange} onCommit={onCommit} />)
    const s = screen.getByRole('slider')
    fireEvent.keyDown(s, { key: 'ArrowRight' })
    fireEvent.keyDown(s, { key: 'ArrowRight' })
    fireEvent.keyDown(s, { key: 'ArrowLeft' })
    fireEvent.keyDown(s, { key: 'ArrowUp' })
    expect(onChange.mock.calls.map((c) => c[0])).toEqual([0.6, 0.7, 0.6, 0.7])
    expect(onCommit).not.toHaveBeenCalled()
    fireEvent.keyUp(s, { key: 'ArrowUp' })
    expect(onCommit).toHaveBeenCalledTimes(1)
    expect(onCommit).toHaveBeenCalledWith(0.7)
  })

  it('Shift steps ×10 and Alt ×0.1, clamped to the range', () => {
    const onChange = vi.fn()
    render(<Controlled initial={0} min={0} max={100} step={1} onChange={onChange} />)
    const s = screen.getByRole('slider')
    fireEvent.keyDown(s, { key: 'ArrowRight', shiftKey: true })
    fireEvent.keyDown(s, { key: 'ArrowRight', altKey: true })
    fireEvent.keyDown(s, { key: 'End' })
    fireEvent.keyDown(s, { key: 'ArrowRight', shiftKey: true })
    expect(onChange.mock.calls.map((c) => c[0])).toEqual([10, 10.1, 100])
  })

  it('Enter opens the value for typing; Enter commits the typed value once', () => {
    const onCommit = vi.fn()
    render(<Controlled initial={0.5} onCommit={onCommit} />)
    fireEvent.keyDown(screen.getByRole('slider'), { key: 'Enter' })
    const input = screen.getByRole('textbox', { name: 'Roughness value' })
    fireEvent.change(input, { target: { value: '0.25' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onCommit).toHaveBeenCalledTimes(1)
    expect(onCommit).toHaveBeenCalledWith(0.25)
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.getByRole('slider').getAttribute('aria-valuenow')).toBe('0.25')
  })

  it('a typed value is clamped; an invalid one does not commit and Escape restores', () => {
    const onCommit = vi.fn()
    render(<Controlled initial={0.5} onCommit={onCommit} />)
    fireEvent.doubleClick(screen.getByRole('slider'))
    const input = screen.getByRole('textbox')
    fireEvent.change(input, { target: { value: 'abc' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onCommit).not.toHaveBeenCalled()
    expect(input.getAttribute('aria-invalid')).toBe('true')
    fireEvent.keyDown(input, { key: 'Escape' })
    expect(screen.getByRole('slider').getAttribute('aria-valuenow')).toBe('0.5')
    fireEvent.doubleClick(screen.getByRole('slider'))
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '7' } })
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' })
    expect(onCommit).toHaveBeenCalledWith(1)
  })

  it('a drag scrubs live and commits once at pointer-up (Shift ×10 while dragging)', () => {
    const onChange = vi.fn()
    const onCommit = vi.fn()
    // Unbounded: 1 step per pixel (jsdom has no layout).
    render(<Controlled initial={0} min={undefined} max={undefined} step={0.01} onChange={onChange} onCommit={onCommit} />)
    const s = screen.getByRole('slider')
    fireEvent.pointerDown(s, { clientX: 0, button: 0, pointerId: 1 })
    fireEvent.pointerMove(s, { clientX: 2, pointerId: 1 }) // under the drag threshold
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.pointerMove(s, { clientX: 10, pointerId: 1 })
    fireEvent.pointerMove(s, { clientX: 20, pointerId: 1, shiftKey: true })
    expect(onCommit).not.toHaveBeenCalled()
    fireEvent.pointerUp(s, { clientX: 20, pointerId: 1 })
    expect(onChange.mock.calls.map((c) => c[0])).toEqual([0.1, 1.1])
    expect(onCommit).toHaveBeenCalledTimes(1)
    expect(onCommit).toHaveBeenCalledWith(1.1)
  })

  it('a click without movement does not change or commit', () => {
    const onChange = vi.fn()
    const onCommit = vi.fn()
    render(<Controlled initial={0.5} onChange={onChange} onCommit={onCommit} />)
    const s = screen.getByRole('slider')
    fireEvent.pointerDown(s, { clientX: 5, button: 0, pointerId: 1 })
    fireEvent.pointerUp(s, { clientX: 5, pointerId: 1 })
    expect(onChange).not.toHaveBeenCalled()
    expect(onCommit).not.toHaveBeenCalled()
  })

  it('disabled ignores keys; error is announced', () => {
    const onChange = vi.fn()
    render(<Slider label="Height" value={1} min={0} max={2} disabled error="Too tall" onChange={onChange} />)
    const s = screen.getByRole('slider')
    fireEvent.keyDown(s, { key: 'ArrowRight' })
    expect(onChange).not.toHaveBeenCalled()
    expect(s.getAttribute('aria-disabled')).toBe('true')
    expect(s.getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByText('Too tall').id).toBe(s.getAttribute('aria-describedby'))
  })

  it('field variant is a spinbutton showing the unit', () => {
    render(<Slider variant="field" label="Outline" value={3} step={0.5} unit="px" onChange={() => {}} />)
    const s = screen.getByRole('spinbutton', { name: 'Outline' })
    expect(s.getAttribute('aria-valuetext')).toBe('3 px')
  })
})
