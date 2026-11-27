// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { Harness, baseControls, installDomShims, makeSchema } from './harness'

beforeAll(installDomShims)
afterEach(cleanup)

function schemaWithTwoSections() {
  return makeSchema({ amount: baseControls.amount })
}

describe('panel memory props', () => {
  it('sectionsCollapsed in initialState collapses those sections', () => {
    // E11 note: the runtime already carries per-section collapse as `panels.controls.collapsedSections`
    // in ToolcraftInitialState; the host feeds it back on remount, so no new field is needed.
    render(<Harness schema={schemaWithTwoSections()} />)
    expect(screen.getByRole('button', { name: 'Toggle Main section' }).getAttribute('aria-expanded')).toBe('true')
    cleanup()
    render(<Harness initialState={{ panels: { controls: { collapsedSections: { main: true } } } }} schema={schemaWithTwoSections()} />)
    expect(screen.getByRole('button', { name: 'Toggle Main section' }).getAttribute('aria-expanded')).toBe('false')
  })

  it('scrollMemory restores scrollTop on mount and reports scroll', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      const onScroll = vi.fn()
      // jsdom has no layout: give the viewport a scrollable size so the restore can apply.
      Object.defineProperty(HTMLElement.prototype, 'scrollHeight', { configurable: true, get: () => 1000 })
      Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => 200 })
      const { container } = render(
        <Harness panel={{ scrollMemory: { initialTop: 120, onScroll } }} schema={schemaWithTwoSections()} />,
      )
      const viewport = container.querySelector<HTMLElement>('[data-slot="toolcraft-panel-content"]')!
      await vi.waitFor(() => expect(viewport.scrollTop).toBe(120))
      viewport.scrollTop = 200
      viewport.dispatchEvent(new Event('scroll'))
      vi.advanceTimersByTime(200)
      expect(onScroll).toHaveBeenCalledWith(200)
    } finally {
      vi.useRealTimers()
      delete (HTMLElement.prototype as unknown as Record<string, unknown>).scrollHeight
      delete (HTMLElement.prototype as unknown as Record<string, unknown>).clientHeight
    }
  })
})
