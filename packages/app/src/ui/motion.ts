/**
 * Panel motion for the app shell: the side columns, the top bar and the timeline open and close with a
 * transform + opacity slide, and the canvas area follows them without animating any layout per frame.
 *
 * How one open/close runs (`runLayoutMotion`, called from a layout effect right after React committed it):
 * 1. The layout changes once, at the start. The container that holds the canvas (`<main>`, or the canvas
 *    card for the timeline) is measured before (a ResizeObserver keeps its last rect) and after.
 * 2. Edges that moved outward (a panel closed) are revealed with a clip-path that starts at the old edge
 *    and opens to the new one, in step with the panel sliding out.
 * 3. Edges that moved inward (a panel opened) are held at their old position with negative margins while
 *    the entering panel slides over them; the margins go away when the motion settles, under the panel.
 * 4. Viewports (`useStageFit`) do not resize the WebGL/WebGPU canvas meanwhile: the canvas keeps its old
 *    pixel size and glides (transform) to where the final viewport's centre will be. The Stage resizes
 *    once, when the motion settles, and draws a frame right away.
 *
 * Reduced motion, jsdom (no `matchMedia` / `Element.animate`) or a second toggle mid-motion: no motion, the
 * layout simply changes.
 */

export interface Box {
  left: number
  top: number
  right: number
  bottom: number
  width: number
  height: number
}

export interface LayoutMotion {
  /** Canvas card before and after the change (after: without the temporary holds). */
  from: Box
  to: Box
  duration: number
  easing: string
}

interface MotionListener {
  begin(motion: LayoutMotion): void
  settle(): void
}

const FALLBACK_MS: Record<string, number> = {
  '--zee-motion-panel': 240,
  '--zee-motion-panel-exit': 200,
}
const FALLBACK_EASE = 'cubic-bezier(0.32, 0.72, 0, 1)'

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** True when the shell may animate panels: Web Animations available and motion not reduced. */
export function canAnimate(): boolean {
  return !prefersReducedMotion() && typeof Element !== 'undefined' && typeof Element.prototype.animate === 'function'
}

function token(name: string): string {
  if (typeof document === 'undefined') return ''
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}

/** A duration token from tokens.css (`--zee-motion-panel`) in ms. */
export function motionMs(name: string): number {
  const raw = token(name)
  const n = parseFloat(raw)
  if (!Number.isFinite(n)) return FALLBACK_MS[name] ?? 200
  return raw.endsWith('ms') ? n : raw.endsWith('s') ? n * 1000 : n
}

/** An easing token from tokens.css (`--zee-ease-enter`, `--zee-ease-exit`). */
export function motionEase(name: '--zee-ease-enter' | '--zee-ease-exit'): string {
  return token(name) || FALLBACK_EASE
}

function box(el: Element): Box {
  const r = el.getBoundingClientRect()
  return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }
}

// ---------------------------------------------------------------------------------------------
// Last known rects (the "before" of a motion)
// ---------------------------------------------------------------------------------------------

const rects = new WeakMap<Element, Box>()
const tracked = new Set<Element>()
let tracker: ResizeObserver | null = null

/** Remembers `el`'s rect whenever its size changes outside a motion; returns the untrack function. */
export function trackRect(el: Element): () => void {
  rects.set(el, box(el))
  tracked.add(el)
  if (typeof ResizeObserver === 'undefined') return () => rects.delete(el)
  tracker ??= new ResizeObserver((entries) => {
    if (current) return // holds and clips are temporary: keep the rect from before the motion
    for (const e of entries) rects.set(e.target, box(e.target))
  })
  tracker.observe(el)
  return () => {
    tracker?.unobserve(el)
    rects.delete(el)
    tracked.delete(el)
  }
}

export function lastRect(el: Element): Box | undefined {
  return rects.get(el)
}

// ---------------------------------------------------------------------------------------------
// The running motion
// ---------------------------------------------------------------------------------------------

const listeners = new Set<MotionListener>()
let current: { cleanup: () => void; timer: ReturnType<typeof setTimeout> } | null = null

/** Viewports subscribe to freeze their canvas on `begin` and resize it on `settle`. */
export function onLayoutMotion(listener: MotionListener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function layoutMotionActive(): boolean {
  return current !== null
}

/** Ends the running motion now: drops holds and clips, then lets the viewports fit. */
export function settleLayoutMotion(): void {
  const c = current
  if (!c) return
  current = null
  clearTimeout(c.timer)
  c.cleanup()
  for (const l of [...listeners]) l.settle()
  // The ResizeObserver skipped the motion's sizes; record where things ended up.
  for (const el of tracked) if (el.isConnected) rects.set(el, box(el))
}

const SIDES = ['top', 'right', 'bottom', 'left'] as const
type Side = (typeof SIDES)[number]
const MARGIN: Record<Side, 'marginTop' | 'marginRight' | 'marginBottom' | 'marginLeft'> = {
  top: 'marginTop',
  right: 'marginRight',
  bottom: 'marginBottom',
  left: 'marginLeft',
}

export interface RunLayoutMotionOptions {
  /** The container whose edges follow the panels (`<main>` for the side columns and top bar, the card for the timeline). */
  el: HTMLElement
  /** The canvas card inside it (the viewports' reference rect). */
  card: HTMLElement
}

/**
 * Animates the layout change React just committed (see the file comment). Returns the motion, or null when
 * nothing animated (reduced motion, no rect before, nothing moved, or another motion was running).
 */
export function runLayoutMotion({ el, card }: RunLayoutMotionOptions): LayoutMotion | null {
  if (current) {
    settleLayoutMotion()
    return null
  }
  if (!canAnimate()) return null
  const fromEl = rects.get(el)
  const fromCard = rects.get(card)
  if (!fromEl || !fromCard) return null
  const toEl = box(el)
  const toCard = box(card)
  // > 0: that edge moved inward (a panel opened there); < 0: outward (a panel closed).
  const d: Record<Side, number> = {
    top: toEl.top - fromEl.top,
    right: fromEl.right - toEl.right,
    bottom: fromEl.bottom - toEl.bottom,
    left: toEl.left - fromEl.left,
  }
  if (SIDES.every((s) => Math.abs(d[s]) < 0.5)) return null
  const opening = SIDES.some((s) => d[s] >= 0.5)
  const duration = motionMs(opening ? '--zee-motion-panel' : '--zee-motion-panel-exit')
  const easing = motionEase(opening ? '--zee-ease-enter' : '--zee-ease-exit')

  // Holds: inward edges stay where they were until the motion settles.
  const computed = getComputedStyle(el)
  const saved: Partial<Record<Side, string>> = {}
  for (const s of SIDES) {
    if (d[s] < 0.5) continue
    saved[s] = el.style[MARGIN[s]]
    el.style[MARGIN[s]] = `${(parseFloat(computed[MARGIN[s]]) || 0) - d[s]}px`
  }
  // Clip: outward edges open from the old edge to the new one.
  const inset = (s: Side) => `${Math.max(0, -d[s])}px`
  const radius = token('--zee-radius-card') || '12px'
  const clip = SIDES.some((s) => d[s] <= -0.5)
    ? el.animate(
        [
          { clipPath: `inset(${inset('top')} ${inset('right')} ${inset('bottom')} ${inset('left')} round ${radius})` },
          { clipPath: `inset(0px 0px 0px 0px round ${radius})` },
        ],
        { duration, easing },
      )
    : null

  const motion: LayoutMotion = { from: fromCard, to: toCard, duration, easing }
  current = {
    cleanup: () => {
      clip?.cancel()
      for (const s of SIDES) if (s in saved) el.style[MARGIN[s]] = saved[s]!
    },
    timer: setTimeout(settleLayoutMotion, duration),
  }
  for (const l of [...listeners]) l.begin(motion)
  return motion
}
