// The document session: open documents, the file-text history, echo detection and the "disk wins at
// gesture end" rule, ported from packages/app/src/App.tsx. Node-safe: no React, no DOM.
import type { WorkspaceEvent, WorkspaceIndex } from '@zee-tool/engine'
import { History, type HistoryEntry, type HistoryResult } from '@zee-app/state/history'
import { fetchIndex, fetchText, saveText, subscribe } from '@zee-app/workspace/client'
import {
  HOME_PATH,
  activeAfterClose,
  basename,
  kindOf,
  parseDocumentText,
  serializeDocument,
  type DocumentFile,
  type DocumentKind,
  type OpenDocument,
} from './documents'

export interface SessionSnapshot {
  documents: readonly OpenDocument[]
  /** `HOME_PATH` for the pinned Home document. */
  activePath: string | null
  index: WorkspaceIndex | null
  connection: 'loading' | 'connected' | 'disconnected'
  /** Per path: bumped on every watcher event for an open document, and when undo or redo rewrites it. */
  externalChange: Readonly<Record<string, number>>
  saveErrors: Readonly<Record<string, string>>
  notice: string | null
  workspaceEvents: number
  objectEvents: number
  modelEvents: number
}

/** Everything the session reads from the outside; tests replace it. */
export interface SessionIO {
  fetchIndex(): Promise<WorkspaceIndex>
  fetchText(path: string): Promise<string | null>
  /** Resolves to the text the server stored. */
  saveText(path: string, text: string): Promise<string>
  subscribe(cb: (e: WorkspaceEvent) => void): () => void
  setTimeout: typeof setTimeout
  clearTimeout: typeof clearTimeout
}

export interface ZeeSession {
  getSnapshot(): SessionSnapshot
  subscribe(cb: () => void): () => void
  open(path: string): void
  activate(path: string): void
  close(path: string): void
  setProjection(path: string, projection: OpenDocument['projection']): void
  /**
   * Records one history entry (before = the document's text, or `base`) synchronously, then saves,
   * remembers lastSaved and clears the save error. A commit that changes no text is a no-op.
   */
  commit(path: string, next: DocumentFile, label: string, base?: DocumentFile): void
  /** Several files as one undo step (8B.13 apply-to-look). */
  commitGroup(changes: readonly { path: string; next: DocumentFile }[], label: string): void
  /** Gesture end after externalChange moved: re-read; save `pending` on top only when disk equals what we saved. */
  reload(path: string, pending: DocumentFile | null, label: string): Promise<void>
  gestureStart(path: string): void
  gestureEnd(path: string): void
  undo(): Promise<void>
  redo(): Promise<void>
  readonly history: History
  dispose(): void
}

const NOTICE_MS = 4000
const ECHO_MEMORY = 8

function defaultIO(): SessionIO {
  return {
    fetchIndex,
    fetchText,
    saveText,
    subscribe,
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
  }
}

interface Saved {
  /** Texts that count as "what this app saved last": the client's serialization and the server's. */
  texts: Set<string>
  seq: number
}

export function createZeeSession(deps: Partial<SessionIO> = {}): ZeeSession {
  const io: SessionIO = { ...defaultIO(), ...deps }

  let documents: OpenDocument[] = []
  let activePath: string | null = HOME_PATH
  let index: WorkspaceIndex | null = null
  let connection: SessionSnapshot['connection'] = 'loading'
  let externalChange: Record<string, number> = {}
  let saveErrors: Record<string, string> = {}
  let notice: string | null = null
  let workspaceEvents = 0
  let objectEvents = 0
  let modelEvents = 0

  const listeners = new Set<() => void>()
  let snapshot: SessionSnapshot | null = null
  const lastSaved = new Map<string, Saved>()
  const gestures = new Map<string, number>()
  const commitSeq = new Map<string, number>()
  /** per path: the history entries we pushed and may still have to canonicalize */
  const liveEntries = new Map<string, HistoryEntry[]>()
  /** per path: PUTs run one after the other, so the server sees our writes in order */
  const putChain = new Map<string, Promise<unknown>>()
  const pendingPuts = new Set<Promise<unknown>>()
  const pendingCount = new Map<string, number>()
  let noticeTimer: ReturnType<typeof setTimeout> | undefined
  let disposed = false

  const history = new History({
    read: (p) => io.fetchText(p),
    write: (p, t) => io.saveText(p, t),
  })

  function emit(): void {
    snapshot = null
    for (const cb of [...listeners]) cb()
  }

  function getSnapshot(): SessionSnapshot {
    snapshot ??= {
      documents,
      activePath,
      index,
      connection,
      externalChange,
      saveErrors,
      notice,
      workspaceEvents,
      objectEvents,
      modelEvents,
    }
    return snapshot
  }

  const find = (path: string): OpenDocument | undefined => documents.find((d) => d.path === path)

  function patchDoc(path: string, patch: Partial<OpenDocument>): void {
    if (!find(path)) return
    documents = documents.map((d) => (d.path === path ? { ...d, ...patch } : d))
  }

  function readyText(path: string): string | null {
    const s = find(path)?.state
    return s?.status === 'ready' ? s.text : null
  }

  function bumpExternal(path: string): void {
    externalChange = { ...externalChange, [path]: (externalChange[path] ?? 0) + 1 }
  }

  function setNotice(text: string | null): void {
    notice = text
    io.clearTimeout(noticeTimer)
    if (text) noticeTimer = io.setTimeout(() => { notice = null; emit() }, NOTICE_MS)
    emit()
  }

  function remember(path: string, texts: string[], seq: number): void {
    lastSaved.set(path, { texts: new Set(texts), seq })
  }

  const isOurs = (path: string, text: string): boolean => lastSaved.get(path)?.texts.has(text) === true

  // --- loading ---------------------------------------------------------------------------------

  async function load(path: string): Promise<void> {
    const kind = kindOf(path)
    if (!kind) return
    const seq = commitSeq.get(path) ?? 0
    let text: string | null
    try {
      text = await io.fetchText(path)
    } catch (err) {
      if (find(path) && !disposed) {
        patchDoc(path, { state: { status: 'error', kind: 'other', message: err instanceof Error ? err.message : String(err) } })
        emit()
      }
      return
    }
    if (disposed || !find(path) || (commitSeq.get(path) ?? 0) !== seq) return // closed or saved meanwhile
    if (text === null) patchDoc(path, { state: { status: 'error', kind: 'not-found', message: `${path}: not found` } })
    else {
      patchDoc(path, { state: parseDocumentText(kind, path, text) })
    }
    emit()
  }

  /** A watcher event outside a gesture: re-read unless disk is what we hold or what we saved. */
  async function loadFromDisk(path: string): Promise<void> {
    const kind = kindOf(path)
    if (!kind) return
    const seq = commitSeq.get(path) ?? 0
    let text: string | null
    try {
      text = await io.fetchText(path)
    } catch {
      return
    }
    if (disposed || text === null || !find(path)) return
    if ((commitSeq.get(path) ?? 0) !== seq) return
    if (text === readyText(path) || isOurs(path, text)) return // our own echo, nothing to reload
    if ((pendingCount.get(path) ?? 0) > 0) return // a write of ours is in flight; its echo follows
    patchDoc(path, { state: parseDocumentText(kind, path, text) })
    emit()
  }

  // --- saving ----------------------------------------------------------------------------------

  function canonicalize(path: string, local: string, stored: string, entries: HistoryEntry[]): void {
    for (const e of entries) {
      if (e.after === local) e.after = stored
    }
    for (const e of liveEntries.get(path) ?? []) {
      if (e.before === local) e.before = stored
    }
    const cur = find(path)?.state
    if (cur?.status === 'ready' && cur.text === local) patchDoc(path, { state: { ...cur, text: stored } })
    lastSaved.get(path)?.texts.add(stored)
  }

  function put(path: string, text: string, seq: number, entries: HistoryEntry[]): void {
    pendingCount.set(path, (pendingCount.get(path) ?? 0) + 1)
    const run = (putChain.get(path) ?? Promise.resolve())
      .catch(() => undefined)
      .then(() => io.saveText(path, text))
      .then(
        (stored) => {
          if (stored && stored !== text) {
            canonicalize(path, text, stored, entries)
            emit()
          }
        },
        (err: unknown) => {
          if ((commitSeq.get(path) ?? 0) === seq && !disposed) {
            saveErrors = { ...saveErrors, [path]: err instanceof Error ? err.message : String(err) }
            emit()
          }
        },
      )
      .finally(() => {
        pendingCount.set(path, (pendingCount.get(path) ?? 1) - 1)
        pendingPuts.delete(run)
      })
    putChain.set(path, run)
    pendingPuts.add(run)
  }

  function trackEntry(entry: HistoryEntry): void {
    const list = liveEntries.get(entry.path) ?? []
    list.push(entry)
    while (list.length > ECHO_MEMORY) list.shift()
    liveEntries.set(entry.path, list)
  }

  function commitMany(changes: readonly { path: string; next: DocumentFile; base?: DocumentFile }[], label: string): void {
    const group: HistoryEntry[] = []
    const writes: { path: string; text: string; seq: number; entry: HistoryEntry | null }[] = []
    for (const c of changes) {
      const kind = kindOf(c.path)
      if (!kind) continue
      const text = serializeDocument(kind, c.next)
      const before = c.base ? serializeDocument(kind, c.base) : readyText(c.path)
      if (before === text) continue
      const entry: HistoryEntry | null = before === null ? null : { path: c.path, label, before, after: text }
      if (entry) group.push(entry)
      writes.push({ path: c.path, text, seq: (commitSeq.get(c.path) ?? 0) + 1, entry })
    }
    if (writes.length === 0) return
    // The history entry goes in synchronously, before any await: an undo fired between the PUT and
    // the push would otherwise pop the previous entry.
    if (group.length > 0) {
      history.push(group.length === 1 ? group[0]! : group)
      for (const e of group) trackEntry(e)
    }
    const savedErrors = { ...saveErrors }
    for (const w of writes) {
      commitSeq.set(w.path, w.seq)
      const cur = find(w.path)
      if (cur) {
        const next = changes.find((c) => c.path === w.path)!.next
        patchDoc(w.path, { state: { status: 'ready', file: next, text: w.text } })
      }
      remember(w.path, [w.text], w.seq)
      delete savedErrors[w.path]
    }
    saveErrors = savedErrors
    for (const w of writes) put(w.path, w.text, w.seq, w.entry ? [w.entry] : [])
    emit()
  }

  // --- undo and redo ---------------------------------------------------------------------------

  function applied(result: Extract<HistoryResult, { status: 'applied' }>, dir: 'undo' | 'redo'): void {
    for (const entry of result.entries) {
      const text = dir === 'undo' ? entry.before : entry.after
      const kind = kindOf(entry.path)
      commitSeq.set(entry.path, (commitSeq.get(entry.path) ?? 0) + 1)
      remember(entry.path, [text], commitSeq.get(entry.path)!)
      if (kind && find(entry.path)) patchDoc(entry.path, { state: parseDocumentText(kind, entry.path, text) })
      if (find(entry.path)) bumpExternal(entry.path)
    }
    emit()
  }

  async function run(dir: 'undo' | 'redo'): Promise<void> {
    // Disk must hold what the entry expects: let every write in flight land first.
    while (pendingPuts.size > 0) await Promise.allSettled([...pendingPuts])
    let result: HistoryResult
    try {
      result = await (dir === 'undo' ? history.undo() : history.redo())
    } catch {
      setNotice(`${dir === 'undo' ? 'Undo' : 'Redo'} failed: could not write the file`)
      return
    }
    if (result.status === 'skipped') {
      // A skipped step is never silent.
      setNotice(`${dir === 'undo' ? 'Undo' : 'Redo'} skipped: ${basename(result.entry.path)} changed outside Zee Tool`)
    } else if (result.status === 'applied') applied(result, dir)
  }

  // --- watcher ---------------------------------------------------------------------------------

  async function refreshIndex(): Promise<void> {
    try {
      const next = await io.fetchIndex()
      if (disposed) return
      index = next
      connection = 'connected'
    } catch {
      if (disposed) return
      connection = 'disconnected'
    }
    emit()
  }

  function closeDoc(path: string): void {
    if (!find(path)) return
    const nextActive = activeAfterClose(documents, activePath, path)
    documents = documents.filter((d) => d.path !== path)
    activePath = nextActive
    lastSaved.delete(path)
    liveEntries.delete(path)
    gestures.delete(path)
    emit()
  }

  function onEvent(event: WorkspaceEvent): void {
    if (disposed) return
    workspaceEvents++
    void refreshIndex()
    if (event.type === 'object-changed' || event.type === 'object-removed') objectEvents++
    if (event.type === 'model-changed') modelEvents++
    if (event.type === 'object-removed' || event.type === 'scene-removed') {
      closeDoc(event.path)
      return
    }
    if (event.type === 'object-changed' || event.type === 'scene-changed') {
      if (find(event.path)) {
        bumpExternal(event.path)
        if (!gestures.has(event.path)) void loadFromDisk(event.path)
      }
    }
    emit()
  }

  const unsubscribeWorkspace = io.subscribe(onEvent)
  void refreshIndex()

  // --- public API ------------------------------------------------------------------------------

  const session: ZeeSession = {
    getSnapshot,
    subscribe(cb) {
      listeners.add(cb)
      return () => void listeners.delete(cb)
    },
    open(path) {
      if (find(path)) {
        activePath = path
        emit()
        return
      }
      const kind = kindOf(path) as DocumentKind | null
      if (!kind) return
      documents = [...documents, { path, kind, state: { status: 'loading' }, projection: 'perspective' }]
      activePath = path
      emit()
      void load(path)
    },
    activate(path) {
      if (path !== HOME_PATH && !find(path)) return
      activePath = path
      emit()
    },
    close: closeDoc,
    setProjection(path, projection) {
      patchDoc(path, { projection })
      emit()
    },
    commit(path, next, label, base) {
      commitMany([{ path, next, base }], label)
    },
    commitGroup(changes, label) {
      commitMany(changes, label)
    },
    async reload(path, pending, label) {
      const kind = kindOf(path)
      if (!kind) return
      let disk: string | null
      try {
        disk = await io.fetchText(path)
      } catch {
        return
      }
      if (disposed || disk === null || !find(path)) return
      if (disk === readyText(path) || isOurs(path, disk)) {
        // Disk holds what we hold or saved (the watcher's echo): the gesture's result goes on top.
        if (!pending) return
        const state = parseDocumentText(kind, path, disk)
        if (state.status !== 'ready') return
        if (serializeDocument(kind, pending) !== disk) commitMany([{ path, next: pending, base: state.file }], label)
        return
      }
      patchDoc(path, { state: parseDocumentText(kind, path, disk) }) // disk wins: no PUT
      commitSeq.set(path, (commitSeq.get(path) ?? 0) + 1)
      emit()
    },
    gestureStart(path) {
      gestures.set(path, (gestures.get(path) ?? 0) + 1)
    },
    gestureEnd(path) {
      const n = (gestures.get(path) ?? 0) - 1
      if (n > 0) gestures.set(path, n)
      else gestures.delete(path)
    },
    undo: () => run('undo'),
    redo: () => run('redo'),
    history,
    dispose() {
      disposed = true
      unsubscribeWorkspace()
      io.clearTimeout(noticeTimer)
      listeners.clear()
    },
  }
  return session
}
