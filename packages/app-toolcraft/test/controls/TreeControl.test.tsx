// @vitest-environment jsdom
import * as React from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TreeControl, type TreeNode } from '@/zee/controls'

afterEach(cleanup)
const nodes: TreeNode[] = [
  { id: 'root', label: 'Root', children: [{ id: 'kid', label: 'Kid', tone: 'error', title: 'bad', data: { bone: 'kid' } }, { id: 'kid2', label: 'Kid 2' }] },
  { id: 'solo', label: 'Solo', tone: 'muted' },
]

function Host(p: { initial?: string[]; onSelect?: (id: string) => void; onActivate?: (id: string) => void }) {
  const [expanded, setExpanded] = React.useState(new Set(p.initial ?? []))
  return <TreeControl empty="No bones" expanded={expanded} nodes={nodes} onActivate={p.onActivate} onExpandedChange={setExpanded} onSelect={p.onSelect} rowTestId="row" testId="tree" />
}

describe('TreeControl', () => {
  it('renders the empty state', () => {
    render(<TreeControl empty="No bones" expanded={new Set()} nodes={[]} onExpandedChange={() => {}} testId="tree" />)
    expect(screen.getByText('No bones')).toBeTruthy()
  })
  it('collapsed children are hidden; the toggle expands', () => {
    render(<Host />)
    expect(screen.queryByText('Kid')).toBeNull()
    fireEvent.click(screen.getByTestId('row-toggle'))
    expect(screen.getByText('Kid')).toBeTruthy()
    expect(screen.getAllByRole('treeitem')[0]!.getAttribute('aria-expanded')).toBe('true')
  })
  it('selected row has aria-selected; tone, title and data attributes apply', () => {
    render(<TreeControl empty="" expanded={new Set(['root'])} nodes={nodes} onExpandedChange={() => {}} selected="kid" testId="tree" rowTestId="row" />)
    const kid = screen.getAllByTestId('row').find((r) => r.getAttribute('data-id') === 'kid')!
    expect(kid.getAttribute('aria-selected')).toBe('true')
    expect(kid.getAttribute('data-tone')).toBe('error')
    expect(kid.getAttribute('data-bone')).toBe('kid')
    expect(kid.title).toBe('bad')
    fireEvent.mouseEnter(kid)
    expect(kid.hasAttribute('data-hover')).toBe(true)
    fireEvent.focus(kid)
    expect(kid.hasAttribute('data-focus-visible')).toBe(true)
  })
  it('keyboard: Right, Left, Up, Down, Home, End, Enter', async () => {
    const onSelect = vi.fn()
    const onActivate = vi.fn()
    const user = userEvent.setup()
    render(<Host onActivate={onActivate} onSelect={onSelect} />)
    screen.getAllByRole('treeitem')[0]!.focus()
    await user.keyboard('{ArrowRight}')
    expect(screen.getAllByRole('treeitem')).toHaveLength(4)
    await user.keyboard('{ArrowRight}')
    expect(document.activeElement!.getAttribute('data-id')).toBe('kid')
    await user.keyboard('{ArrowLeft}')
    expect(document.activeElement!.getAttribute('data-id')).toBe('root')
    await user.keyboard('{End}')
    expect(document.activeElement!.getAttribute('data-id')).toBe('solo')
    await user.keyboard('{ArrowUp}{ArrowUp}')
    expect(document.activeElement!.getAttribute('data-id')).toBe('kid')
    await user.keyboard('{Home}{ArrowLeft}')
    expect(screen.getAllByRole('treeitem')).toHaveLength(2)
    await user.keyboard('{Enter}')
    expect(onSelect).toHaveBeenLastCalledWith('root')
    expect(onActivate).toHaveBeenLastCalledWith('root')
  })
})
