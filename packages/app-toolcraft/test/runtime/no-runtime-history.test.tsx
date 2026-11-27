// @vitest-environment jsdom
import * as React from 'react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { ToolcraftContext } from '@/toolcraft/runtime/react/app-shell/toolcraft-root'
import { ToolbarPanel, ToolcraftRoot } from '@/toolcraft/runtime/react'
import type { ToolcraftHistoryPort } from '@/toolcraft/runtime/composition/history-port'
import { baseControls, installDomShims, makeSchema } from './harness'

beforeAll(installDomShims)
afterEach(cleanup)

function port(): ToolcraftHistoryPort & { undo: ReturnType<typeof vi.fn> } {
  const snapshot = { available: true, canRedo: false, canUndo: true }
  return {
    getSnapshot: () => snapshot,
    subscribe: () => () => {},
    undo: vi.fn(async () => {}),
    redo: vi.fn(async () => {}),
  } as never
}

function Probe({ onCtx }: { onCtx: (c: React.ContextType<typeof ToolcraftContext>) => void }) {
  onCtx(React.useContext(ToolcraftContext))
  return null
}

function setup(historyPort?: ToolcraftHistoryPort, historyShortcuts?: boolean) {
  const ref: { ctx: React.ContextType<typeof ToolcraftContext> } = { ctx: null }
  render(
    <ToolcraftRoot
      historyPort={historyPort}
      historyShortcuts={historyShortcuts}
      persistenceAuthority="external"
      schema={makeSchema({ amount: baseControls.amount })}
    >
      <Probe onCtx={(c) => (ref.ctx = c)} />
      <ToolbarPanel panelPlacement="surface" />
    </ToolcraftRoot>,
  )
  return ref
}

const edit = (ref: ReturnType<typeof setup>, value: number) =>
  act(() => ref.ctx!.dispatch({ type: 'controls.setValue', target: 'zee.amount', value, label: 'Amount' }))
const undoKey = () => fireEvent.keyDown(document.body, { key: 'z', metaKey: true })

describe('no runtime history with a host port', () => {
  it('with a historyPort the store keeps no history patches after ten edits', () => {
    const ref = setup(port())
    for (let i = 1; i <= 10; i++) edit(ref, i)
    expect(ref.ctx!.state.values['zee.amount']).toBe(10)
    expect(ref.ctx!.state.history.undo).toHaveLength(0)
  })

  it('with a historyPort Cmd+Z does not reach the runtime handler', () => {
    const p = port()
    setup(p)
    undoKey()
    expect(p.undo).not.toHaveBeenCalled()
    // the toolbar button still goes to the host port
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(p.undo).toHaveBeenCalledTimes(1)
  })

  it('historyShortcuts true registers the handler even with a historyPort', () => {
    const p = port()
    setup(p, true)
    undoKey()
    expect(p.undo).toHaveBeenCalledTimes(1)
  })

  it('without a historyPort the starter behaviour is unchanged', () => {
    const ref = setup()
    edit(ref, 20)
    edit(ref, 30)
    expect(ref.ctx!.state.history.undo.length).toBeGreaterThan(0)
    undoKey()
    expect(ref.ctx!.state.values['zee.amount']).toBe(20)
  })
})
