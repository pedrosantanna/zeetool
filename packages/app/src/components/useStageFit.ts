import { useEffect, useRef } from 'react'
import type { Stage } from '@zee-tool/engine/stage'
import { layoutMotionActive, onLayoutMotion } from '../ui/motion'

/** Flat CSS colour behind the scene, if the Stage can tell (older Stages and test doubles cannot). */
function backgroundOf(stage: Stage): string | null {
  const s = stage as Partial<Pick<Stage, 'backgroundCss'>>
  return typeof s.backgroundCss === 'string' ? s.backgroundCss : null
}

const FROZEN_PROPS = ['left', 'top', 'right', 'bottom', 'width', 'height'] as const

/**
 * Keeps a Stage's drawing buffer at its host's size × `renderScale`.
 *
 * Outside a panel motion it resizes when the host's size changes (ResizeObserver) and draws a frame at
 * once, so the browser never shows a cleared canvas. During a panel motion (`ui/motion.ts`) it never
 * resizes: the canvas keeps its old CSS size and glides to the final centre with a transform, the host
 * shows the scene's flat background around it, and the Stage resizes once when the motion settles.
 */
export function useStageFit(host: HTMLDivElement | null, stage: Stage | null, renderScale: number): void {
  const scale = useRef(renderScale)
  scale.current = renderScale
  const fitRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    if (!host || !stage) return
    const canvas = host.querySelector('canvas')
    let last: { w: number; h: number; k: number; rect: DOMRect } | null = null
    let glide: Animation | null = null

    const fit = () => {
      const w = host.clientWidth
      const h = host.clientHeight
      const k = scale.current
      if (last && last.w === w && last.h === h && last.k === k) return
      stage.resize(w * k, h * k)
      last = { w, h, k, rect: host.getBoundingClientRect() }
      // A resize clears the drawing buffer; draw now rather than on the next tick (visible tabs only).
      if (w > 0 && h > 0 && typeof stage.renderFrame === 'function') {
        try {
          stage.renderFrame()
        } catch {
          // the next tick draws
        }
      }
    }
    fitRef.current = fit

    const unfreeze = () => {
      if (!canvas || !glide) return
      glide.cancel()
      glide = null
      for (const p of FROZEN_PROPS) canvas.style.removeProperty(p)
      host.style.removeProperty('background-color')
    }

    fit()
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => !layoutMotionActive() && fit())
    observer?.observe(host)
    const off = onLayoutMotion({
      begin(m) {
        if (!canvas || !last || last.w === 0 || last.h === 0 || typeof canvas.animate !== 'function') return
        unfreeze()
        const now = host.getBoundingClientRect()
        canvas.style.left = `${last.rect.left - now.left}px`
        canvas.style.top = `${last.rect.top - now.top}px`
        canvas.style.right = 'auto'
        canvas.style.bottom = 'auto'
        canvas.style.width = `${last.w}px`
        canvas.style.height = `${last.h}px`
        const bg = backgroundOf(stage)
        if (bg) host.style.backgroundColor = bg
        const dx = (m.to.left + m.to.right - m.from.left - m.from.right) / 2
        const dy = (m.to.top + m.to.bottom - m.from.top - m.from.bottom) / 2
        glide = canvas.animate([{ transform: 'none' }, { transform: `translate(${dx}px, ${dy}px)` }], {
          duration: m.duration,
          easing: m.easing,
          fill: 'forwards',
        })
      },
      settle() {
        unfreeze()
        fit()
      },
    })
    return () => {
      off()
      observer?.disconnect()
      unfreeze()
      fitRef.current = null
    }
  }, [host, stage])

  // Quality switch (draft renders at half resolution): resize at the new scale.
  useEffect(() => {
    if (!layoutMotionActive()) fitRef.current?.()
  }, [renderScale])
}
