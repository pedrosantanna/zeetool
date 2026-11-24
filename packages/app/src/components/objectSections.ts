import { useEffect, useRef, useState } from 'react'
import type { ObjectFile } from '@zee-tool/engine'
import { useGesture } from '../state/gesture'

/** Props of the object drawer sections that edit the file (Character, Animation, Deformers). */
export interface ObjectSectionProps {
  /** Committed file (what is on disk, as far as the app knows). */
  file: ObjectFile
  /** Counter the app bumps on every `object-changed` event for this object's path. */
  externalChange: number
  /** A discrete edit or the end of a gesture: saves the file and records `label` in the undo history. */
  onCommit(next: ObjectFile, label: string): void
  /** End of a gesture after `externalChange` moved: the app re-reads the file (disk wins). */
  onReload(pending: ObjectFile, label: string): void
  /** Live preview during a gesture: straight to the Stage (`setObject`), not saved. */
  onLive(next: ObjectFile): void
  /** Tells the app a gesture started or ended, so it can hold back re-fetches while one is active. */
  onGestureChange?(active: boolean): void
}

export interface Throttle<T> {
  /** Queues `v`; the latest queued value is emitted when the window ends. */
  push(v: T): void
  /** Emits the pending value now, if any. */
  flush(): void
  /** Drops the pending value. */
  cancel(): void
}

/** Trailing throttle: at most one call per `ms`, always with the latest value. `ms <= 0` emits synchronously. */
export function createTrailingThrottle<T>(fn: (v: T) => void, ms: number): Throttle<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  let pending: { v: T } | null = null
  const emit = () => {
    timer = undefined
    const p = pending
    pending = null
    if (p) fn(p.v)
  }
  return {
    push(v) {
      if (ms <= 0) {
        fn(v)
        return
      }
      pending = { v }
      timer ??= setTimeout(emit, ms)
    },
    flush() {
      clearTimeout(timer)
      emit()
    },
    cancel() {
      clearTimeout(timer)
      timer = undefined
      pending = null
    },
  }
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

export interface ObjectSlice<K extends keyof ObjectFile> {
  /** The slice as shown: the gesture's live value, else the file's. */
  shown: ObjectFile[K]
  /** Live edit (starts a gesture if none is active); `patch` builds on the gesture's current value. */
  update(patch: (base: ObjectFile[K]) => ObjectFile[K]): void
  /** Ends the active gesture: commit (when changed), or cancel back to the start value. */
  end(mode: 'commit' | 'cancel'): void
  /** Discrete edit: ends any gesture, then commits `patch(current)` once when it changed. */
  commit(patch: (base: ObjectFile[K]) => ObjectFile[K], label?: string): void
}

/**
 * One gesture over a slice of the object file: live values go to `onLive` (throttled by `throttleMs`),
 * the end commits once with `label`. When a gesture ends without a commit (cancel, no change, or a
 * reload), the Stage is put back on the committed file, since the Viewport only reloads on file changes.
 */
export function useObjectSlice<K extends keyof ObjectFile>(
  props: ObjectSectionProps,
  key: K,
  label: string,
  throttleMs = 0,
): ObjectSlice<K> {
  const latest = useRef(props)
  latest.current = props
  const [throttle] = useState(() =>
    createTrailingThrottle<ObjectFile[K]>((v) => latest.current.onLive({ ...latest.current.file, [key]: v }), throttleMs),
  )
  useEffect(() => () => throttle.cancel(), [throttle])
  /** A live value went out during the active gesture. */
  const emitted = useRef(false)
  const committed = useRef(false)

  const gesture = useGesture<ObjectFile[K]>({
    value: props.file[key],
    externalChange: props.externalChange,
    onChange: (v) => {
      emitted.current = true
      throttle.push(v)
    },
    onCommit: (v) => {
      committed.current = true
      latest.current.onCommit({ ...latest.current.file, [key]: v }, label)
    },
    onReload: (v) => latest.current.onReload({ ...latest.current.file, [key]: v }, label),
    onGestureChange: (active) => latest.current.onGestureChange?.(active),
    equals: same,
  })

  const end = (mode: 'commit' | 'cancel') => {
    const hadLive = emitted.current
    emitted.current = false
    committed.current = false
    gesture.end(mode)
    throttle.cancel()
    if (hadLive && !committed.current) latest.current.onLive(latest.current.file)
  }

  return {
    shown: gesture.live ?? props.file[key],
    update: (patch) => gesture.update(patch(gesture.current())),
    end,
    commit: (patch, commitLabel = label) => {
      const base = gesture.current()
      end('commit')
      const next = patch(base)
      const file = latest.current.file
      if (same(next, file[key])) return
      latest.current.onCommit({ ...file, [key]: next }, commitLabel)
    },
  }
}
