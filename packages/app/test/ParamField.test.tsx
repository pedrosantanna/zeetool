// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ParamDef, ParamValue } from '@zee-tool/engine'
import { ParamField } from '../src/components/ParamField'

const INTENSITY: ParamDef = { key: 'emissiveIntensity', label: 'Emissive intensity', type: 'number', default: 0, min: 0, max: 10, step: 0.1 }
const BANDS: ParamDef = { key: 'bands', label: 'Bands', type: 'number', default: 3, min: 2, max: 8, step: 1, integer: true }
const COLOR: ParamDef = { key: 'color', label: 'Color', type: 'color', default: '#4f9dff' }
const DITHER: ParamDef = { key: 'dither', label: 'Dither', type: 'boolean', default: true }
const MATCAP: ParamDef = { key: 'matcap', label: 'Matcap', type: 'texture', default: 'builtin:matcaps/clay.png' }

function setup(def: ParamDef, value: ParamValue) {
  const onChange = vi.fn<(v: ParamValue) => void>()
  const onCommitGesture = vi.fn<() => void>()
  const utils = render(<ParamField def={def} value={value} onChange={onChange} onCommitGesture={onCommitGesture} />)
  return { ...utils, onChange, onCommitGesture }
}

const field = (key: string) => screen.getByTestId(`param-${key}`) as HTMLInputElement
const drag = (key: string, from: number, to: number, mods: { shiftKey?: boolean; altKey?: boolean } = {}) => {
  const handle = screen.getByTestId(`param-${key}-scrub`)
  fireEvent.pointerDown(handle, { clientX: from, button: 0, pointerId: 1, ...mods })
  fireEvent.pointerMove(handle, { clientX: to, pointerId: 1, ...mods })
  fireEvent.pointerUp(handle, { clientX: to, pointerId: 1, ...mods })
}
const lastValue = (fn: ReturnType<typeof vi.fn>) => fn.mock.lastCall![0] as number

afterEach(cleanup)

describe('ParamField (number)', () => {
  it('shows the value and labels the input', () => {
    setup(INTENSITY, 2.5)
    expect(field('emissiveIntensity').value).toBe('2.5')
    expect(screen.getByLabelText('Emissive intensity')).toBe(field('emissiveIntensity'))
  })

  it('scrubs by def.step per pixel', () => {
    const { onChange, onCommitGesture } = setup(INTENSITY, 1)
    drag('emissiveIntensity', 0, 4)
    expect(lastValue(onChange)).toBeCloseTo(1.4)
    expect(onCommitGesture).toHaveBeenCalledTimes(1)
  })

  it('Shift multiplies def.step by 10', () => {
    const { onChange } = setup(INTENSITY, 0)
    drag('emissiveIntensity', 0, 5, { shiftKey: true })
    expect(lastValue(onChange)).toBeCloseTo(5)
  })

  it('Alt multiplies def.step by 0.1', () => {
    const { onChange } = setup(INTENSITY, 0)
    drag('emissiveIntensity', 0, 5, { altKey: true })
    expect(lastValue(onChange)).toBeCloseTo(0.05)
  })

  it('clamps to min and max', () => {
    const { onChange } = setup(INTENSITY, 9)
    drag('emissiveIntensity', 0, 100, { shiftKey: true })
    expect(lastValue(onChange)).toBe(10)
    drag('emissiveIntensity', 100, -1000, { shiftKey: true })
    expect(lastValue(onChange)).toBe(0)
  })

  it('rounds integer params', () => {
    const { onChange } = setup(BANDS, 3)
    drag('bands', 0, 6, { altKey: true }) // 3 + 6 * 0.1 = 3.6
    expect(lastValue(onChange)).toBe(4)
  })

  it('typing a value + Enter changes and commits once', async () => {
    const user = userEvent.setup()
    const { onChange, onCommitGesture } = setup(BANDS, 3)
    await user.clear(field('bands'))
    await user.type(field('bands'), '5{Enter}')
    expect(lastValue(onChange)).toBe(5)
    expect(onCommitGesture).toHaveBeenCalledTimes(1)
  })

  it('a typed value outside the range is clamped', async () => {
    const user = userEvent.setup()
    const { onChange } = setup(BANDS, 3)
    await user.clear(field('bands'))
    await user.type(field('bands'), '50{Enter}')
    expect(lastValue(onChange)).toBe(8)
  })

  it('a non-number marks the field invalid and does not change the value', async () => {
    const user = userEvent.setup()
    const { onChange } = setup(BANDS, 3)
    await user.clear(field('bands'))
    await user.type(field('bands'), 'abc')
    expect(field('bands').getAttribute('aria-invalid')).toBe('true')
    expect(onChange).not.toHaveBeenCalled()
  })
})

describe('ParamField (color)', () => {
  it('shows the hex value and a swatch that opens the native color input', async () => {
    const user = userEvent.setup()
    setup(COLOR, '#4f9dff')
    expect(field('color').value).toBe('#4f9dff')
    const picker = screen.getByTestId('param-color-picker') as HTMLInputElement
    expect(picker.type).toBe('color')
    const click = vi.spyOn(picker, 'click')
    await user.click(screen.getByTestId('param-color-swatch'))
    expect(click).toHaveBeenCalledTimes(1)
  })

  it('rejects "red": invalid field, no change, no commit on Enter', async () => {
    const user = userEvent.setup()
    const { onChange, onCommitGesture } = setup(COLOR, '#4f9dff')
    await user.clear(field('color'))
    await user.type(field('color'), 'red{Enter}')
    expect(field('color').getAttribute('aria-invalid')).toBe('true')
    expect(onChange).not.toHaveBeenCalled()
    expect(onCommitGesture).not.toHaveBeenCalled()
  })

  it('a valid hex changes live and commits on Enter', async () => {
    const user = userEvent.setup()
    const { onChange, onCommitGesture } = setup(COLOR, '#4f9dff')
    await user.clear(field('color'))
    await user.type(field('color'), '#00FF00{Enter}')
    expect(onChange).toHaveBeenLastCalledWith('#00ff00')
    expect(onCommitGesture).toHaveBeenCalledTimes(1)
  })

  it('the native color input changes live and commits on its change event', () => {
    const { onChange, onCommitGesture } = setup(COLOR, '#4f9dff')
    const picker = screen.getByTestId('param-color-picker') as HTMLInputElement
    fireEvent.input(picker, { target: { value: '#123456' } })
    expect(onChange).toHaveBeenLastCalledWith('#123456')
    expect(onCommitGesture).not.toHaveBeenCalled()
    fireEvent.change(picker, { target: { value: '#123456' } })
    expect(onCommitGesture).toHaveBeenCalledTimes(1)
  })
})

describe('ParamField (boolean, texture)', () => {
  it('a boolean is a switch that changes and commits on click', async () => {
    const user = userEvent.setup()
    const { onChange, onCommitGesture } = setup(DITHER, true)
    const sw = field('dither')
    expect(sw.getAttribute('role')).toBe('switch')
    expect(sw.getAttribute('aria-checked')).toBe('true')
    await user.click(sw)
    expect(onChange).toHaveBeenLastCalledWith(false)
    expect(onCommitGesture).toHaveBeenCalledTimes(1)
  })

  it('a texture selects a built-in and commits', async () => {
    const user = userEvent.setup()
    const { onChange, onCommitGesture } = setup(MATCAP, 'builtin:matcaps/clay.png')
    const select = field('matcap') as unknown as HTMLSelectElement
    expect(select.value).toBe('builtin:matcaps/clay.png')
    await user.selectOptions(select, 'builtin:matcaps/chrome.png')
    expect(onChange).toHaveBeenLastCalledWith('builtin:matcaps/chrome.png')
    expect(onCommitGesture).toHaveBeenCalledTimes(1)
  })

  it('"Custom path…" shows a path input that commits on Enter', async () => {
    const user = userEvent.setup()
    const { onChange, onCommitGesture } = setup(MATCAP, 'builtin:matcaps/clay.png')
    expect(screen.queryByTestId('param-matcap-path')).toBeNull()
    await user.selectOptions(field('matcap'), 'custom')
    expect(onChange).not.toHaveBeenCalled()
    await user.type(screen.getByTestId('param-matcap-path'), './wood.png{Enter}')
    expect(onChange).toHaveBeenLastCalledWith('./wood.png')
    expect(onCommitGesture).toHaveBeenCalledTimes(1)
  })

  it('a texture path that is not built in shows the path input with the value', () => {
    setup(MATCAP, './wood.png')
    expect((field('matcap') as unknown as HTMLSelectElement).value).toBe('custom')
    expect((screen.getByTestId('param-matcap-path') as HTMLInputElement).value).toBe('./wood.png')
  })
})
