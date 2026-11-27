import { describe, expect, it } from 'vitest'
import { serializeObjectFile } from '@zee-tool/engine'
import { createZeeSession, toolcraftHistoryPort } from '../../src/zee/session'
import { CUBE_PATH, OTHER_PATH, cubeText, docOf, fakeIO, fixtureObject, openCube, settle, waitReady } from './fakeIO'

const withIdle = (file: ReturnType<typeof fixtureObject>, idle: boolean) => ({ ...file, motion: { entry: false, idle } })

describe('history port', () => {
  it('snapshot follows canUndo and canRedo', async () => {
    const io = fakeIO({ [CUBE_PATH]: cubeText() })
    const session = await openCube(io)
    const port = toolcraftHistoryPort(session)
    const seen: boolean[][] = []
    const off = port.subscribe(() => seen.push([port.getSnapshot().canUndo, port.getSnapshot().canRedo]))
    const first = port.getSnapshot()
    expect(first).toEqual({ available: true, canUndo: false, canRedo: false })
    expect(port.getSnapshot()).toBe(first)
    session.commit(CUBE_PATH, withIdle(fixtureObject(), true) as never, 'Motion')
    expect(port.getSnapshot()).toEqual({ available: true, canUndo: true, canRedo: false })
    await settle(session)
    await port.undo()
    expect(port.getSnapshot()).toEqual({ available: true, canUndo: false, canRedo: true })
    await port.redo()
    expect(port.getSnapshot().canUndo).toBe(true)
    expect(seen.length).toBeGreaterThanOrEqual(3)
    off()
  })

  it('a skipped entry reports a notice', async () => {
    const io = fakeIO({ [CUBE_PATH]: cubeText() })
    const session = await openCube(io)
    const port = toolcraftHistoryPort(session)
    session.commit(CUBE_PATH, withIdle(fixtureObject(), true) as never, 'Motion')
    await settle(session)
    io.disk.set(CUBE_PATH, cubeText().replace('"id"', '"id"')) // an outside edit
    io.disk.set(CUBE_PATH, JSON.stringify({ agent: true }))
    await port.undo()
    expect(session.getSnapshot().notice).toBe('Undo skipped: cube.object.json changed outside Zee Tool')
    expect(io.disk.get(CUBE_PATH)).toBe(JSON.stringify({ agent: true }))
  })

  it('a group undoes both files', async () => {
    const otherFile = fixtureObject('sample-cube.object.json', 'other')
    const io = fakeIO({ [CUBE_PATH]: cubeText(), [OTHER_PATH]: serializeObjectFile(otherFile) })
    const session = createZeeSession(io)
    session.open(CUBE_PATH)
    session.open(OTHER_PATH)
    await waitReady(session, CUBE_PATH)
    await waitReady(session, OTHER_PATH)
    session.commitGroup(
      [
        { path: CUBE_PATH, next: withIdle(fixtureObject(), true) as never },
        { path: OTHER_PATH, next: withIdle(otherFile, true) as never },
      ],
      'Apply to look',
    )
    await settle(session)
    expect(io.puts).toHaveLength(2)
    expect(session.history.canUndo).toBe(true)
    await session.undo()
    expect(io.disk.get(CUBE_PATH)).toBe(cubeText())
    expect(io.disk.get(OTHER_PATH)).toBe(serializeObjectFile(otherFile))
    expect(docOf(session, OTHER_PATH).text).toBe(serializeObjectFile(otherFile))
    expect(session.history.canUndo).toBe(false)
  })
})
