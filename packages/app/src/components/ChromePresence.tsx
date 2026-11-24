import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { cx } from '../ui'
import { lastRect, motionEase, motionMs, trackRect, type Box } from '../ui/motion'

type Phase = 'open' | 'entering' | 'exiting' | 'closed'

export interface ChromePresenceProps {
  show: boolean
  /** Animate this show/hide (an explicit toggle); false shows or hides at once (first paint, tab switches). */
  animate: boolean
  /** The window edge the chrome slides from and back to. */
  edge: 'left' | 'right' | 'top'
  /** Only on the live element: an exiting copy is not "the column" any more. */
  testId?: string
  className?: string
  style?: CSSProperties
  children: ReactNode
}

const OFFSCREEN = { left: 'translateX(-100%)', right: 'translateX(100%)', top: 'translateY(-100%)' } as const

/**
 * Shell chrome (library, inspector, top bar) that slides in and out instead of popping.
 *
 * Opening: the element takes its place in the layout at once and slides in from `edge` over the canvas
 * area (which `runLayoutMotion` holds at its old size meanwhile); its content fades in. Closing: the layout
 * drops it at once; the same element (still mounted, so no remount cost or lost state) moves to a fixed
 * layer at its last rect, slides out and fades, inert, then unmounts. Only transform and opacity animate.
 */
export function ChromePresence({ show, animate, edge, testId, className, style, children }: ChromePresenceProps) {
  const [phase, setPhase] = useState<Phase>(show ? 'open' : 'closed')
  const [shown, setShown] = useState(show)
  const exitRect = useRef<Box | null>(null)
  const ref = useRef<HTMLDivElement>(null)

  if (show !== shown) {
    setShown(show)
    if (show) setPhase(animate ? 'entering' : 'open')
    else {
      exitRect.current = ref.current ? (lastRect(ref.current) ?? null) : null
      setPhase(animate && exitRect.current && phase !== 'closed' ? 'exiting' : 'closed')
    }
  }

  const live = phase === 'open' || phase === 'entering'
  useLayoutEffect(() => {
    const el = ref.current
    if (!live || !el) return
    return trackRect(el)
  }, [live])

  useLayoutEffect(() => {
    const el = ref.current
    if (!el || (phase !== 'entering' && phase !== 'exiting') || typeof el.animate !== 'function') return
    const entering = phase === 'entering'
    const duration = motionMs(entering ? '--zee-motion-panel' : '--zee-motion-panel-exit')
    const easing = motionEase(entering ? '--zee-ease-enter' : '--zee-ease-exit')
    const off = OFFSCREEN[edge]
    const opts: KeyframeAnimationOptions = { duration, easing, fill: 'both' }
    const slide = el.animate(entering ? [{ transform: off }, { transform: 'none' }] : [{ transform: 'none' }, { transform: off }], opts)
    const content = el.firstElementChild
    const fade = content?.animate(entering ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 0 }], opts)
    let done = false
    const finish = () => {
      if (done) return
      done = true
      setPhase(entering ? 'open' : 'closed')
    }
    slide.finished.then(finish, () => {})
    const timer = setTimeout(finish, duration + 120) // background tabs throttle animations
    return () => {
      done = true
      clearTimeout(timer)
      slide.cancel()
      fade?.cancel()
    }
  }, [phase, edge])

  if (phase === 'closed') return null
  const exiting = phase === 'exiting'
  const r = exitRect.current
  return (
    <div
      ref={ref}
      data-testid={exiting ? undefined : testId}
      data-motion={phase}
      inert={exiting || undefined}
      aria-hidden={exiting || undefined}
      className={cx(exiting ? 'pointer-events-none fixed z-30 overflow-hidden bg-chrome' : 'relative z-10', className)}
      style={exiting && r ? { left: r.left, top: r.top, width: r.width, height: r.height } : style}
    >
      {children}
    </div>
  )
}
