import { useRef, useState, type KeyboardEvent } from 'react'
import { Segmented } from '../../ui'
import { parseNumber, roundTo } from '../../state/gesture'
import { DURATION_MAX, DURATION_MIN, FPS_OPTIONS } from './model'

/** Seconds field: Enter or blur commits a valid value (0.1 to 600), Escape restores the current one. */
export function DurationField({ value, onCommit }: { value: number; onCommit(seconds: number): void }) {
  const [draft, setDraft] = useState<string | null>(null)
  /** Escape blurs the input; that blur must not commit the draft it just dropped. */
  const cancelling = useRef(false)
  const parsed = draft === null ? value : parseNumber(draft)
  const invalid = draft !== null && (parsed === null || parsed < DURATION_MIN || parsed > DURATION_MAX)

  const commit = (): boolean => {
    if (draft === null) return true
    if (invalid || parsed === null) return false
    setDraft(null)
    const next = roundTo(parsed, 4)
    if (next !== value) onCommit(next)
    return true
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      if (commit()) e.currentTarget.select()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      cancelling.current = true
      setDraft(null)
      e.currentTarget.blur()
      cancelling.current = false
    }
  }

  return (
    <label
      data-invalid={invalid || undefined}
      title={`Duration in seconds (${DURATION_MIN} to ${DURATION_MAX})`}
      className="flex h-7 w-24 shrink-0 items-center gap-1 rounded-control border border-transparent bg-field pl-2 hover:border-line focus-within:border-line-strong focus-within:bg-card data-[invalid]:border-danger"
    >
      <span aria-hidden className="text-caption font-medium text-fg-subtle select-none">Dur</span>
      <input
        data-testid="timeline-duration"
        aria-label="Duration"
        aria-invalid={invalid || undefined}
        inputMode="decimal"
        autoComplete="off"
        spellCheck={false}
        value={draft ?? String(value)}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={onKeyDown}
        onFocus={(e) => e.currentTarget.select()}
        onBlur={() => {
          if (cancelling.current || !commit()) setDraft(null)
        }}
        className="h-full w-full min-w-0 bg-transparent text-right text-label text-fg tabular-nums outline-none"
      />
      <span aria-hidden className="pr-2 text-label text-fg-muted select-none">s</span>
    </label>
  )
}

/** 24 / 30 / 60 segmented control. */
export function FpsToggle({ value, onChange }: { value: number; onChange(fps: (typeof FPS_OPTIONS)[number]): void }) {
  return (
    <Segmented
      label="Frames per second"
      size="sm"
      options={FPS_OPTIONS.map((fps) => ({ value: String(fps), label: String(fps) }))}
      value={String(value)}
      onChange={(v) => onChange(Number(v) as (typeof FPS_OPTIONS)[number])}
    />
  )
}
