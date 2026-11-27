// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { ActionRow, ReadonlyTable } from '@/zee/controls'

afterEach(cleanup)

describe('ActionRow', () => {
  it('fires its action by id', () => {
    const onAction = vi.fn()
    render(<ActionRow actions={[{ id: 'go', label: 'Go', testId: 'go' }, { id: 'rm', label: 'Delete', tone: 'danger' }]} onAction={onAction} />)
    fireEvent.click(screen.getByTestId('go'))
    expect(onAction).toHaveBeenCalledWith('go')
  })
  it('disabled blocks input and focus', () => {
    const onAction = vi.fn()
    render(<ActionRow actions={[{ id: 'go', label: 'Go', testId: 'go', disabled: true }]} onAction={onAction} />)
    const b = screen.getByTestId('go') as HTMLButtonElement
    b.focus()
    fireEvent.click(b)
    expect(onAction).not.toHaveBeenCalled()
    expect(document.activeElement).not.toBe(b)
  })
  it('busy shows a spinner and blocks input', () => {
    const onAction = vi.fn()
    render(<ActionRow actions={[{ id: 'go', label: 'Go', testId: 'go', busy: true }]} onAction={onAction} />)
    fireEvent.click(screen.getByTestId('go'))
    expect(onAction).not.toHaveBeenCalled()
    expect(screen.getByTestId('go').getAttribute('aria-busy')).toBe('true')
    expect(screen.getByTestId('go').querySelector('[data-slot="button-loader"]')).toBeTruthy()
  })
})

describe('ReadonlyTable', () => {
  it('renders rows and mono values', () => {
    render(<ReadonlyTable rows={[{ label: 'Bones', value: '12' }, { label: 'Hash', value: 'ab12', mono: true }]} testId="t" />)
    expect(screen.getByText('Bones')).toBeTruthy()
    expect(screen.getByText('ab12').getAttribute('data-mono')).toBe('')
    expect(screen.getByText('12').hasAttribute('data-mono')).toBe(false)
  })
  it('renders no rows without crashing', () => {
    render(<ReadonlyTable rows={[]} testId="t" />)
    expect(screen.getByTestId('t').children).toHaveLength(0)
  })
})
