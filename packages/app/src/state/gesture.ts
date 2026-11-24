import { useEffect, useRef, useState, type PointerEvent } from 'react'

/**
 * Edit gestures shared by the drawer sections (Transform, Material).
 *
 * A gesture is a run of live changes ended once: Enter or blur after typing, pointer-up after a
 * scrub. Live changes go to `onChange` (the Stage); the end goes to `onCommit` (the file) when the
 * value changed, or to `onReload` instead when `externalChange` moved during the gesture (the file
 * changed on disk, so the app re-reads it). Cancel (Escape) restores the gesture's start value.
 */
export interface GestureOptions<T> {
  /** Committed value (what is on disk, as far as the app knows). */
  value: T
  /** Counter the app bumps on every `object-changed` event for this object's path. */
  externalChange: number
  onChange(v: T): void
  onCommit(v: T): void
  onReload(pending: T): void
  /** Tells the app a gesture started or ended, so it can hold back re-fetches while one is active. */
  onGestureChange?(active: boolean): void
  equals(a: T, b: T): boolean
}

export interface Gesture<T> {
  /** Starts a gesture if none is active, then applies `next` live. */
  update(next: T): void
  /** Ends the active gesture (no-op without one). */
  end(mode: 'commit' | 'cancel'): void
  /** The gesture's value while one is active, else null (re-renders on change). */
  live: T | null
  /** The latest value without waiting for a render: the gesture's value, else `value`. */
  current(): T
}

interface ActiveGesture<T> {
  start: T
  current: T
  externalAtStart: number
}

export function useGesture<T>(opts: GestureOptions<T>): Gesture<T> {
  const latest = useRef(opts)
  latest.current = opts
  const gesture = useRef<ActiveGesture<T> | null>(null)
  const [live, setLive] = useState<T | null>(null)

  // Unmounted mid-gesture (tab closed or switched): drop the gesture, but release the app's hold.
  useEffect(
    () => () => {
      if (gesture.current) latest.current.onGestureChange?.(false)
      gesture.current = null
    },
    [],
  )

  const api = useRef<Omit<Gesture<T>, 'live'> | null>(null)
  api.current ??= {
    update(next: T) {
      if (!gesture.current) {
        const p = latest.current
        gesture.current = { start: p.value, current: p.value, externalAtStart: p.externalChange }
        p.onGestureChange?.(true)
      }
      gesture.current.current = next
      setLive(next)
      latest.current.onChange(next)
    },
    end(mode: 'commit' | 'cancel') {
      const g = gesture.current
      if (!g) return
      gesture.current = null
      setLive(null)
      const p = latest.current
      p.onGestureChange?.(false)
      const external = p.externalChange !== g.externalAtStart
      if (mode === 'cancel') {
        if (external) p.onReload(g.start)
        else p.onChange(g.start)
        return
      }
      if (external) p.onReload(g.current)
      else if (!p.equals(g.current, g.start)) p.onCommit(g.current)
    },
    current() {
      return gesture.current?.current ?? latest.current.value
    },
  }
  return { ...api.current, live }
}

export interface ScrubModifiers {
  shiftKey: boolean
  altKey: boolean
}

/** Scrub step multiplier: Shift ×10, Alt ×0.1. */
export function scrubMultiplier(mods: ScrubModifiers): number {
  return (mods.shiftKey ? 10 : 1) * (mods.altKey ? 0.1 : 1)
}

export function roundTo(v: number, decimals: number): number {
  const f = 10 ** decimals
  return Math.round(v * f) / f
}

/** Accepts '1.5', '1,5', ' -2 '. Returns null for anything that is not a finite number. */
export function parseNumber(text: string): number | null {
  const t = text.trim().replace(',', '.')
  if (t === '' || t === '-' || t === '.') return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

export interface ScrubHandlers {
  onPointerDown(e: PointerEvent<HTMLElement>): void
  onPointerMove(e: PointerEvent<HTMLElement>): void
  onPointerUp(e: PointerEvent<HTMLElement>): void
  onPointerCancel(e: PointerEvent<HTMLElement>): void
  onLostPointerCapture(e: PointerEvent<HTMLElement>): void
}

interface ActiveScrub {
  pointerId: number
  lastX: number
  id: string
}

/**
 * Pointer scrub on a field's handle: a horizontal drag reports each pixel delta with the pointer's
 * modifiers, and the drag's end (pointer-up, cancel, lost capture) calls `onEnd` once.
 * `bind(id, onDelta, onStart?)` returns the handle's pointer handlers; the latest `onDelta` passed
 * for an id is the one called.
 */
export function useScrub(opts: { disabled?: boolean; onEnd(): void }): {
  scrubbing: string | null
  bind(id: string, onDelta: (dx: number, mods: ScrubModifiers) => void, onStart?: () => void): ScrubHandlers
} {
  const latest = useRef(opts)
  latest.current = opts
  const scrub = useRef<ActiveScrub | null>(null)
  const deltas = useRef(new Map<string, (dx: number, mods: ScrubModifiers) => void>())
  const [scrubbing, setScrubbing] = useState<string | null>(null)

  const onEnd = (e: PointerEvent<HTMLElement>) => {
    const s = scrub.current
    if (!s || e.pointerId !== s.pointerId) return
    scrub.current = null
    setScrubbing(null)
    latest.current.onEnd()
  }

  const bind = (id: string, onDelta: (dx: number, mods: ScrubModifiers) => void, onStart?: () => void): ScrubHandlers => {
    deltas.current.set(id, onDelta)
    return {
      onPointerDown(e) {
        if (latest.current.disabled || e.button !== 0) return
        e.preventDefault()
        // Finish a typed edit in another field before starting a drag (its blur commits it).
        const focused = document.activeElement
        if (focused instanceof HTMLElement && focused.tagName === 'INPUT') focused.blur()
        if (typeof e.currentTarget.setPointerCapture === 'function') e.currentTarget.setPointerCapture(e.pointerId)
        scrub.current = { pointerId: e.pointerId, lastX: e.clientX, id }
        onStart?.()
        setScrubbing(id)
      },
      onPointerMove(e) {
        const s = scrub.current
        if (!s || e.pointerId !== s.pointerId) return
        const dx = e.clientX - s.lastX
        if (dx === 0) return
        s.lastX = e.clientX
        deltas.current.get(s.id)?.(dx, e)
      },
      onPointerUp: onEnd,
      onPointerCancel: onEnd,
      onLostPointerCapture: onEnd,
    }
  }

  return { scrubbing, bind }
}
