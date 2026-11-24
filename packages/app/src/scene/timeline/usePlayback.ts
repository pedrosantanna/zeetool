import { useEffect, useState } from 'react'
import type { Stage } from '@zee-tool/engine/stage'

/** The Stage's playhead (`time`, `playing`), kept current through `stage.onTime`. */
export function usePlayback(stage: Stage | null): { time: number; playing: boolean } {
  const [state, setState] = useState(() => ({ time: stage?.time ?? 0, playing: stage?.playing ?? false }))
  useEffect(() => {
    if (!stage) {
      setState({ time: 0, playing: false })
      return
    }
    setState({ time: stage.time ?? 0, playing: stage.playing ?? false })
    // Tolerates partial Stage test doubles (e.g. the scene-tab tests' fake) that have no clock.
    if (typeof stage.onTime !== 'function') return
    return stage.onTime((time, playing) => setState((s) => (s.time === time && s.playing === playing ? s : { time, playing })))
  }, [stage])
  return state
}

/** Width of an element, tracked with a ResizeObserver (`fallback` until measured, or where there is none). */
export function useElementWidth(el: HTMLElement | null, fallback: number): number {
  const [width, setWidth] = useState(0)
  useEffect(() => {
    if (!el) return
    setWidth(el.clientWidth)
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => setWidth(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [el])
  return width > 0 ? width : fallback
}
