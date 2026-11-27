// A controllable disk and watcher for the session tests.
import { serializeObjectFile, type ObjectFile, type WorkspaceEvent } from '@zee-tool/engine'
import { documentToToolcraft } from '../../src/zee/bridge'
import type { ToolcraftDocument, ZeeDocument } from '../../src/zee/bridge'
import { createZeeSession, type SessionIO, type ZeeSession } from '../../src/zee/session'
import { catalog, objects } from '../bridge/fixtures'

export const CUBE_PATH = 'objects/cube.object.json'
export const OTHER_PATH = 'objects/other.object.json'

export function fixtureObject(name = 'sample-cube.object.json', id = 'cube'): ObjectFile {
  return { ...objects.find((o) => o.name === name)!.file, id }
}

export interface FakeIO extends SessionIO {
  disk: Map<string, string>
  puts: { path: string; text: string }[]
  fetches: number
  /** What the server answers with; default: the text as sent. */
  canonical: (text: string) => string
  /** Delays in ms for the next calls; default 0. */
  putDelay: () => number
  fetchDelay: () => number
  failPut: Set<string>
  emit(event: WorkspaceEvent): void
}

export function fakeIO(initial: Record<string, string> = {}): FakeIO {
  const listeners = new Set<(e: WorkspaceEvent) => void>()
  const sleep = (ms: number) => (ms > 0 ? new Promise<void>((r) => setTimeout(r, ms)) : Promise.resolve())
  const io: FakeIO = {
    disk: new Map(Object.entries(initial)),
    puts: [],
    fetches: 0,
    canonical: (t) => t,
    putDelay: () => 0,
    fetchDelay: () => 0,
    failPut: new Set(),
    async fetchIndex() {
      return { objects: [], scenes: [] } as never
    },
    async fetchText(path) {
      io.fetches++
      await sleep(io.fetchDelay())
      return io.disk.get(path) ?? null
    },
    async saveText(path, text) {
      await sleep(io.putDelay())
      if (io.failPut.has(path)) throw new Error('PUT failed: 500')
      const stored = io.canonical(text)
      io.puts.push({ path, text })
      io.disk.set(path, stored)
      return stored
    },
    subscribe(cb) {
      listeners.add(cb)
      return () => void listeners.delete(cb)
    },
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
    emit: (e) => listeners.forEach((cb) => cb(e)),
  }
  return io
}

export const tick = (ms = 0) => new Promise<void>((r) => setTimeout(r, ms))

/** Waits until nothing is in flight: a few macrotasks cover the promise chains of the fake IO. */
export async function settle(session: ZeeSession, rounds = 6): Promise<void> {
  for (let i = 0; i < rounds; i++) await tick(2)
  void session
}

export async function openCube(io: FakeIO, path = CUBE_PATH) {
  const session = createZeeSession(io)
  session.open(path)
  await waitReady(session, path)
  return session
}

export async function waitReady(session: ZeeSession, path: string): Promise<void> {
  for (let i = 0; i < 200; i++) {
    const d = session.getSnapshot().documents.find((x) => x.path === path)
    if (d?.state.status === 'ready') return
    await tick(1)
  }
  throw new Error(`${path} never became ready`)
}

export function docOf(session: ZeeSession, path = CUBE_PATH): { doc: ZeeDocument; td: ToolcraftDocument; text: string } {
  const d = session.getSnapshot().documents.find((x) => x.path === path)!
  if (d.state.status !== 'ready') throw new Error('not ready')
  const doc = { kind: d.kind, path, file: d.state.file } as ZeeDocument
  return { doc, td: documentToToolcraft(doc, catalog, { selection: null }), text: d.state.text }
}

export const cubeText = () => serializeObjectFile(fixtureObject())
