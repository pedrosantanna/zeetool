// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { useState } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PanelResizer, RESIZE_STEP, RESIZE_STEP_LARGE } from '../src/components/PanelResizer'

function Harness({ edge, initial = 300 }: { edge: 'start' | 'end'; initial?: number }) {
  const [width, setWidth] = useState(initial)
  return (
    <PanelResizer
      label="Resize library"
      edge={edge}
      width={width}
      min={220}
      max={420}
      onWidthChange={(w) => setWidth(Math.min(420, Math.max(220, w)))}
      onReset={() => setWidth(264)}
    />
  )
}

const value = () => Number(screen.getByRole('separator').getAttribute('aria-valuenow'))

afterEach(cleanup)

describe('PanelResizer', () => {
  it('is a focusable vertical separator with its range', () => {
    render(<Harness edge="end" />)
    const sep = screen.getByRole('separator', { name: 'Resize library' })
    expect(sep.getAttribute('aria-orientation')).toBe('vertical')
    expect([sep.getAttribute('aria-valuemin'), sep.getAttribute('aria-valuemax')]).toEqual(['220', '420'])
    expect(sep.tabIndex).toBe(0)
  })

  it('arrow keys resize a left column (edge end), Shift takes larger steps, Home/End hit the limits', async () => {
    const user = userEvent.setup()
    render(<Harness edge="end" />)
    screen.getByRole('separator').focus()
    await user.keyboard('{ArrowRight}')
    expect(value()).toBe(300 + RESIZE_STEP)
    await user.keyboard('{ArrowLeft}{ArrowLeft}')
    expect(value()).toBe(300 - RESIZE_STEP)
    await user.keyboard('{Shift>}{ArrowRight}{/Shift}')
    expect(value()).toBe(300 - RESIZE_STEP + RESIZE_STEP_LARGE)
    await user.keyboard('{End}')
    expect(value()).toBe(420)
    await user.keyboard('{ArrowRight}')
    expect(value()).toBe(420)
    await user.keyboard('{Home}')
    expect(value()).toBe(220)
    await user.keyboard('{Enter}')
    expect(value()).toBe(264)
  })

  it('a right column (edge start) grows with ArrowLeft', async () => {
    const user = userEvent.setup()
    render(<Harness edge="start" />)
    screen.getByRole('separator').focus()
    await user.keyboard('{ArrowLeft}')
    expect(value()).toBe(300 + RESIZE_STEP)
    await user.keyboard('{ArrowRight}{ArrowRight}')
    expect(value()).toBe(300 - RESIZE_STEP)
  })

  it('pointer drag resizes from the start width; double-click resets', () => {
    render(<Harness edge="start" />)
    const sep = screen.getByRole('separator')
    fireEvent.pointerDown(sep, { button: 0, pointerId: 1, clientX: 500 })
    fireEvent.pointerMove(sep, { pointerId: 1, clientX: 460 })
    expect(value()).toBe(340)
    fireEvent.pointerUp(sep, { pointerId: 1 })
    fireEvent.pointerMove(sep, { pointerId: 1, clientX: 300 })
    expect(value()).toBe(340)
    fireEvent.doubleClick(sep)
    expect(value()).toBe(264)
  })
})
