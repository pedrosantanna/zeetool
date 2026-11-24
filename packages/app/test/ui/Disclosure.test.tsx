// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Disclosure } from '../../src/ui/Disclosure'
import { PanelSection } from '../../src/ui/Panel'

afterEach(cleanup)
beforeEach(() => localStorage.clear())

describe('Disclosure', () => {
  it('starts collapsed and toggles aria-expanded', () => {
    render(
      <Disclosure label="Advanced">
        <span>Transform</span>
      </Disclosure>,
    )
    const trigger = screen.getByRole('button', { name: /Advanced/ })
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByText('Transform')).toBeNull()
    fireEvent.click(trigger)
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByText('Transform')).toBeTruthy()
    fireEvent.click(trigger)
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
  })
})

describe('PanelSection', () => {
  const section = () => (
    <PanelSection title="Shading" storageKey="test.shading">
      <span>Bands</span>
    </PanelSection>
  )

  it('collapses from its title and remembers the state by key', () => {
    const { unmount } = render(section())
    const header = screen.getByRole('button', { name: 'Shading' })
    expect(header.getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(header)
    expect(header.getAttribute('aria-expanded')).toBe('false')
    expect(localStorage.getItem('zee.ui.section.test.shading')).toBe('false')
    unmount()
    render(section())
    expect(screen.getByRole('button', { name: 'Shading' }).getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByText('Bands')).toBeNull()
  })

  it('a different key keeps its own state', () => {
    localStorage.setItem('zee.ui.section.test.shading', 'false')
    render(
      <PanelSection title="Color" storageKey="test.color">
        <span>Base</span>
      </PanelSection>,
    )
    expect(screen.getByRole('button', { name: 'Color' }).getAttribute('aria-expanded')).toBe('true')
  })
})
