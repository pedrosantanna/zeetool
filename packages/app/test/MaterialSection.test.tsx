// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { MaterialSpec, ParamDef } from '@zee-tool/engine'
import { MaterialSection, type MaterialSectionProps } from '../src/components/MaterialSection'

const TOON: MaterialSpec[] = [{ id: 'main', preset: 'toon', params: {} }]

function setup(overrides: Partial<MaterialSectionProps> = {}) {
  const onChange = vi.fn<(m: MaterialSpec[]) => void>()
  const onCommit = vi.fn<(m: MaterialSpec[]) => void>()
  const onReload = vi.fn<(m: MaterialSpec[]) => void>()
  const props: MaterialSectionProps = {
    value: [],
    moduleParams: null,
    warnings: [],
    error: null,
    externalChange: 0,
    onChange,
    onCommit,
    onReload,
    ...overrides,
  }
  const utils = render(<MaterialSection {...props} />)
  return { ...utils, props, onChange, onCommit, onReload }
}

const preset = (id: string) => screen.getByTestId(`material-preset-${id}`)
const param = (key: string) => screen.getByTestId(`param-${key}`) as HTMLInputElement

afterEach(cleanup)

describe('MaterialSection', () => {
  it('shows the preset bar in order with Source pressed for materials: []', () => {
    setup()
    const ids = ['source', 'pbr', 'toon', 'pixel', 'matcap', 'clay', 'glass']
    const buttons = screen.getAllByTestId(/^material-preset-/)
    expect(buttons.map((b) => b.dataset.testid)).toEqual(ids.map((id) => `material-preset-${id}`))
    expect(buttons.map((b) => b.textContent)).toEqual(['Source', 'PBR', 'Toon', 'Pixel', 'Matcap', 'Clay', 'Glass'])
    expect(preset('source').getAttribute('aria-pressed')).toBe('true')
    expect(preset('toon').getAttribute('aria-pressed')).toBe('false')
    expect(screen.queryByTestId('material-preset-custom')).toBeNull()
  })

  it('clicking Toon commits a toon material with empty params', async () => {
    const user = userEvent.setup()
    const { onCommit } = setup()
    await user.click(preset('toon'))
    expect(onCommit).toHaveBeenCalledTimes(1)
    expect(onCommit).toHaveBeenLastCalledWith([{ id: 'main', preset: 'toon', params: {} }])
  })

  it('clicking Source commits materials: []', async () => {
    const user = userEvent.setup()
    const { onCommit } = setup({ value: TOON })
    expect(preset('toon').getAttribute('aria-pressed')).toBe('true')
    await user.click(preset('source'))
    expect(onCommit).toHaveBeenLastCalledWith([])
  })

  it('switching presets drops the params', async () => {
    const user = userEvent.setup()
    const { onCommit } = setup({ value: [{ id: 'main', preset: 'toon', params: { bands: 5 } }] })
    await user.click(preset('pixel'))
    expect(onCommit).toHaveBeenLastCalledWith([{ id: 'main', preset: 'pixel', params: {} }])
  })

  it('clicking the pressed preset does nothing', async () => {
    const user = userEvent.setup()
    const { onCommit } = setup({ value: TOON })
    await user.click(preset('toon'))
    expect(onCommit).not.toHaveBeenCalled()
  })

  it('shows the resolved values of the preset fields', () => {
    setup({ value: [{ id: 'main', preset: 'toon', params: { bands: 50 } }] })
    expect(param('bands').value).toBe('8')
    expect(param('rimAmount').value).toBe('0.25')
    expect(param('color').value).toBe('#4f9dff')
  })

  it('typing 5 + Enter in bands commits params.bands = 5 only', async () => {
    const user = userEvent.setup()
    const { onChange, onCommit } = setup({ value: TOON })
    await user.clear(param('bands'))
    await user.type(param('bands'), '5{Enter}')
    expect(onChange).toHaveBeenLastCalledWith([{ id: 'main', preset: 'toon', params: { bands: 5 } }])
    expect(onCommit).toHaveBeenCalledTimes(1)
    expect(onCommit.mock.lastCall![0]).toEqual([{ id: 'main', preset: 'toon', params: { bands: 5 } }])
  })

  it('a value equal to the default is omitted from params', async () => {
    const user = userEvent.setup()
    const { onCommit } = setup({ value: [{ id: 'main', preset: 'toon', params: { bands: 5, rimAmount: 0.5 } }] })
    await user.clear(param('bands'))
    await user.type(param('bands'), '3{Enter}')
    expect(onCommit.mock.lastCall![0]).toEqual([{ id: 'main', preset: 'toon', params: { rimAmount: 0.5 } }])
  })

  it('an uppercase hex equal to the default is omitted after normalization', async () => {
    const user = userEvent.setup()
    const { onCommit } = setup({ value: [{ id: 'main', preset: 'toon', params: { color: '#ff0000' } }] })
    await user.clear(param('color'))
    await user.type(param('color'), '#4F9DFF{Enter}')
    expect(onCommit.mock.lastCall![0]).toEqual([{ id: 'main', preset: 'toon', params: {} }])
  })

  it('a valid hex commits the lowercased color', async () => {
    const user = userEvent.setup()
    const { onCommit } = setup({ value: TOON })
    await user.clear(param('color'))
    await user.type(param('color'), '#FF0000{Enter}')
    expect(onCommit.mock.lastCall![0]).toEqual([{ id: 'main', preset: 'toon', params: { color: '#ff0000' } }])
  })

  it('the hex input rejects "red": the field is invalid and nothing is committed', async () => {
    const user = userEvent.setup()
    const { onChange, onCommit } = setup({ value: TOON })
    await user.clear(param('color'))
    await user.type(param('color'), 'red')
    expect(param('color').getAttribute('aria-invalid')).toBe('true')
    await user.keyboard('{Enter}')
    expect(param('color').getAttribute('aria-invalid')).toBe('true')
    await user.tab()
    expect(onChange).not.toHaveBeenCalled()
    expect(onCommit).not.toHaveBeenCalled()
  })

  it('a shift scrub on a param moves by 10x its step and commits once', () => {
    const { onChange, onCommit } = setup({ value: [{ id: 'main', preset: 'pbr', params: {} }] })
    const handle = screen.getByTestId('param-emissiveIntensity-scrub')
    fireEvent.pointerDown(handle, { clientX: 0, button: 0, pointerId: 1, shiftKey: true })
    fireEvent.pointerMove(handle, { clientX: 3, pointerId: 1, shiftKey: true })
    expect(onCommit).not.toHaveBeenCalled()
    fireEvent.pointerUp(handle, { clientX: 3, pointerId: 1, shiftKey: true })
    const params = onChange.mock.lastCall![0][0]!.params!
    expect(params.emissiveIntensity).toBeCloseTo(3) // 3 px * 0.1 * 10
    expect(onCommit).toHaveBeenCalledTimes(1)
  })

  it('an external change during a param gesture reloads instead of committing', () => {
    const { onCommit, onReload, rerender, props } = setup({ value: TOON })
    const handle = screen.getByTestId('param-rimAmount-scrub')
    fireEvent.pointerDown(handle, { clientX: 0, button: 0, pointerId: 1 })
    fireEvent.pointerMove(handle, { clientX: 10, pointerId: 1 })
    rerender(<MaterialSection {...props} externalChange={1} />)
    fireEvent.pointerUp(handle, { clientX: 10, pointerId: 1 })
    expect(onCommit).not.toHaveBeenCalled()
    expect(onReload).toHaveBeenCalledTimes(1)
    expect(onReload.mock.lastCall![0][0]!.params!.rimAmount).toBeCloseTo(0.35)
  })

  it('renders warnings and the error, and hides both when empty', () => {
    const { rerender, props } = setup({ value: TOON })
    expect(screen.queryByTestId('material-warnings')).toBeNull()
    expect(screen.queryByTestId('material-error')).toBeNull()
    rerender(
      <MaterialSection
        {...props}
        warnings={['bands: 50 is outside 2–8, clamped to 8', 'foo: unknown parameter, ignored']}
        error="Shader module failed: boom"
      />,
    )
    const items = screen.getByTestId('material-warnings').querySelectorAll('li')
    expect(Array.from(items, (li) => li.textContent)).toEqual([
      'bands: 50 is outside 2–8, clamped to 8',
      'foo: unknown parameter, ignored',
    ])
    expect(screen.getByTestId('material-error').textContent).toContain('Shader module failed: boom')
  })

  it('a module material shows Custom pressed and the module params', () => {
    const moduleParams: ParamDef[] = [
      { key: 'stripes', label: 'Stripes', type: 'number', default: 8, min: 1, max: 32, step: 1, integer: true },
    ]
    setup({ value: [{ id: 'main', module: '../shaders/stripes.tsl.js', params: { stripes: 12 } }], moduleParams })
    expect(preset('custom').getAttribute('aria-pressed')).toBe('true')
    expect(preset('source').getAttribute('aria-pressed')).toBe('false')
    expect(param('stripes').value).toBe('12')
  })

  it('selecting a preset from Custom keeps nothing of the module', async () => {
    const user = userEvent.setup()
    const { onCommit } = setup({
      value: [{ id: 'shader', module: '../shaders/stripes.tsl.js', params: { stripes: 12 } }],
      moduleParams: [],
    })
    await user.click(preset('pbr'))
    expect(onCommit).toHaveBeenLastCalledWith([{ id: 'main', preset: 'pbr', params: {} }])
  })
})
