export interface HistoryEntry {
  path: string
  label: string
  before: string
  after: string
}

export interface HistoryIO {
  read(path: string): Promise<string | null>
  write(path: string, text: string): Promise<unknown>
}

/**
 * `entries` is the whole undo step (one file, or a group of files undone together); `entry` is
 * `entries[0]` for an applied step and the first entry whose file changed for a skipped one.
 */
export type HistoryResult =
  | { status: 'applied'; entry: HistoryEntry; entries: HistoryEntry[] }
  | { status: 'skipped'; entry: HistoryEntry; entries: HistoryEntry[]; reason: 'changed-on-disk' | 'missing' }
  | { status: 'empty' }

type Step = HistoryEntry[]

/**
 * Undo/redo over file text. Each entry holds the serialized file before and after an edit; an entry is
 * only applied when the file on disk still equals the text the entry expects, so an outside edit
 * (an agent, a text editor) is never overwritten.
 */
export class History {
  private undoStack: Step[] = []
  private redoStack: Step[] = []
  private listeners = new Set<() => void>()
  private version = 0

  constructor(
    private readonly io: HistoryIO,
    private readonly limit = 100,
  ) {}

  /** A group is one undo step over several files: applied only when every file matches, else skipped whole. */
  push(entry: HistoryEntry | HistoryEntry[]): void {
    const step = (Array.isArray(entry) ? entry : [entry]).filter((e) => e.before !== e.after)
    if (step.length === 0) return
    this.undoStack.push(step)
    while (this.undoStack.length > this.limit) this.undoStack.shift()
    this.redoStack = []
    this.emit()
  }

  undo(): Promise<HistoryResult> {
    return this.step(this.undoStack, this.redoStack, 'after', 'before')
  }

  redo(): Promise<HistoryResult> {
    return this.step(this.redoStack, this.undoStack, 'before', 'after')
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0
  }

  get nextUndo(): HistoryEntry | undefined {
    return this.undoStack[this.undoStack.length - 1]?.[0]
  }

  get nextRedo(): HistoryEntry | undefined {
    return this.redoStack[this.redoStack.length - 1]?.[0]
  }

  /** Changes on every mutation; a stable snapshot for `useSyncExternalStore`. */
  getVersion = (): number => this.version

  subscribe = (cb: () => void): (() => void) => {
    this.listeners.add(cb)
    return () => void this.listeners.delete(cb)
  }

  private async step(
    from: Step[],
    to: Step[],
    expected: 'before' | 'after',
    target: 'before' | 'after',
  ): Promise<HistoryResult> {
    const entries = from.pop()
    if (!entries) return { status: 'empty' }
    let result: HistoryResult
    try {
      let blocked: { entry: HistoryEntry; reason: 'changed-on-disk' | 'missing' } | null = null
      for (const entry of entries) {
        const disk = await this.io.read(entry.path)
        if (disk === null) blocked = { entry, reason: 'missing' }
        else if (disk !== entry[expected]) blocked = { entry, reason: 'changed-on-disk' }
        if (blocked) break
      }
      if (blocked) result = { status: 'skipped', entry: blocked.entry, entries, reason: blocked.reason }
      else {
        for (const entry of entries) await this.io.write(entry.path, entry[target])
        to.push(entries)
        result = { status: 'applied', entry: entries[0]!, entries }
      }
    } catch (err) {
      from.push(entries) // I/O failure: keep the step so the user can retry
      this.emit()
      throw err
    }
    this.emit()
    return result
  }

  private emit(): void {
    this.version++
    for (const cb of [...this.listeners]) cb()
  }
}
