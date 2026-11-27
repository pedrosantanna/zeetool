// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { ToolbarIconButton, ToolbarPanel, ToolcraftRoot } from '@/toolcraft/runtime/react'
import { Harness, baseControls, installDomShims, makeSchema } from './harness'

beforeAll(installDomShims)
afterEach(cleanup)

describe('slots', () => {
  it('ControlsPanel renders header under the title', () => {
    render(<Harness panel={{ header: <div data-testid="hdr">Model | Visual</div> }} schema={makeSchema({ amount: baseControls.amount })} />)
    const title = screen.getByText('Zee')
    const header = screen.getByTestId('hdr')
    expect(title.compareDocumentPosition(header) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // under the title, before the first section
    const section = screen.getByRole('button', { name: 'Toggle Main section' })
    expect(header.compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('ToolbarPanel renders start and end slots', () => {
    const schema = makeSchema({ amount: baseControls.amount })
    render(
      <ToolcraftRoot persistenceAuthority="external" schema={schema}>
        <ToolbarPanel
          end={<ToolbarIconButton label="Skeleton">E</ToolbarIconButton>}
          panelPlacement="surface"
          start={<ToolbarIconButton label="Focus">S</ToolbarIconButton>}
        />
      </ToolcraftRoot>,
    )
    const start = screen.getByRole('button', { name: 'Focus' })
    const undo = screen.getByRole('button', { name: 'Undo' })
    const end = screen.getByRole('button', { name: 'Skeleton' })
    expect(start.compareDocumentPosition(undo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(undo.compareDocumentPosition(end) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})
