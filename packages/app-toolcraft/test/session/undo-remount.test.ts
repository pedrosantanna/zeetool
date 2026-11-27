import { describe, expect, it, vi } from 'vitest'
import { STYLE_IDS } from '@zee-tool/engine'
import { createGestureCoordinator, createZeeSession } from '../../src/zee/session'
import { CUBE_PATH, cubeText, docOf, fakeIO, settle, tick, waitReady } from './fakeIO'

function rng(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** What the host does for one document: a new coordinator per root mount, a first emission of every value. */
function mount(session: ReturnType<typeof createZeeSession>) {
  const { doc, td } = docOf(session)
  const co = createGestureCoordinator({ session, path: CUBE_PATH, doc, td, live: vi.fn() })
  const emitAll = () => {
    for (const [target, value] of Object.entries(td.values)) co.onControlEdit({ target, value, phase: 'discrete', group: null })
  }
  emitAll() // before the root's first effect
  co.armed()
  emitAll() // the root's initial value emission
  return { co, td }
}

describe('undo after repeated remounts', () => {
  it('fifty runs of five style switches and one undo restore the previous text', { timeout: 60_000 }, async () => {
    const styles = STYLE_IDS.filter((s) => s !== 'source').slice(0, 5)
    for (let run = 0; run < 50; run++) {
      const rand = rng(run + 1)
      const io = fakeIO({ [CUBE_PATH]: cubeText() })
      io.putDelay = () => Math.floor(rand() * 4)
      io.fetchDelay = () => Math.floor(rand() * 3)
      io.canonical = (t) => (t.endsWith('\n\n') ? t : t.includes('"style": "source"') ? t : `${t.trimEnd()}\n\n`) // the server's form differs from the client's (idempotent)
      const session = createZeeSession(io)
      session.open(CUBE_PATH)
      await waitReady(session, CUBE_PATH)
      const texts = [docOf(session).text]
      for (const style of styles) {
        const { co, td } = mount(session)
        expect(td.values['look.style']).not.toBe(style)
        co.onControlEdit({ target: 'look.style', value: style, phase: 'discrete', group: null })
        texts.push(docOf(session).text)
        if (rand() < 0.6) {
          await tick(Math.floor(rand() * 4))
          io.emit({ type: 'object-changed', path: CUBE_PATH }) // the watcher's echo, at a random moment
        }
        await tick(Math.floor(rand() * 3))
      }
      await settle(session, 8)
      await session.undo()
      expect(session.getSnapshot().notice, `run ${run}`).toBeNull()
      expect(JSON.parse(io.disk.get(CUBE_PATH)!).look.style, `run ${run}`).toBe(styles[3])
      expect(docOf(session).doc.file).toMatchObject({ look: { style: styles[3] } })
      session.dispose()
    }
  })

  it('undo during a pending PUT applies to the right entry', async () => {
    const io = fakeIO({ [CUBE_PATH]: cubeText() })
    const session = createZeeSession(io)
    session.open(CUBE_PATH)
    await waitReady(session, CUBE_PATH)
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    const realPut = io.saveText
    io.saveText = async (p, t) => {
      await gate
      return realPut(p, t)
    }
    const { co } = mount(session)
    co.onControlEdit({ target: 'motion.idle', value: true, phase: 'discrete', group: null })
    const undone = session.undo() // fired between the commit and its PUT landing
    await tick(5)
    release()
    await undone
    expect(session.getSnapshot().notice).toBeNull()
    expect(io.disk.get(CUBE_PATH)).toBe(cubeText())
    expect(session.history.canRedo).toBe(true)
  })
})
