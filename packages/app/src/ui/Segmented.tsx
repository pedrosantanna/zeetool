import type { ReactNode } from 'react'
import { onRadioGroupKeyDown, tabStopOf } from './roving'
import { cx } from './theme'

export interface SegmentedOption<T extends string> {
  value: T
  label: string
  /** Shown before the label, or alone with `iconOnly` (the label stays the accessible name). */
  icon?: ReactNode
  disabled?: boolean
}

export interface SegmentedProps<T extends string> {
  /** Accessible name of the group. */
  label: string
  options: readonly SegmentedOption<T>[]
  value: T
  onChange(v: NoInfer<T>): void
  size?: 'sm' | 'md'
  iconOnly?: boolean
  /** Stretch to the container, items share the width equally. */
  fullWidth?: boolean
  disabled?: boolean
  className?: string
}

/**
 * Segmented control: a muted track with the selected item as a white raised pill. A radio group
 * (arrows move and select, Home/End), one tab stop.
 */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  size = 'md',
  iconOnly = false,
  fullWidth = false,
  disabled = false,
  className,
}: SegmentedProps<T>) {
  const tabStop = tabStopOf(options, value)
  return (
    <div
      role="radiogroup"
      aria-label={label}
      aria-disabled={disabled || undefined}
      onKeyDown={(e) => !disabled && onRadioGroupKeyDown(e)}
      className={cx(
        'inline-flex shrink-0 items-center gap-0.5 rounded-control bg-field p-0.5',
        size === 'sm' ? 'h-7' : 'h-8',
        fullWidth && 'flex w-full',
        disabled && 'opacity-50',
        className,
      )}
    >
      {options.map((o) => {
        const selected = o.value === value
        const off = disabled || o.disabled
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={iconOnly ? o.label : undefined}
            title={iconOnly ? o.label : undefined}
            disabled={off}
            tabIndex={o.value === tabStop ? 0 : -1}
            onClick={() => !selected && onChange(o.value)}
            className={cx(
              'inline-flex h-full min-w-0 items-center justify-center gap-1.5 rounded-inner font-medium whitespace-nowrap select-none zee-focus zee-transition',
              size === 'sm' ? 'text-label' : 'text-body',
              iconOnly ? 'aspect-square px-0' : 'px-2.5',
              fullWidth && 'flex-1',
              selected
                ? 'bg-thumb text-fg shadow-[0_1px_2px_rgb(9_9_11/0.08),0_0_0_0.5px_rgb(9_9_11/0.06)]'
                : 'text-fg-muted hover:text-fg active:bg-hover',
              'disabled:pointer-events-none disabled:opacity-50',
            )}
          >
            {o.icon}
            {!iconOnly && <span className="truncate">{o.label}</span>}
          </button>
        )
      })}
    </div>
  )
}
