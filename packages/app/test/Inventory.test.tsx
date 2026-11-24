// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Inventory, type InventoryProps } from '../src/components/Inventory'

function setup(extra: Partial<InventoryProps> = {}) {
  const props: InventoryProps = {
    connection: 'connected',
    entries: [],
    scenes: [],
    selectedPath: null,
    onOpen: vi.fn(),
    onOpenScene: vi.fn(),
    onNewScene: vi.fn(async () => {}),
    onNewCharacter: vi.fn(async () => {}),
    canAddToScene: false,
    onAddToScene: vi.fn(),
    width: 240,
    onWidthChange: vi.fn(),
    ...extra,
  }
  render(<Inventory {...props} />)
  return props
}

afterEach(cleanup)

describe('Inventory: new character', () => {
  it('has a Characters group whose + asks for a name and creates on Enter', async () => {
    const user = userEvent.setup()
    const props = setup()
    expect(screen.getByRole('heading', { name: 'Characters' })).toBeTruthy()
    await user.click(screen.getByTestId('inventory-new-character'))
    await user.type(screen.getByTestId('inventory-new-character-name'), 'Hero Girl{Enter}')
    expect(props.onNewCharacter).toHaveBeenCalledWith('Hero Girl')
    expect(screen.queryByTestId('inventory-new-character-name')).toBeNull()
  })

  it('Escape cancels; the + is disabled when disconnected', async () => {
    const user = userEvent.setup()
    const props = setup()
    await user.click(screen.getByTestId('inventory-new-character'))
    await user.keyboard('{Escape}')
    expect(screen.queryByTestId('inventory-new-character-name')).toBeNull()
    expect(props.onNewCharacter).not.toHaveBeenCalled()
    cleanup()
    setup({ connection: 'disconnected' })
    expect((screen.getByTestId('inventory-new-character') as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('Inventory: grouping by mesh kind', () => {
  const entries = [
    { path: 'objects/crate.object.json', id: 'crate', name: 'Crate', error: null, meshKind: 'primitive' as const },
    { path: 'objects/hero.object.json', id: 'hero', name: 'Hero', error: null, meshKind: 'character' as const },
    { path: 'objects/bad.object.json', id: null, name: null, error: 'broken', meshKind: null },
  ]

  it('lists character objects under Characters and the rest under Objects', () => {
    setup({ entries })
    const paths = (name: string) =>
      Array.from(screen.getByRole('list', { name }).querySelectorAll('[data-testid="inventory-row"]')).map((r) => (r as HTMLElement).dataset.path)
    expect(paths('Characters')).toEqual(['objects/hero.object.json'])
    expect(paths('Objects')).toEqual(['objects/crate.object.json', 'objects/bad.object.json'])
    expect(screen.getByRole('heading', { name: 'Objects' }).closest('header')!.textContent).toContain('2')
  })
})
