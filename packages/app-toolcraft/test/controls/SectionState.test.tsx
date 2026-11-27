// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { SectionState } from '@/zee/controls'

afterEach(cleanup)

describe('SectionState', () => {
  it('renders the empty state', () => {
    render(<SectionState message="No animations" state="empty" testId="s" />)
    expect(screen.getByTestId('s').getAttribute('data-state')).toBe('empty')
    expect(screen.getByText('No animations')).toBeTruthy()
  })
  it('renders loading with a spinner', () => {
    render(<SectionState message="Loading" state="loading" testId="s" />)
    expect(screen.getByTestId('s').querySelector('[data-slot="spinner"]')).toBeTruthy()
  })
  it('renders error as an alert', () => {
    render(<SectionState message="Broken" state="error" testId="s" />)
    expect(screen.getByRole('alert').textContent).toBe('Broken')
  })
})
