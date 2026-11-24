// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { Segmented } from '../../src/ui/Segmented'
import { CardGrid } from '../../src/ui/Card'
import { SwatchRow } from '../../src/ui/SwatchRow'

afterEach(cleanup)

const TOOLS = [
  { value: 'select', label: 'Select' },
  { value: 'move', label: 'Move' },
  { value: 'rotate', label: 'Rotate', disabled: true },
  { value: 'scale', label: 'Scale' },
] as const

function Seg({ onChange }: { onChange(v: string): void }) {
  const [v, setV] = useState<string>('move')
  return (
    <Segmented
      label="Tool"
      options={TOOLS}
      value={v}
      onChange={(n) => {
        setV(n)
        onChange(n)
      }}
    />
  )
}

describe('Segmented', () => {
  it('is a radio group with one tab stop on the selected item', () => {
    render(<Seg onChange={() => {}} />)
    expect(screen.getByRole('radiogroup', { name: 'Tool' })).toBeTruthy()
    const radios = screen.getAllByRole('radio')
    expect(radios.map((r) => r.getAttribute('aria-checked'))).toEqual(['false', 'true', 'false', 'false'])
    expect(radios.map((r) => r.tabIndex)).toEqual([-1, 0, -1, -1])
  })

  it('arrow keys move focus and select, skip disabled items and wrap', () => {
    const onChange = vi.fn()
    render(<Seg onChange={onChange} />)
    const move = screen.getByRole('radio', { name: 'Move' })
    move.focus()
    fireEvent.keyDown(move, { key: 'ArrowRight' })
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Scale' }))
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' })
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Select' }))
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowLeft' })
    fireEvent.keyDown(document.activeElement!, { key: 'Home' })
    expect(onChange.mock.calls.map((c) => c[0])).toEqual(['scale', 'select', 'scale', 'select'])
    expect(screen.getByRole('radio', { name: 'Select' }).getAttribute('aria-checked')).toBe('true')
  })
})

describe('CardGrid', () => {
  function Grid({ onChange }: { onChange(v: string): void }) {
    const [v, setV] = useState<string | null>(null)
    return (
      <CardGrid
        label="Style"
        value={v}
        onChange={(n) => {
          setV(n)
          onChange(n)
        }}
        options={[
          { value: 'pbr', label: 'PBR' },
          { value: 'toon', label: 'Toon', badge: 'New' },
          { value: 'clay', label: 'Clay' },
        ]}
      />
    )
  }

  it('has radio semantics; with nothing selected the first card is the tab stop', () => {
    render(<Grid onChange={() => {}} />)
    expect(screen.getByRole('radiogroup', { name: 'Style' })).toBeTruthy()
    const cards = screen.getAllByRole('radio')
    expect(cards).toHaveLength(3)
    expect(cards.map((c) => c.tabIndex)).toEqual([0, -1, -1])
    expect(cards.every((c) => c.getAttribute('aria-checked') === 'false')).toBe(true)
  })

  it('click selects; arrows and End move the selection', () => {
    const onChange = vi.fn()
    render(<Grid onChange={onChange} />)
    fireEvent.click(screen.getByRole('radio', { name: /PBR/ }))
    const pbr = screen.getByRole('radio', { name: /PBR/ })
    pbr.focus()
    fireEvent.keyDown(pbr, { key: 'ArrowRight' })
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: /Toon/ }))
    fireEvent.keyDown(document.activeElement!, { key: 'End' })
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowLeft' })
    expect(onChange.mock.calls.map((c) => c[0])).toEqual(['pbr', 'toon', 'clay', 'toon'])
    expect(screen.getByRole('radio', { name: /Toon/ }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('radio', { name: /Toon/ }).tabIndex).toBe(0)
  })
})

describe('SwatchRow', () => {
  it('offers Automatic plus colours as one radio group', () => {
    const onChange = vi.fn()
    render(<SwatchRow label="Outline" auto value="auto" colors={['#000000', '#ffffff']} onChange={onChange} />)
    const auto = screen.getByRole('radio', { name: /Automatic/ })
    expect(auto.getAttribute('aria-checked')).toBe('true')
    auto.focus()
    fireEvent.keyDown(auto, { key: 'ArrowRight' })
    expect(onChange).toHaveBeenCalledWith('#000000')
  })
})
