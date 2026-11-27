// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ToolcraftControlEdit } from '@/toolcraft/runtime/react'
import { Harness, baseControls, collector, customType, makeSchema } from './harness'

// jsdom's PointerEvent does not carry clientX; a MouseEvent subclass does.
class TestPointerEvent extends MouseEvent {
  pointerId: number
  pointerType: string
  isPrimary: boolean
  constructor(type: string, init: PointerEventInit = {}) {
    super(type, init)
    this.pointerId = init.pointerId ?? 1
    this.pointerType = init.pointerType ?? 'mouse'
    this.isPrimary = init.isPrimary ?? true
  }
}

beforeAll(() => {
  ;(window as unknown as { PointerEvent: unknown }).PointerEvent = TestPointerEvent
  ;(globalThis as unknown as { PointerEvent: unknown }).PointerEvent = TestPointerEvent
  Element.prototype.getBoundingClientRect = function () {
    return { x: 0, y: 0, left: 0, top: 0, right: 200, bottom: 10, width: 200, height: 10, toJSON() {} } as DOMRect
  }
  Element.prototype.setPointerCapture ??= () => {}
  Element.prototype.releasePointerCapture ??= () => {}
  Element.prototype.hasPointerCapture ??= () => false
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as never
  globalThis.matchMedia ??= (() => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never
})
afterEach(cleanup)

// 200px wide track starting at x=0, so clientX maps to a 0-100 value at step 1.
function sliderControl(container: HTMLElement): HTMLElement {
  const control = container.querySelector<HTMLElement>('[data-slot="slider-track"]')?.parentElement
  if (!control) throw new Error('slider control not found')
  return control
}
const pointer = (clientX: number) => ({ clientX, clientY: 5, pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1, isPrimary: true })

const amount = (edits: ToolcraftControlEdit[]) => edits.filter((e) => e.target === 'zee.amount')

describe('gesture signal', () => {
  it('slider drag emits live then one end', () => {
    const c = collector()
    const { container } = render(<Harness onControlEdit={c.onControlEdit} schema={makeSchema(baseControls)} />)
    const control = sliderControl(container)
    fireEvent.pointerDown(control, pointer(100))
    fireEvent.pointerMove(document, pointer(120))
    fireEvent.pointerMove(document, pointer(160))
    fireEvent.pointerUp(document, pointer(160))
    const edits = amount(c.edits)
    const phases = edits.map((e) => e.phase)
    expect(phases.filter((p) => p === 'end')).toHaveLength(1)
    expect(phases.at(-1)).toBe('end')
    expect(phases.length).toBeGreaterThanOrEqual(3)
    expect(phases.slice(0, -1).every((p) => p === 'live')).toBe(true)
    // the closing change repeats the last live value
    expect(edits.at(-1)!.value).toBe(edits.at(-2)!.value)
    expect(new Set(edits.map((e) => e.group)).size).toBe(1)
  })

  it('arrow keys emit live and end on key up', () => {
    const c = collector()
    render(<Harness onControlEdit={c.onControlEdit} schema={makeSchema(baseControls)} />)
    const thumb = screen.getByLabelText('Amount', { selector: 'input[type=range]' })
    thumb.focus()
    fireEvent.keyDown(thumb, { key: 'ArrowRight' })
    fireEvent.keyUp(thumb, { key: 'ArrowRight' })
    expect(amount(c.edits).map((e) => e.phase)).toEqual(['live', 'end'])
  })

  it('typed number emits one discrete', async () => {
    const c = collector()
    render(<Harness onControlEdit={c.onControlEdit} schema={makeSchema(baseControls)} />)
    await userEvent.click(screen.getByRole('button', { name: 'Edit Amount value' }))
    await userEvent.keyboard('{Control>}a{/Control}42{Enter}')
    const edits = amount(c.edits)
    expect(edits.map((e) => e.phase)).toEqual(['discrete'])
    expect(edits[0]!.value).toBe(42)
  })

  it('select and switch emit one discrete each', async () => {
    const c = collector()
    render(<Harness onControlEdit={c.onControlEdit} schema={makeSchema(baseControls)} />)
    await userEvent.click(screen.getByRole('switch', { name: 'On' }))
    expect(c.edits.filter((e) => e.target === 'zee.on').map((e) => e.phase)).toEqual(['discrete'])
    await userEvent.click(screen.getByRole('combobox'))
    await userEvent.click(await screen.findByRole('option', { name: 'B' }))
    expect(c.edits.filter((e) => e.target === 'zee.mode').map((e) => e.phase)).toEqual(['discrete'])
  })

  it('escape emits cancel with the start value', () => {
    const c = collector()
    const { container } = render(<Harness onControlEdit={c.onControlEdit} schema={makeSchema(baseControls)} />)
    const control = sliderControl(container)
    fireEvent.pointerDown(control, pointer(20))
    fireEvent.pointerMove(document, pointer(60))
    fireEvent.keyDown(screen.getByLabelText('Amount', { selector: 'input[type=range]' }), { key: 'Escape' })
    fireEvent.pointerMove(document, pointer(80))
    fireEvent.pointerUp(document, pointer(80))
    const edits = amount(c.edits)
    const phases = edits.map((e) => e.phase)
    expect(phases.filter((p) => p === 'cancel')).toHaveLength(1)
    expect(phases).not.toContain('end')
    expect(phases.at(-1)).toBe('cancel')
    expect(edits.at(-1)!.value).toBe(10)
    expect(edits.at(-1)!.group).toBe(edits[0]!.group)
  })

  it('custom control phases pass through', () => {
    const c = collector()
    const schema = makeSchema({ gesture: { type: customType, target: 'zee.gesture', label: 'Gesture', defaultValue: 0 } })
    render(
      <Harness
        onControlEdit={c.onControlEdit}
        panel={{
          controlRenderers: {
            [customType]: ({ setValue }) => (
              <button
                onClick={() => {
                  setValue(1, { history: 'merge', historyGroup: 'g1', phase: 'live' })
                  setValue(2, { history: 'merge', historyGroup: 'g1', phase: 'live' })
                  setValue(2, { history: 'merge', historyGroup: 'g1', phase: 'end' })
                  setValue(3)
                }}
                type="button"
              >
                go
              </button>
            ),
          },
        }}
        schema={schema}
      />,
    )
    fireEvent.click(screen.getByText('go'))
    expect(c.edits.map((e) => [e.phase, e.group, e.value])).toEqual([
      ['live', 'g1', 1],
      ['live', 'g1', 2],
      ['end', 'g1', 2],
      ['discrete', null, 3],
    ])
  })
})
