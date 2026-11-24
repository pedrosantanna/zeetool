export interface HistoryEntry {
  path: string
  label: string
  before: string
  after: string
}

export interface HistoryIO {
  read(path: string): Promise<string | null>
  write(path: string, text: string): Promise<void>
}

export type HistoryResult =
  | { status: 'applied'; entry: HistoryEntry }
  | { status: 'skipped'; entry: HistoryEntry; reason: 'changed-on-disk' | 'missing' }
  | { status: 'empty' }

/**
 * Undo/redo over file text. Each entry holds the serialized file before and after an edit; an entry is
 * only applied when the file on disk still equals the text the entry expects, so an outside edit
 * (an agent, a text editor) is never overwritten.
 */
export class History {
  private undoStack: HistoryEntry[] = []
  private redoStack: HistoryEntry[] = []
  private listeners = new Set<() => void>()
  private version = 0

  constructor(
    private readonly io: HistoryIO,
    private readonly limit = 100,
  ) {}

  push(entry: HistoryEntry): void {
    if (entry.before === entry.after) return
    this.undoStack.push(entry)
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
    return this.undoStack[this.undoStack.length - 1]
  }

  get nextRedo(): HistoryEntry | undefined {
    return this.redoStack[this.redoStack.length - 1]
  }

  /** Changes on every mutation; a stable snapshot for `useSyncExternalStore`. */
  getVersion = (): number => this.version

  subscribe = (cb: () => void): (() => void) => {
    this.listeners.add(cb)
    return () => void this.listeners.delete(cb)
  }

  private async step(
    from: HistoryEntry[],
    to: HistoryEntry[],
    expected: 'before' | 'after',
    target: 'before' | 'after',
  ): Promise<HistoryResult> {
    const entry = from.pop()
    if (!entry) return { status: 'empty' }
    let result: HistoryResult
    try {
      const disk = await this.io.read(entry.path)
      if (disk === null) result = { status: 'skipped', entry, reason: 'missing' }
      else if (disk !== entry[expected]) result = { status: 'skipped', entry, reason: 'changed-on-disk' }
      else {
        await this.io.write(entry.path, entry[target])
        to.push(entry)
        result = { status: 'applied', entry }
      }
    } catch (err) {
      from.push(entry) // I/O failure: keep the entry so the user can retry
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
