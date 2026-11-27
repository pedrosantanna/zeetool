// @vitest-environment jsdom
import * as React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { WorkspaceIndex } from '@zee-tool/engine'
import { LibraryPanelBody, type LibraryPanelProps } from '@/zee/library/LibraryPanel'

beforeEach(() => { try { localStorage.clear() } catch { /* ignore */ } })
afterEach(cleanup)

const index = {
  objects: [
    { path: 'objects/chars/hero.object.json', id: 'hero', name: 'Hero', error: null, meshKind: 'character' },
    { path: 'objects/box.object.json', id: 'box', name: 'Box', error: null, meshKind: 'primitive' },
    { path: 'objects/bad.object.json', id: null, name: null, error: 'Unexpected token', meshKind: null },
  ],
  scenes: [{ path: 'scenes/shot.scene.json', id: 'shot', name: 'Shot', error: null, instances: 1 }],
} as WorkspaceIndex

function setup(over: Partial<LibraryPanelProps> = {}) {
  const props: LibraryPanelProps = { connection: 'connected', index, activePath: null, thumbs: new Map(), onOpen: vi.fn(), ...over }
  return { props, ...render(<LibraryPanelBody {...props} />) }
}

describe('LibraryPanelBody', () => {
  it('opens a row on click and Enter', async () => {
    const { props } = setup()
    fireEvent.click(screen.getByText('Box'))
    expect(props.onOpen).toHaveBeenLastCalledWith('objects/box.object.json')
    screen.getByTestId('inventory-scene-row').focus()
    await userEvent.setup().keyboard('{Enter}')
    expect(props.onOpen).toHaveBeenLastCalledWith('scenes/shot.scene.json')
    expect(props.onOpen).toHaveBeenCalledTimes(2)
    expect(screen.getAllByTestId('inventory-row').length).toBe(3)
    expect(screen.getByTestId('inventory-scene-row').getAttribute('data-path')).toBe('scenes/shot.scene.json')
  })
  it('arrow keys move and expand', async () => {
    setup()
    const user = userEvent.setup()
    const folders = screen.getAllByTestId('library-folder')
    folders[0]!.focus()
    await user.keyboard('{ArrowLeft}')
    expect(folders[0]!.getAttribute('aria-expanded')).toBe('false')
    await user.keyboard('{ArrowRight}')
    expect(folders[0]!.getAttribute('aria-expanded')).toBe('true')
    await user.keyboard('{ArrowDown}')
    expect(document.activeElement).not.toBe(folders[0])
  })
  it('collapsing a folder is remembered across a remount', () => {
    const { unmount } = setup()
    fireEvent.click(screen.getAllByTestId('library-folder')[0]!)
    expect(screen.queryByText('Hero')).toBeNull()
    unmount()
    setup()
    expect(screen.queryByText('Hero')).toBeNull()
  })
  it('search filters', () => {
    setup()
    fireEvent.change(screen.getByTestId('library-search'), { target: { value: 'hero' } })
    expect(screen.getByText('Hero')).toBeTruthy()
    expect(screen.queryByText('Box')).toBeNull()
    fireEvent.change(screen.getByTestId('library-search'), { target: { value: 'nothing' } })
    expect(screen.getByTestId('library-no-results')).toBeTruthy()
  })
  it('each state renders', () => {
    const { unmount } = setup({ index: null, connection: 'loading' })
    expect(screen.getByTestId('library-loading')).toBeTruthy()
    unmount()
    const b = setup({ index: null, connection: 'disconnected' })
    expect(screen.getByTestId('library-disconnected')).toBeTruthy()
    b.unmount()
    setup({ index: { objects: [], scenes: [] } })
    expect(screen.getByTestId('library-empty')).toBeTruthy()
  })
  it('an invalid file shows its parse error', () => {
    setup()
    const err = screen.getByTestId('inventory-error')
    expect(err.getAttribute('title')).toBe('Unexpected token')
  })
  it('add to scene appears only with onAddToScene', () => {
    const { unmount } = setup()
    expect(screen.queryByTestId('inventory-add-to-scene')).toBeNull()
    unmount()
    const onAddToScene = vi.fn()
    setup({ onAddToScene })
    const buttons = screen.getAllByTestId('inventory-add-to-scene')
    expect(buttons).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'Add Box to scene' }))
    expect(onAddToScene).toHaveBeenCalledWith(expect.objectContaining({ path: 'objects/box.object.json', kind: 'object' }))
  })
  it('the active row is selected and scrolled into view', () => {
    const scroll = vi.fn()
    Element.prototype.scrollIntoView = scroll
    localStorage.setItem('zee.panel-memory.library.collapsed', JSON.stringify(['objects/chars']))
    setup({ activePath: 'objects/chars/hero.object.json' })
    const row = screen.getByText('Hero').closest('[role=treeitem]')!
    expect(row.getAttribute('aria-selected')).toBe('true')
    expect(scroll).toHaveBeenCalled()
  })
  it('icon per kind', () => {
    setup({ groups: [{ id: 'g', label: 'Things', root: { id: '', name: '', path: '', folders: [], leaves: [
      { kind: 'object', path: 'a.object.json', name: 'A', error: null },
      { kind: 'scene', path: 'b.scene.json', name: 'B', error: null },
      { kind: 'look', path: 'c.look.json', name: 'C', error: null },
      { kind: 'system', path: 'd.system.json', name: 'D', error: null },
    ] } }] })
    for (const k of ['object', 'scene', 'look', 'system']) expect(screen.getByTestId(`library-icon-${k}`)).toBeTruthy()
  })
  it('a thumbnail replaces the icon', () => {
    setup({ thumbs: new Map([['objects/box.object.json', 'blob:x']]) })
    expect(screen.getAllByTestId('library-thumb')).toHaveLength(1)
  })
})
