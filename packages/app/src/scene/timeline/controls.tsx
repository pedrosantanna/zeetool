import { useRef, useState, type KeyboardEvent } from 'react'
import { FIELD_CLASS, FIELD_INPUT_CLASS } from '../../components/ParamField'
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
      className={`${FIELD_CLASS} w-[84px] shrink-0 gap-1 pl-1.5`}
    >
      <span aria-hidden className="text-[10px] font-semibold text-muted uppercase select-none">Dur</span>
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
        className={`${FIELD_INPUT_CLASS} text-right`}
      />
      <span aria-hidden className="pr-1.5 text-muted select-none">s</span>
    </label>
  )
}

/** 24 / 30 / 60 segmented control. */
export function FpsToggle({ value, onChange }: { value: number; onChange(fps: (typeof FPS_OPTIONS)[number]): void }) {
  return (
    <div role="group" aria-label="Frames per second" title="Frames per second" className="flex h-6 shrink-0 items-center gap-px rounded-sm bg-panel-raised p-px">
      {FPS_OPTIONS.map((fps) => (
        <button
          key={fps}
          type="button"
          data-testid={`timeline-fps-${fps}`}
          aria-pressed={value === fps}
          aria-label={`${fps} fps`}
          onClick={() => value !== fps && onChange(fps)}
          className="h-full rounded-[3px] px-1.5 text-muted tabular-nums outline-none hover:bg-border/60 hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent active:bg-border aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-[inset_0_0_0_1px_var(--color-border)]"
        >
          {fps}
        </button>
      ))}
      <span aria-hidden className="pr-1 pl-0.5 text-[10px] text-muted select-none">fps</span>
    </div>
  )
}
