// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Harness, baseControls, installDomShims, makeSchema } from './harness'

beforeAll(installDomShims)
afterEach(cleanup)

const marked = {
  amount: {
    ...baseControls.amount,
    status: { tone: 'override', label: 'Overrides the look' },
    fieldActions: [
      { id: 'reset', label: 'Reset to look' },
      { id: 'apply', label: 'Apply to look' },
    ],
  },
  mode: baseControls.mode,
}

describe('field status and actions', () => {
  it('a control with status shows a marker with its label', () => {
    render(<Harness schema={makeSchema(marked)} />)
    const marker = screen.getByRole('img', { name: 'Overrides the look' })
    expect(marker.getAttribute('data-toolcraft-field-status-marker')).toBe('override')
    // a control without status has none
    expect(document.querySelectorAll('[data-toolcraft-field-status-marker]')).toHaveLength(1)
  })

  it('a field action calls onFieldAction with target and id', async () => {
    const onFieldAction = vi.fn()
    render(<Harness panel={{ onFieldAction }} schema={makeSchema(marked)} />)
    await userEvent.click(screen.getByRole('button', { name: 'Actions for Amount' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Reset to look' }))
    expect(onFieldAction).toHaveBeenCalledExactlyOnceWith('zee.amount', 'reset')
  })

  it('a field action is also in the control context menu', async () => {
    const onFieldAction = vi.fn()
    const { container } = render(<Harness panel={{ onFieldAction }} schema={makeSchema(marked)} />)
    fireEvent.contextMenu(container.querySelector('[data-toolcraft-field-status]')!)
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Apply to look' }))
    expect(onFieldAction).toHaveBeenCalledExactlyOnceWith('zee.amount', 'apply')
  })

  it('section actions render in the header and call onSectionAction', async () => {
    const onSectionAction = vi.fn()
    render(
      <Harness
        panel={{ onSectionAction }}
        schema={makeSchema({ amount: baseControls.amount }, { actions: [{ id: 'apply-all', label: 'Apply overrides' }] })}
      />,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Apply overrides' }))
    expect(onSectionAction).toHaveBeenCalledExactlyOnceWith('main', 'apply-all')
  })

  it('defineToolcraft accepts status, fieldActions and section actions', () => {
    const schema = makeSchema(marked, { actions: [{ id: 'a', label: 'A' }] })
    const section = schema.panels.controls!.sections.find((s) => s.id === 'main')!
    expect(section.actions).toEqual([{ id: 'a', label: 'A' }])
    expect(section.controls.amount!.status).toEqual({ tone: 'override', label: 'Overrides the look' })
    expect(section.controls.amount!.fieldActions).toHaveLength(2)
    expect(() => makeSchema({ amount: { ...baseControls.amount, status: { tone: 'other', label: 'x' } } })).toThrow(/control-status/)
    expect(() => makeSchema({ amount: { ...baseControls.amount, fieldActions: [{ id: '', label: 'x' }] } })).toThrow(/control-field-actions/)
  })
})
