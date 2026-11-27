// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { FieldRow } from '@/zee/controls'

afterEach(cleanup)

describe('FieldRow', () => {
  it('renders label and value, no marker without status', () => {
    render(<FieldRow htmlFor="f" label="Roughness"><input id="f" /></FieldRow>)
    expect(screen.getByLabelText('Roughness')).toBeTruthy()
    expect(screen.queryByRole('img')).toBeNull()
  })
  it('shows an override marker with its label', () => {
    render(<FieldRow label="Color" status={{ tone: 'override', label: 'Overrides the look' }}><span /></FieldRow>)
    expect(screen.getByRole('img', { name: 'Overrides the look' }).getAttribute('data-zee-field-status')).toBe('override')
  })
  it('field actions fire onAction', async () => {
    const onAction = vi.fn()
    const user = userEvent.setup()
    render(<FieldRow actions={[{ id: 'reset', label: 'Reset to look' }]} label="Color" onAction={onAction}><span /></FieldRow>)
    await user.click(screen.getByRole('button', { name: 'Actions for Color' }))
    await user.click(await screen.findByText('Reset to look'))
    expect(onAction).toHaveBeenCalledWith('reset')
  })
  it('disabled blocks the actions trigger', () => {
    const onAction = vi.fn()
    render(<FieldRow actions={[{ id: 'reset', label: 'Reset' }]} disabled label="Color" onAction={onAction}><span /></FieldRow>)
    const b = screen.getByRole('button', { name: 'Actions for Color' }) as HTMLButtonElement
    fireEvent.click(b)
    expect(screen.queryByText('Reset')).toBeNull()
    expect(b.disabled || b.hasAttribute('data-disabled')).toBe(true)
  })
})
