import { useEffect, useState } from 'react'
import type { Backend, FrameStats } from '@zee-tool/engine/stage'

export interface StatusBadgeProps {
  /** Anything with the Stage's `stats` and `backend` (kept structural so it is testable without a Stage). */
  source: { stats: Pick<FrameStats, 'fps' | 'frameMs'>; backend: Backend }
}

const REFRESH_MS = 250 // 4× per second

/** Bottom-left FPS / frame time / backend readout; re-reads the rolling stats 4× per second. */
export function StatusBadge({ source }: StatusBadgeProps) {
  const [, setTick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), REFRESH_MS)
    return () => clearInterval(id)
  }, [])
  const { fps, frameMs } = source.stats
  return (
    <div
      data-testid="status-badge"
      aria-live="off"
      className="pointer-events-none absolute bottom-2 left-2 rounded-sm bg-panel/85 px-1.5 py-0.5 font-mono text-[11px] text-muted tabular-nums shadow-sm ring-1 ring-border"
    >
      {`${Math.round(fps)} fps · ${frameMs.toFixed(1)} ms · ${source.backend}`}
    </div>
  )
}
