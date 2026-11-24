import { useEffect, useState } from 'react'
import type { Backend, FrameStats } from '@zee-tool/engine/stage'
import { cx } from '../ui'

export interface FpsChipProps {
  /** Anything with the Stage's `stats` and `backend` (structural, so it is testable without a Stage). */
  source: { stats: Pick<FrameStats, 'fps' | 'frameMs'>; backend: Backend }
  className?: string
}

const REFRESH_MS = 250 // 4× per second

/** Frame rate, frame time and backend, re-read 4× per second. The dot turns amber under 30 fps, red under 15. */
export function FpsChip({ source, className }: FpsChipProps) {
  const [, setTick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), REFRESH_MS)
    return () => clearInterval(id)
  }, [])
  const { fps, frameMs } = source.stats
  const tone = fps === 0 ? 'bg-fg-subtle' : fps < 15 ? 'bg-danger' : fps < 30 ? 'bg-warning' : 'bg-success'
  return (
    <span
      data-testid="status-badge"
      aria-live="off"
      title="Frame rate · frame time · renderer backend"
      className={cx('inline-flex h-7 items-center gap-1.5 px-2 text-label whitespace-nowrap text-fg-muted zee-numeric', className)}
    >
      <span aria-hidden className={cx('size-1.5 shrink-0 rounded-pill', tone)} />
      <span className="text-fg">{`${Math.round(fps)} fps`}</span>
      <span className="text-fg-subtle">{` · ${frameMs.toFixed(1)} ms · ${source.backend}`}</span>
    </span>
  )
}
