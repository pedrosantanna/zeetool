// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { HomeView } from '../src/home/HomeView'
import type { ThumbnailDeps } from '../src/home/ThumbnailCache'

const deps: ThumbnailDeps = {
  readText: async (p) => (p.includes('hero') ? JSON.stringify({ mesh: { kind: 'character' } }) : `text of ${p}`),
  hasCached: async () => true,
  dependencies: () => [],
  render: async () => new Blob(['x']),
  save: async () => {},
}
const entries = [
  { path: 'objects/crate.object.json', id: 'crate', name: 'Crate', error: null, meshKind: 'primitive' as const },
  { path: 'objects/hero.object.json', id: 'hero', name: 'Hero', error: null, meshKind: 'character' as const },
  { path: 'objects/broken.object.json', id: null, name: null, error: 'bad json' },
]
const scenes = [{ path: 'scenes/shot.scene.json', id: 'shot', name: 'Shot', error: null, instances: 1 }]

afterEach(cleanup)

function view(over: Partial<Parameters<typeof HomeView>[0]> = {}) {
  const props = { connection: 'connected' as const, entries, scenes, active: true, onOpenObject: vi.fn(), onOpenScene: vi.fn(), thumbnails: deps, ...over }
  render(<HomeView {...props} />)
  return props
}

describe('HomeView', () => {
  it('shows cards with thumbnails, kind sections and an error placeholder', async () => {
    const { container } = render(<HomeView connection="connected" entries={entries} scenes={scenes} active onOpenObject={vi.fn()} onOpenScene={vi.fn()} thumbnails={deps} />)
    await waitFor(() => expect(container.querySelectorAll('img')).toHaveLength(3))
    expect(screen.getAllByTestId('home-card')).toHaveLength(4)
    expect(screen.getByRole('region', { name: 'Characters' })).toBeTruthy()
    const broken = screen.getAllByTestId('home-card').find((c) => c.getAttribute('data-path') === 'objects/broken.object.json')!
    expect(broken.textContent).toContain('bad json')
  })

  it('filters by search and opens on click', async () => {
    const props = view()
    fireEvent.change(screen.getByTestId('home-search'), { target: { value: 'cra' } })
    const cards = screen.getAllByTestId('home-card')
    expect(cards.map((c) => c.getAttribute('data-path'))).toEqual(['objects/crate.object.json'])
    fireEvent.click(cards[0]!)
    expect(props.onOpenObject).toHaveBeenCalledWith('objects/crate.object.json')
    fireEvent.change(screen.getByTestId('home-search'), { target: { value: '' } })
    fireEvent.click(screen.getAllByTestId('home-card').find((c) => c.getAttribute('data-path')?.includes('scene'))!)
    expect(props.onOpenScene).toHaveBeenCalledWith('scenes/shot.scene.json')
  })

  it('explains that the agent creates assets when the workspace is empty, without a New menu or filters', () => {
    view({ entries: [], scenes: [] })
    const empty = screen.getByTestId('home-empty')
    expect(empty.textContent).toContain('Ask your agent')
    expect(empty.textContent).toContain('zee/')
    for (const skill of ['zee-object', 'zee-scene', 'zee-character']) expect(empty.textContent).toContain(skill)
    expect(screen.queryByTestId('home-new')).toBeNull()
    expect(screen.queryByTestId('home-search')).toBeNull()
    expect(screen.queryByRole('radiogroup')).toBeNull()
  })

  it('filters by kind with chips that count each kind', async () => {
    const withIllustration = [...entries, { path: 'objects/illustrations/bench.object.json', id: 'bench', name: 'Bench', error: null, meshKind: 'model' as const }]
    view({ entries: withIllustration })
    await waitFor(() => expect(screen.getByRole('radio', { name: /Characters/ }).textContent).toContain('1'))
    expect(screen.getByRole('radio', { name: /^All/ }).getAttribute('aria-checked')).toBe('true')
    fireEvent.click(screen.getByRole('radio', { name: /Illustrations/ }))
    expect(screen.getAllByTestId('home-card').map((c) => c.getAttribute('data-path'))).toEqual(['objects/illustrations/bench.object.json'])
    fireEvent.click(screen.getByRole('radio', { name: /Scenes/ }))
    expect(screen.getAllByTestId('home-card').map((c) => c.getAttribute('data-path'))).toEqual(['scenes/shot.scene.json'])
    fireEvent.click(screen.getByRole('radio', { name: /Objects/ }))
    expect(screen.getAllByTestId('home-card').map((c) => c.getAttribute('data-path')).sort()).toEqual(['objects/broken.object.json', 'objects/crate.object.json'])
  })

  it('has no New menu, and an empty kind chip points to the agent', () => {
    view()
    expect(screen.queryByTestId('home-new')).toBeNull()
    expect(screen.queryByRole('button', { name: /^New/ })).toBeNull()
    fireEvent.click(screen.getByRole('radio', { name: /Illustrations/ }))
    expect(screen.getByTestId('home-no-match').textContent).toBe('No illustrations yet. Ask your agent to model one in code.')
  })
})
