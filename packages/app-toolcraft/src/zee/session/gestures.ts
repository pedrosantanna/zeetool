// Turns the runtime's ToolcraftControlEdit phases into Stage-live updates and one commit per
// gesture. Gesture end comes only from the E10 phases: no global pointer listeners, so a select
// popup that unmounts under the pointer can never leave a gesture open.
import type { ToolcraftControlEdit } from '@/toolcraft/runtime/react/app-shell/toolcraft-control-edit-context'
import { applyToolcraftEdit } from '../bridge/applyEdit'
import type { ToolcraftDocument, ZeeDocument } from '../bridge/types'
import { serializeDocument, type DocumentFile } from './documents'
import type { ZeeSession } from './session'

export interface GestureCoordinator {
  onControlEdit(edit: ToolcraftControlEdit): void
  /** Called by the root's first effect after a mount; edits before it are dropped (no commit on remount). */
  armed(): void
  /**
   * The host rebuilt the document after a file change that did not remount the root (an agent
   * write, undo, a commit): later edits compare against these values, not the stale ones.
   */
  update(doc: ZeeDocument, td: ToolcraftDocument): void
}

interface Run {
  key: string
  startFile: DocumentFile
  edits: Record<string, unknown>
  externalAtStart: number
  label: string
}

function labelOf(td: ToolcraftDocument, target: string): string {
  const first = String(td.leaves[target]?.[0] ?? target.split('.')[0] ?? 'Edit')
  return first.charAt(0).toUpperCase() + first.slice(1)
}

export function createGestureCoordinator(opts: {
  session: ZeeSession
  path: string
  doc: ZeeDocument
  td: ToolcraftDocument
  /** Stage only: never writes the file. */
  live(next: ZeeDocument['file']): void
}): GestureCoordinator {
  const { session, path } = opts
  let doc = opts.doc
  let td = opts.td
  let values: Record<string, unknown> = { ...td.values }
  let isArmed = false
  let run: Run | null = null

  const current = (): { file: DocumentFile; text: string | null } => {
    const d = session.getSnapshot().documents.find((x) => x.path === path)
    return d?.state.status === 'ready' ? { file: d.state.file, text: d.state.text } : { file: doc.file, text: null }
  }
  const externalNow = (): number => session.getSnapshot().externalChange[path] ?? 0

  const compute = (start: DocumentFile, edits: Record<string, unknown>): DocumentFile =>
    applyToolcraftEdit({ ...doc, file: start } as ZeeDocument, { ...td, values }, edits)

  function commitEdits(start: DocumentFile, edits: Record<string, unknown>, label: string): void {
    const next = compute(start, edits)
    const text = serializeDocument(doc.kind, next)
    const cur = current()
    const changed = text !== (cur.text ?? serializeDocument(doc.kind, start))
    if (!changed) return
    session.commit(path, next, label)
    values = { ...values, ...edits }
  }

  function finish(r: Run, last?: { target: string; value: unknown }): void {
    if (last) r.edits[last.target] = last.value
    run = null
    session.gestureEnd(path)
    const next = compute(r.startFile, r.edits)
    const changed = serializeDocument(doc.kind, next) !== serializeDocument(doc.kind, r.startFile)
    if (externalNow() !== r.externalAtStart) {
      // The file moved on disk during the gesture: disk wins, our result goes on top only if disk is our echo.
      void session.reload(path, changed ? next : null, r.label)
      return
    }
    if (changed) commitEdits(r.startFile, r.edits, r.label)
  }

  function startRun(edit: ToolcraftControlEdit): Run {
    session.gestureStart(path)
    return {
      key: edit.group ?? edit.target,
      startFile: current().file,
      edits: {},
      externalAtStart: externalNow(),
      label: labelOf(td, edit.target),
    }
  }

  return {
    armed() {
      isArmed = true
    },
    update(nextDoc, nextTd) {
      doc = nextDoc
      td = nextTd
      values = { ...nextTd.values }
    },
    onControlEdit(edit) {
      if (!isArmed) return
      const key = edit.group ?? edit.target
      if (run && run.key !== key) finish(run) // a new gesture closes the open one
      switch (edit.phase) {
        case 'live': {
          run ??= startRun(edit)
          run.edits[edit.target] = edit.value
          opts.live(compute(run.startFile, run.edits))
          return
        }
        case 'end': {
          if (run) return finish(run, { target: edit.target, value: edit.value })
          const r = startRun(edit)
          run = r
          return finish(r, { target: edit.target, value: edit.value })
        }
        case 'cancel': {
          if (!run) return
          const r = run
          run = null
          session.gestureEnd(path)
          opts.live(r.startFile) // back to the start value; nothing is written
          return
        }
        case 'discrete': {
          const start = current().file
          commitEdits(start, { [edit.target]: edit.value }, labelOf(td, edit.target))
        }
      }
    },
  }
}
