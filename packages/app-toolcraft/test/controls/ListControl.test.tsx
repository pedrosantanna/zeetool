// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ListControl } from '@/zee/controls'

afterEach(cleanup)
type It = { id: string; n: string }
const items: It[] = [{ id: 'a', n: 'Alpha' }, { id: 'b', n: 'Beta' }, { id: 'c', n: 'Gamma' }]
const base = { items, itemKey: (i: It) => i.id, label: (i: It) => i.n, empty: 'Nothing here', testId: 'list', rowTestId: 'row' }

describe('ListControl', () => {
  it('renders the empty state', () => {
    render(<ListControl {...base} items={[]} />)
    expect(screen.getByTestId('list').getAttribute('data-state')).toBe('empty')
    expect(screen.getByText('Nothing here')).toBeTruthy()
  })
  it('selected row has aria-selected', () => {
    render(<ListControl {...base} selected="b" />)
    const rows = screen.getAllByTestId('row')
    expect(rows.map((r) => r.getAttribute('aria-selected'))).toEqual(['false', 'true', 'false'])
  })
  it('click selects', () => {
    const onSelect = vi.fn()
    render(<ListControl {...base} onSelect={onSelect} />)
    fireEvent.click(screen.getByText('Gamma'))
    expect(onSelect).toHaveBeenCalledWith('c')
  })
  it('keyboard: arrows, Home, End, Enter, Space', async () => {
    const onSelect = vi.fn()
    const user = userEvent.setup()
    render(<ListControl {...base} onSelect={onSelect} />)
    const rows = screen.getAllByTestId('row')
    rows[0]!.focus()
    await user.keyboard('{ArrowDown}')
    expect(document.activeElement).toBe(rows[1])
    await user.keyboard('{End}')
    expect(document.activeElement).toBe(rows[2])
    await user.keyboard('{ArrowDown}')
    expect(document.activeElement).toBe(rows[2])
    await user.keyboard('{Home}')
    expect(document.activeElement).toBe(rows[0])
    await user.keyboard('{ArrowUp}')
    expect(document.activeElement).toBe(rows[0])
    await user.keyboard('{Enter}')
    expect(onSelect).toHaveBeenLastCalledWith('a')
    await user.keyboard('{ArrowDown} ')
    expect(onSelect).toHaveBeenLastCalledWith('b')
    // roving focus: one tab stop
    expect(rows.filter((r) => r.tabIndex === 0)).toHaveLength(1)
  })
  it('error tone, trailing actions and hover style', () => {
    render(<ListControl {...base} error={(i) => (i.id === 'b' ? 'missing file' : null)} trailing={(i) => <button>del-{i.id}</button>} />)
    const rows = screen.getAllByTestId('row')
    expect(rows[1]!.hasAttribute('data-error')).toBe(true)
    expect(rows[1]!.title).toBe('missing file')
    expect(screen.getByText('del-a')).toBeTruthy()
    fireEvent.mouseEnter(rows[0]!)
    expect(rows[0]!.hasAttribute('data-hover')).toBe(true)
    fireEvent.mouseLeave(rows[0]!)
    expect(rows[0]!.hasAttribute('data-hover')).toBe(false)
    fireEvent.focus(rows[0]!)
    expect(rows[0]!.hasAttribute('data-focus-visible')).toBe(true)
  })
})
