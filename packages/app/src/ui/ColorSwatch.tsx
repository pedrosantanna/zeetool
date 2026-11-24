import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { Popover } from '@base-ui/react/popover'
import { CURATED_COLORS, isLight, normalizeHex, pushRecentColor, readRecentColors } from './color'
import { IconCheck } from './icons'
import { POPUP_CLASS } from './popup'
import { onRadioGroupKeyDown } from './roving'
import { cx, usePortalContainer } from './theme'

export interface ColorSwatchProps {
  /** Accessible name ("Color", "Skin"). */
  label: string
  /** `#rrggbb`. */
  value: string
  /** Live changes (while the native picker moves). */
  onChange(hex: string): void
  /**
   * Once per gesture with the final `#rrggbb`: a palette pick, a valid hex on Enter/blur, the native
   * picker closing. An invalid hex never commits.
   */
  onCommit?(hex: string): void
  disabled?: boolean
  /** Show the hex next to the swatch (trigger becomes a pill). */
  showValue?: boolean
  size?: 'sm' | 'md'
  testId?: string
}

/** Round swatch that opens a small popover: curated palette, recent colours, hex field, system picker. */
export function ColorSwatch({ label, value, onChange, onCommit, disabled = false, showValue = false, size = 'md', testId }: ColorSwatchProps) {
  const container = usePortalContainer()
  const [open, setOpen] = useState(false)
  const [recent, setRecent] = useState<string[]>(() => readRecentColors())
  const hex = normalizeHex(value) ?? '#000000'

  const commit = (next: string) => {
    onChange(next)
    onCommit?.(next)
    setRecent(pushRecentColor(next))
  }

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        data-testid={testId}
        disabled={disabled}
        aria-label={`${label}: ${hex}`}
        className={cx(
          'group/sw inline-flex shrink-0 items-center gap-2 rounded-pill select-none zee-focus zee-transition disabled:pointer-events-none disabled:opacity-45',
          showValue && 'h-8 border border-line bg-card pr-3 pl-1 shadow-xs hover:border-line-strong data-popup-open:border-line-strong',
        )}
      >
        <Dot color={hex} size={size === 'sm' ? 20 : 24} className="group-hover/sw:scale-105 group-data-popup-open/sw:scale-105" />
        {showValue && <span className="font-mono text-label text-fg uppercase zee-numeric">{hex.slice(1)}</span>}
      </Popover.Trigger>
      <Popover.Portal container={container}>
        <Popover.Positioner side="bottom" align="end" sideOffset={6} className="z-50">
          <Popover.Popup aria-label={`${label} colour`} className={cx(POPUP_CLASS, 'w-[236px] p-3')}>
            <ColorPicker label={label} hex={hex} recent={recent} onChange={onChange} onCommit={commit} />
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}

/** Popover body, exported for tests and for embedding inline. */
export function ColorPicker({
  label,
  hex,
  recent,
  onChange,
  onCommit,
}: {
  label: string
  hex: string
  recent: readonly string[]
  onChange(hex: string): void
  onCommit(hex: string): void
}) {
  const id = useId()
  const [draft, setDraft] = useState<string | null>(null)
  const native = useRef<HTMLInputElement>(null)
  const latest = useRef(onCommit)
  latest.current = onCommit
  /** Last colour the native picker reported (the controlled input may lag a render behind). */
  const picked = useRef<string | null>(null)
  const invalid = draft !== null && normalizeHex(draft) === null

  // React's onChange fires on every `input`; the native `change` fires once when the picker closes.
  useEffect(() => {
    const el = native.current
    if (!el) return
    const onNativeChange = () => {
      const v = picked.current ?? el.value.toLowerCase()
      picked.current = null
      latest.current(v)
    }
    el.addEventListener('change', onNativeChange)
    return () => el.removeEventListener('change', onNativeChange)
  }, [])

  const applyDraft = () => {
    if (draft === null) return true
    const n = normalizeHex(draft)
    if (n === null) return false
    setDraft(null)
    if (n !== hex) onCommit(n)
    return true
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      applyDraft()
    } else if (e.key === 'Escape' && draft !== null) {
      e.preventDefault()
      e.stopPropagation()
      setDraft(null)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <SwatchGrid label={`${label} palette`} colors={CURATED_COLORS} value={hex} onPick={onCommit} />
      {recent.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <span className="text-caption text-fg-muted">Recent</span>
          <SwatchGrid label={`Recent ${label.toLowerCase()} colours`} colors={recent} value={hex} onPick={onCommit} />
        </div>
      )}
      <div className="flex items-start gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div
            data-invalid={invalid || undefined}
            className="flex h-8 items-center rounded-control border border-line bg-card pl-2.5 shadow-xs focus-within:border-ring data-invalid:border-danger"
          >
            <span className="text-label text-fg-subtle">#</span>
            <input
              aria-label={`${label} hex`}
              aria-invalid={invalid || undefined}
              aria-describedby={invalid ? `${id}-err` : undefined}
              autoComplete="off"
              spellCheck={false}
              maxLength={7}
              value={draft ?? hex.slice(1)}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={onKeyDown}
              onBlur={() => {
                if (!applyDraft()) setDraft(null)
              }}
              className="h-full min-w-0 flex-1 bg-transparent px-1 font-mono text-label text-fg uppercase outline-none zee-numeric"
            />
          </div>
        </div>
        <label
          title="System colour picker"
          className="relative grid size-8 shrink-0 place-items-center rounded-control border border-line bg-card shadow-xs zee-transition hover:border-line-strong has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring"
        >
          <span aria-hidden className="size-4 rounded-pill" style={{ background: 'conic-gradient(#ef4444, #f59e0b, #22c55e, #3b82f6, #a855f7, #ef4444)' }} />
          <input
            ref={native}
            type="color"
            aria-label={`${label}: system colour picker`}
            value={hex}
            onChange={(e) => {
              picked.current = e.target.value.toLowerCase()
              onChange(picked.current)
            }}
            className="absolute inset-0 cursor-pointer opacity-0"
          />
        </label>
      </div>
      {invalid && (
        <span id={`${id}-err`} className="-mt-1.5 text-caption text-danger">
          Use 3 or 6 hex digits, like 4f7cff
        </span>
      )}
    </div>
  )
}

function SwatchGrid({ label, colors, value, onPick }: { label: string; colors: readonly string[]; value: string; onPick(hex: string): void }) {
  const stop = colors.includes(value) ? value : colors[0]
  return (
    <div role="radiogroup" aria-label={label} onKeyDown={(e) => onRadioGroupKeyDown(e)} className="grid grid-cols-8 gap-1.5">
      {colors.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={c === value}
          aria-label={c}
          tabIndex={c === stop ? 0 : -1}
          onClick={() => onPick(c)}
          className="grid place-items-center rounded-pill zee-focus"
        >
          <Dot color={c} size={20} selected={c === value} />
        </button>
      ))}
    </div>
  )
}

/** The round colour dot; a hairline keeps white visible on white, a check marks the selection. */
export function Dot({ color, size, selected = false, className }: { color: string; size: number; selected?: boolean; className?: string }) {
  return (
    <span
      aria-hidden
      className={cx('relative grid shrink-0 place-items-center rounded-pill transition-transform duration-120 ease-zee', className)}
      style={{ width: size, height: size, background: color, boxShadow: 'inset 0 0 0 1px rgb(9 9 11 / 0.12)' }}
    >
      {selected && <IconCheck size={Math.round(size * 0.6)} strokeWidth={2} className={isLight(color) ? 'text-zinc-900' : 'text-white'} />}
    </span>
  )
}
