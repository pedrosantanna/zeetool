// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { MaterialSpec, ParamDef } from '@zee-tool/engine'
import { MaterialSection, type MaterialSectionProps } from '../src/components/MaterialSection'

const TOON: MaterialSpec[] = [{ id: 'main', preset: 'toon', params: {} }]

function setup(overrides: Partial<MaterialSectionProps> = {}) {
  const onChange = vi.fn<(m: MaterialSpec[]) => void>()
  const onCommit = vi.fn<(m: MaterialSpec[], label?: string) => void>()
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
    const ids = ['source', 'pbr', 'toon', 'pixel', 'matcap', 'clay', 'glass', 'illustration', 'plush']
    const buttons = screen.getAllByTestId(/^material-preset-/)
    expect(buttons.map((b) => b.dataset.testid)).toEqual(ids.map((id) => `material-preset-${id}`))
    expect(buttons.map((b) => b.textContent)).toEqual(['Source', 'PBR', 'Toon', 'Pixel', 'Matcap', 'Clay', 'Glass', 'Illustration', 'Plush'])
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

  describe('Advanced (node view)', () => {
    const GRAPH_MATERIAL: MaterialSpec[] = [
      {
        id: 'main',
        graph: {
          nodes: [
            { id: 'tint', type: 'color', params: { color: '#ff0000' }, position: [0, 0] },
            { id: 'output', type: 'output', params: {}, position: [300, 0] },
          ],
          edges: [{ from: 'tint.color', to: 'output.color' }],
          output: 'output',
        },
      },
    ]

    it('is offered for presets and graphs, not for Source or a shader module', () => {
      const { rerender, props } = setup()
      expect(screen.queryByTestId('material-advanced')).toBeNull()
      rerender(<MaterialSection {...props} value={[{ id: 'main', module: './s.tsl.js', params: {} }]} moduleParams={[]} />)
      expect(screen.queryByTestId('material-advanced')).toBeNull()
      rerender(<MaterialSection {...props} value={TOON} />)
      expect(screen.getByTestId('material-advanced').textContent).toBe('Convert to graph')
      rerender(<MaterialSection {...props} value={GRAPH_MATERIAL} />)
      expect(screen.getByTestId('material-advanced').textContent).toBe('Edit graph')
    })

    it('Convert to graph commits an equivalent graph once, labeled, and opens the node view', async () => {
      const user = userEvent.setup()
      const { onCommit, rerender, props } = setup({ value: [{ id: 'main', preset: 'toon', params: { color: '#123456' } }] })
      await user.click(screen.getByTestId('material-advanced'))
      expect(onCommit).toHaveBeenCalledTimes(1)
      const [next, label] = onCommit.mock.lastCall!
      expect(label).toBe('Convert to graph')
      expect(next).toEqual([
        {
          id: 'main',
          graph: {
            nodes: [
              { id: 'base-color', type: 'color', params: { color: '#123456' }, position: [0, 0] },
              { id: 'output', type: 'output', params: {}, position: [320, 0] },
            ],
            edges: [{ from: 'base-color.color', to: 'output.color' }],
            output: 'output',
          },
        },
      ])
      rerender(<MaterialSection {...props} value={next} />)
      expect(screen.getByTestId('node-view')).toBeTruthy()
      expect(screen.getByTestId('node-base-color')).toBeTruthy()
    })

    it('Edit graph opens the node view; edits preview live and commit with Graph labels', async () => {
      const user = userEvent.setup()
      const { onChange, onCommit } = setup({ value: GRAPH_MATERIAL })
      expect(screen.queryByTestId('node-view')).toBeNull()
      await user.click(screen.getByTestId('material-advanced'))
      await user.click(screen.getByTestId('palette-noise'))
      expect(onChange).toHaveBeenCalledTimes(1)
      expect(onCommit).toHaveBeenCalledTimes(1)
      const [next, label] = onCommit.mock.lastCall!
      expect(label).toBe('Graph: Add node')
      const spec = next[0]!
      expect('graph' in spec && spec.graph.nodes.map((n) => n.id)).toEqual(['tint', 'output', 'noise-1'])
    })

    it('the close button closes the node view', async () => {
      const user = userEvent.setup()
      setup({ value: GRAPH_MATERIAL })
      await user.click(screen.getByTestId('material-advanced'))
      await user.click(screen.getByTestId('node-view-close'))
      expect(screen.queryByTestId('node-view')).toBeNull()
    })

    it('the report error and errorNodeId mark the offending node', async () => {
      const user = userEvent.setup()
      setup({ value: GRAPH_MATERIAL, error: 'Graph failed: cycle through nodes tint → tint', errorNodeId: 'tint' })
      await user.click(screen.getByTestId('material-advanced'))
      expect(screen.getByTestId('node-tint').dataset.error).toBe('true')
      expect(screen.getByTestId('node-error-tint').textContent).toBe('cycle through nodes tint → tint')
    })
  })

  describe('workspace presets', () => {
    const red = { id: 'red-clay', label: 'Red clay', base: 'clay' as const, params: { color: '#c0392b' } }

    it('lists them after the built-ins under a divider and commits base + params', async () => {
      const user = userEvent.setup()
      const { onCommit } = setup({ customPresets: [red] })
      const buttons = screen.getAllByTestId(/^material-preset-/)
      expect(buttons.at(-1)?.dataset.testid).toBe('material-preset-custom:red-clay')
      expect(buttons.at(-1)?.textContent).toBe('Red clay')
      expect(screen.getByTestId('material-presets-divider')).toBeTruthy()
      await user.click(preset('custom:red-clay'))
      expect(onCommit).toHaveBeenLastCalledWith([{ id: 'main', preset: 'clay', params: { color: '#c0392b' } }])
    })

    it('highlights the entry when the spec equals base + params instead of the built-in', () => {
      setup({ customPresets: [red], value: [{ id: 'main', preset: 'clay', params: { color: '#c0392b' } }] })
      expect(preset('custom:red-clay').getAttribute('aria-pressed')).toBe('true')
      expect(preset('clay').getAttribute('aria-pressed')).toBe('false')
    })

    it('keeps the built-in highlighted when the params differ', () => {
      setup({ customPresets: [red], value: [{ id: 'main', preset: 'clay', params: {} }] })
      expect(preset('clay').getAttribute('aria-pressed')).toBe('true')
      expect(preset('custom:red-clay').getAttribute('aria-pressed')).toBe('false')
    })

    it('shows no divider without workspace presets', () => {
      setup()
      expect(screen.queryByTestId('material-presets-divider')).toBeNull()
    })
  })
})
