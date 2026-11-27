import { describe, expect, it, vi } from 'vitest'
import { createGestureCoordinator } from '../../src/zee/session'
import { CUBE_PATH, cubeText, docOf, fakeIO, openCube, settle, tick } from './fakeIO'

async function setup(configure?: (io: ReturnType<typeof fakeIO>) => void) {
  const io = fakeIO({ [CUBE_PATH]: cubeText() })
  configure?.(io)
  const session = await openCube(io)
  const { doc, td } = docOf(session)
  const live = vi.fn()
  const co = createGestureCoordinator({ session, path: CUBE_PATH, doc, td, live })
  co.armed()
  return { io, session, co, live, doc, td }
}

const pos = (v: number[], phase: 'live' | 'end' | 'cancel' | 'discrete') => ({ target: 'transform.position', value: v, phase, group: 'transform.position' })

describe('gesture coordinator and session', () => {
  it('a live run commits once at end', async () => {
    const { io, session, co, live } = await setup()
    co.onControlEdit(pos([1, 0, 0], 'live'))
    co.onControlEdit(pos([2, 0, 0], 'live'))
    co.onControlEdit(pos([3, 0, 0], 'live'))
    await settle(session)
    expect(io.puts).toHaveLength(0)
    expect(live).toHaveBeenCalledTimes(3)
    co.onControlEdit(pos([3, 0, 0], 'end'))
    await settle(session)
    expect(io.puts).toHaveLength(1)
    expect(JSON.parse(io.puts[0]!.text).transform.position).toEqual([3, 0, 0])
    expect(session.history.canUndo).toBe(true)
  })

  it('a cancel commits nothing and restores the start', async () => {
    const { io, session, co, live, doc } = await setup()
    co.onControlEdit(pos([1, 0, 0], 'live'))
    co.onControlEdit(pos([0, 0, 0], 'cancel'))
    await settle(session)
    expect(io.puts).toHaveLength(0)
    expect(live).toHaveBeenLastCalledWith(doc.file)
    expect(session.history.canUndo).toBe(false)
  })

  it('a discrete edit commits once', async () => {
    const { io, session, co } = await setup()
    co.onControlEdit({ target: 'motion.idle', value: true, phase: 'discrete', group: null })
    await settle(session)
    expect(io.puts).toHaveLength(1)
    expect(JSON.parse(io.puts[0]!.text).motion.idle).toBe(true)
  })

  it('a remount commits nothing', async () => {
    const io = fakeIO({ [CUBE_PATH]: cubeText() })
    const session = await openCube(io)
    const { doc, td } = docOf(session)
    const live = vi.fn()
    const co = createGestureCoordinator({ session, path: CUBE_PATH, doc, td, live })
    // The new root's first emission: every control's current value, before and after the first effect.
    const emitAll = () => {
      for (const [target, value] of Object.entries(td.values)) co.onControlEdit({ target, value, phase: 'discrete', group: null })
    }
    emitAll()
    co.armed()
    emitAll() // canonically equal to the document: dropped as well
    co.onControlEdit({ target: 'look.style', value: td.values['look.style'], phase: 'end', group: null })
    await settle(session)
    expect(io.puts).toHaveLength(0)
    expect(session.history.canUndo).toBe(false)
  })

  it('disk wins over a live run', async () => {
    const { io, session, co } = await setup()
    co.onControlEdit(pos([1, 0, 0], 'live'))
    const agent = JSON.parse(cubeText())
    agent.transform.scale = [2, 2, 2]
    io.disk.set(CUBE_PATH, JSON.stringify(agent, null, 2) + '\n')
    io.emit({ type: 'object-changed', path: CUBE_PATH })
    await settle(session)
    co.onControlEdit(pos([1, 0, 0], 'end'))
    await settle(session)
    expect(io.puts).toHaveLength(0)
    const { doc } = docOf(session)
    expect((doc.file as { transform: { scale: number[]; position: number[] } }).transform.scale).toEqual([2, 2, 2])
    expect((doc.file as { transform: { position: number[] } }).transform.position).toEqual([0, 0, 0])
  })

  it('our echo does not reload', async () => {
    const { io, session, co } = await setup()
    co.onControlEdit({ target: 'motion.idle', value: true, phase: 'discrete', group: null })
    await settle(session)
    const before = session.getSnapshot().documents[0]
    io.emit({ type: 'object-changed', path: CUBE_PATH })
    await settle(session)
    expect(session.getSnapshot().documents[0]).toBe(before)
    expect(io.puts).toHaveLength(1)
  })

  it('an echo that arrives during a gesture saves the result on top', async () => {
    const { io, session, co } = await setup()
    co.onControlEdit({ target: 'motion.idle', value: true, phase: 'discrete', group: null })
    await settle(session)
    co.onControlEdit(pos([1, 0, 0], 'live'))
    io.emit({ type: 'object-changed', path: CUBE_PATH }) // the echo of our own write
    co.onControlEdit(pos([1, 0, 0], 'end'))
    await settle(session)
    expect(io.puts).toHaveLength(2)
    expect(JSON.parse(io.puts[1]!.text).transform.position).toEqual([1, 0, 0])
  })

  it('history uses the text the server stored', async () => {
    const { io, session, co } = await setup((i) => {
      i.canonical = (t) => (t.includes('"idle": true') ? `${t.trimEnd()}\n\n` : t) // the server's form differs from the client's (idempotent)
    })
    co.onControlEdit({ target: 'motion.idle', value: true, phase: 'discrete', group: null })
    await settle(session)
    expect(io.disk.get(CUBE_PATH)).not.toBe(io.puts[0]!.text)
    await session.undo()
    expect(session.getSnapshot().notice).toBeNull()
    expect(io.disk.get(CUBE_PATH)).toBe(cubeText())
  })

  it('save error shows per path and clears on the next commit', async () => {
    const { io, session, co } = await setup()
    io.failPut.add(CUBE_PATH)
    co.onControlEdit({ target: 'motion.idle', value: true, phase: 'discrete', group: null })
    await settle(session)
    expect(session.getSnapshot().saveErrors[CUBE_PATH]).toMatch(/500/)
    io.failPut.clear()
    co.onControlEdit({ target: 'motion.entry', value: true, phase: 'discrete', group: null })
    expect(session.getSnapshot().saveErrors[CUBE_PATH]).toBeUndefined()
    await settle(session)
    expect(session.getSnapshot().saveErrors[CUBE_PATH]).toBeUndefined()
  })

  it('object-removed closes the tab', async () => {
    const { io, session } = await setup()
    expect(session.getSnapshot().activePath).toBe(CUBE_PATH)
    io.emit({ type: 'object-removed', path: CUBE_PATH })
    await tick(2)
    expect(session.getSnapshot().documents).toHaveLength(0)
    expect(session.getSnapshot().activePath).toBe('__home__')
  })
})
