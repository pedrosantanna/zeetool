import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { onRadioGroupKeyDown, tabStopOf } from './roving'
import { cx } from './theme'

const CHIP =
  'inline-flex h-7 shrink-0 items-center gap-1.5 rounded-pill border px-3 text-label font-medium whitespace-nowrap select-none zee-focus zee-transition disabled:pointer-events-none disabled:opacity-50 [&>svg]:-ml-0.5 [&>svg]:shrink-0'
const CHIP_OFF = 'border-line bg-card text-fg-muted hover:border-line-strong hover:text-fg active:bg-field'
const CHIP_ON = 'border-primary bg-primary text-primary-fg'

export interface ChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Toggle chip (`aria-pressed`); omit for an action chip. */
  selected?: boolean
  icon?: ReactNode
  /** Small count after the label ("Scenes 3"). */
  count?: number
}

/** Pill-shaped toggle or filter. */
export const Chip = forwardRef<HTMLButtonElement, ChipProps>(function Chip(
  { selected, icon, count, className, children, type = 'button', ...rest },
  ref,
) {
  return (
    <button ref={ref} type={type} aria-pressed={selected} className={cx(CHIP, selected ? CHIP_ON : CHIP_OFF, className)} {...rest}>
      {icon}
      {children}
      {count !== undefined && <span className={cx('zee-numeric', selected ? 'text-primary-fg/60' : 'text-fg-subtle')}>{count}</span>}
    </button>
  )
})

export interface ChipOption<T extends string> {
  value: T
  label: string
  icon?: ReactNode
  count?: number
  disabled?: boolean
}

export interface ChipGroupProps<T extends string> {
  label: string
  options: readonly ChipOption<T>[]
  value: T
  onChange(v: NoInfer<T>): void
  disabled?: boolean
  className?: string
}

/** Single-choice chips (filters, environment, background): a radio group with arrow keys. */
export function ChipGroup<T extends string>({ label, options, value, onChange, disabled = false, className }: ChipGroupProps<T>) {
  const tabStop = tabStopOf(options, value)
  return (
    <div
      role="radiogroup"
      aria-label={label}
      aria-disabled={disabled || undefined}
      onKeyDown={(e) => !disabled && onRadioGroupKeyDown(e)}
      className={cx('flex flex-wrap gap-1.5', className)}
    >
      {options.map((o) => {
        const selected = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled || o.disabled}
            tabIndex={o.value === tabStop ? 0 : -1}
            onClick={() => !selected && onChange(o.value)}
            className={cx(CHIP, selected ? CHIP_ON : CHIP_OFF)}
          >
            {o.icon}
            {o.label}
            {o.count !== undefined && <span className={cx('zee-numeric', selected ? 'text-primary-fg/60' : 'text-fg-subtle')}>{o.count}</span>}
          </button>
        )
      })}
    </div>
  )
}
