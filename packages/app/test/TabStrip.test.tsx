// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useState } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TabStrip, type TabStripItem } from '../src/components/TabStrip'

const ITEMS: TabStripItem[] = [
  { id: 'objects/a.object.json', title: 'Alpha' },
  { id: 'objects/b.object.json', title: 'Beta' },
  { id: 'objects/c.object.json', title: 'Gamma' },
]

function Harness({ onClose }: { onClose?: (id: string) => void }) {
  const [tabs, setTabs] = useState(ITEMS)
  const [active, setActive] = useState<string | null>(ITEMS[1]!.id)
  return (
    <TabStrip
      tabs={tabs}
      activeId={active}
      onSelect={setActive}
      onClose={(id) => {
        onClose?.(id)
        const next = tabs.filter((t) => t.id !== id)
        setTabs(next)
        setActive(next[0]?.id ?? null)
      }}
    />
  )
}

const activeFlags = () => screen.getAllByTestId('tab').map((t) => t.getAttribute('data-active'))

afterEach(cleanup)

describe('TabStrip', () => {
  it('reflects the active tab in data-active', () => {
    render(<Harness />)
    expect(activeFlags()).toEqual(['false', 'true', 'false'])
  })

  it('moves the active tab with ArrowLeft/ArrowRight on the focused strip', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    screen.getByRole('tab', { name: 'Beta' }).focus()
    await user.keyboard('{ArrowRight}')
    expect(activeFlags()).toEqual(['false', 'false', 'true'])
    await user.keyboard('{ArrowLeft}')
    await user.keyboard('{ArrowLeft}')
    expect(activeFlags()).toEqual(['true', 'false', 'false'])
  })

  it('selects a tab on click', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('tab', { name: 'Gamma' }))
    expect(activeFlags()).toEqual(['false', 'false', 'true'])
  })

  it.each([{ metaKey: true }, { ctrlKey: true }])('closes the active tab on %o + W', (mod) => {
    const onClose = vi.fn()
    render(<Harness onClose={onClose} />)
    const event = new KeyboardEvent('keydown', { key: 'w', bubbles: true, cancelable: true, ...mod })
    act(() => {
      document.dispatchEvent(event)
    })
    expect(onClose).toHaveBeenCalledWith('objects/b.object.json')
    expect(event.defaultPrevented).toBe(true)
    expect(screen.getAllByTestId('tab')).toHaveLength(2)
  })

  it('ignores Cmd/Ctrl+W while typing in an input', () => {
    const onClose = vi.fn()
    render(
      <>
        <input aria-label="field" />
        <Harness onClose={onClose} />
      </>,
    )
    fireEvent.keyDown(screen.getByLabelText('field'), { key: 'w', metaKey: true })
    expect(onClose).not.toHaveBeenCalled()
  })

  it('closes a tab from its close button', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(<Harness onClose={onClose} />)
    await user.click(screen.getByRole('button', { name: 'Close Gamma' }))
    expect(onClose).toHaveBeenCalledWith('objects/c.object.json')
  })
})
