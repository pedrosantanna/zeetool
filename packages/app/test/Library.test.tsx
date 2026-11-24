// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Library, type LibraryProps } from '../src/components/Library'

function setup(extra: Partial<LibraryProps> = {}) {
  const props: LibraryProps = {
    connection: 'connected',
    entries: [],
    scenes: [],
    selectedPath: null,
    onOpen: vi.fn(),
    onOpenScene: vi.fn(),
    canAddToScene: false,
    onAddToScene: vi.fn(),
    ...extra,
  }
  render(<Library {...props} />)
  return props
}

afterEach(cleanup)

describe('Library: empty states point to the agent', () => {
  it('has no create buttons and says to ask the agent for scenes, characters and objects', () => {
    setup()
    expect(screen.getByRole('heading', { name: 'Characters' })).toBeTruthy()
    expect(screen.queryByTestId('inventory-new-scene')).toBeNull()
    expect(screen.queryByTestId('inventory-new-character')).toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.getByTestId('library-empty-scenes').textContent).toBe('No scenes yet. Ask your agent to create one.')
    expect(screen.getByTestId('library-empty-characters').textContent).toBe('No characters yet. Ask your agent to generate one.')
    expect(screen.getByTestId('library-empty-objects').textContent).toBe('No objects yet. Ask your agent to model one.')
  })

  it('hides a group empty state once the agent has written an asset of that kind', () => {
    setup({ entries: [{ path: 'objects/hero.object.json', id: 'hero', name: 'Hero', error: null, meshKind: 'character' as const }] })
    expect(screen.queryByTestId('library-empty-characters')).toBeNull()
    expect(screen.getByTestId('library-empty-objects')).toBeTruthy()
  })

  it('shows no empty states while loading or disconnected', () => {
    setup({ connection: 'loading' })
    expect(screen.queryByTestId('library-empty-scenes')).toBeNull()
    cleanup()
    setup({ connection: 'disconnected' })
    expect(screen.queryByTestId('library-empty-scenes')).toBeNull()
    expect(screen.getByText('No workspace connected.')).toBeTruthy()
  })
})

describe('Library: grouping by mesh kind', () => {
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

describe('Library: illustrations, thumbnails and filter', () => {
  const entries = [
    { path: 'objects/crate.object.json', id: 'crate', name: 'Crate', error: null, meshKind: 'primitive' as const },
    { path: 'objects/illustrations/bench.object.json', id: 'bench', name: 'Bench', error: null, meshKind: 'model' as const },
  ]

  it('lists code-modeled objects under Illustrations and shows a ready thumbnail', () => {
    setup({ entries, thumbs: { 'objects/crate.object.json': { status: 'ready', kind: 'object', url: '/thumb/crate.png' } } })
    const paths = (name: string) =>
      Array.from(screen.getByRole('list', { name }).querySelectorAll('[data-testid="inventory-row"]')).map((r) => (r as HTMLElement).dataset.path)
    expect(paths('Illustrations')).toEqual(['objects/illustrations/bench.object.json'])
    expect(paths('Objects')).toEqual(['objects/crate.object.json'])
    const crate = screen.getByRole('button', { name: 'Crate', exact: true } as never)
    expect(crate.querySelector('img')?.getAttribute('src')).toBe('/thumb/crate.png')
  })

  it('filters rows by name and collapses a group', async () => {
    const user = userEvent.setup()
    setup({ entries })
    await user.type(screen.getByTestId('library-search'), 'ben')
    expect(screen.getAllByTestId('inventory-row').map((r) => r.dataset.path)).toEqual(['objects/illustrations/bench.object.json'])
    await user.clear(screen.getByTestId('library-search'))
    await user.click(screen.getByRole('button', { name: 'Objects' }))
    expect(screen.queryByRole('list', { name: 'Objects' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Objects' }).getAttribute('aria-expanded')).toBe('false')
  })
})
