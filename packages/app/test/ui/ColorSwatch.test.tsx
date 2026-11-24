// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { ColorPicker, ColorSwatch } from '../../src/ui/ColorSwatch'
import { normalizeHex, readRecentColors } from '../../src/ui/color'

afterEach(cleanup)
beforeEach(() => localStorage.clear())

describe('normalizeHex', () => {
  it('accepts 3 or 6 hex digits with or without #', () => {
    expect(normalizeHex('#4F7CFF')).toBe('#4f7cff')
    expect(normalizeHex(' 4f7cff ')).toBe('#4f7cff')
    expect(normalizeHex('#47f')).toBe('#4477ff')
    expect(normalizeHex('#4f7cf')).toBeNull()
    expect(normalizeHex('zzzzzz')).toBeNull()
    expect(normalizeHex('')).toBeNull()
  })
})

function picker() {
  const onChange = vi.fn()
  const onCommit = vi.fn()
  render(<ColorPicker label="Color" hex="#ff0000" recent={[]} onChange={onChange} onCommit={onCommit} />)
  return { onChange, onCommit, input: screen.getByRole('textbox', { name: 'Color hex' }) }
}

describe('ColorPicker', () => {
  it('an invalid hex is flagged and never commits (Enter or blur)', () => {
    const { onChange, onCommit, input } = picker()
    fireEvent.change(input, { target: { value: '12345' } })
    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByText(/hex digits/)).toBeTruthy()
    fireEvent.keyDown(input, { key: 'Enter' })
    fireEvent.blur(input)
    expect(onCommit).not.toHaveBeenCalled()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('a valid hex commits normalized on Enter', () => {
    const { onCommit, input } = picker()
    fireEvent.change(input, { target: { value: '0F0' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onCommit).toHaveBeenCalledTimes(1)
    expect(onCommit).toHaveBeenCalledWith('#00ff00')
  })

  it('palette swatches are a radio group that commits on pick', () => {
    const { onCommit } = picker()
    expect(screen.getByRole('radiogroup', { name: 'Color palette' })).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: '#3b82f6' }))
    expect(onCommit).toHaveBeenCalledWith('#3b82f6')
  })

  it('the native picker is live on input and commits on change', () => {
    const { onChange, onCommit } = picker()
    const native = screen.getByLabelText('Color: system colour picker') as HTMLInputElement
    fireEvent.input(native, { target: { value: '#123456' } })
    expect(onChange).toHaveBeenCalledWith('#123456')
    expect(onCommit).not.toHaveBeenCalled()
    fireEvent(native, new Event('change'))
    expect(onCommit).toHaveBeenCalledWith('#123456')
  })
})

describe('ColorSwatch', () => {
  it('names the trigger with the colour, opens the popover and records recent colours', async () => {
    const onChange = vi.fn()
    const onCommit = vi.fn()
    render(<ColorSwatch label="Color" value="#ff0000" onChange={onChange} onCommit={onCommit} />)
    fireEvent.click(screen.getByRole('button', { name: 'Color: #ff0000' }))
    const input = await screen.findByRole('textbox', { name: 'Color hex' })
    fireEvent.change(input, { target: { value: 'nope' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onCommit).not.toHaveBeenCalled()
    fireEvent.change(input, { target: { value: '00ff00' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onChange).toHaveBeenCalledWith('#00ff00')
    expect(onCommit).toHaveBeenCalledWith('#00ff00')
    expect(readRecentColors()).toEqual(['#00ff00'])
  })
})
