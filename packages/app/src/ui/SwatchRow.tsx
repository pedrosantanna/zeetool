import { IconSparkles } from './icons'
import { Dot } from './ColorSwatch'
import { onRadioGroupKeyDown } from './roving'
import { cx } from './theme'

export const AUTO = 'auto' as const

export interface SwatchRowProps {
  /** Accessible name ("Outline color"). */
  label: string
  colors: readonly string[]
  /** A `#rrggbb` from `colors`, or `'auto'`. */
  value: string
  onChange(v: string): void
  /** Show the "Automatic" option first (the engine picks the colour). */
  auto?: boolean
  autoLabel?: string
  disabled?: boolean
  className?: string
}

/** A row of round swatches (plus "Automatic") as one radio group: arrows move and select. */
export function SwatchRow({ label, colors, value, onChange, auto = false, autoLabel = 'Automatic', disabled = false, className }: SwatchRowProps) {
  const values = [...(auto ? [AUTO] : []), ...colors]
  const stop = values.includes(value) ? value : values[0]
  return (
    <div
      role="radiogroup"
      aria-label={label}
      aria-disabled={disabled || undefined}
      onKeyDown={(e) => !disabled && onRadioGroupKeyDown(e)}
      className={cx('flex flex-wrap items-center gap-1.5', disabled && 'opacity-45', className)}
    >
      {auto && (
        <button
          type="button"
          role="radio"
          aria-checked={value === AUTO}
          disabled={disabled}
          tabIndex={stop === AUTO ? 0 : -1}
          onClick={() => value !== AUTO && onChange(AUTO)}
          className={cx(
            'inline-flex h-7 items-center gap-1.5 rounded-pill border px-2.5 text-label font-medium zee-focus zee-transition',
            value === AUTO ? 'border-primary bg-primary text-primary-fg' : 'border-line bg-card text-fg-muted hover:border-line-strong hover:text-fg',
          )}
        >
          <IconSparkles size={14} />
          {autoLabel}
        </button>
      )}
      {colors.map((c) => {
        const selected = c === value
        return (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={c}
            title={c}
            disabled={disabled}
            tabIndex={c === stop ? 0 : -1}
            onClick={() => !selected && onChange(c)}
            className={cx('grid size-7 place-items-center rounded-pill zee-focus zee-transition', selected ? 'ring-2 ring-primary' : 'hover:scale-110')}
          >
            <Dot color={c} size={22} />
          </button>
        )
      })}
    </div>
  )
}
