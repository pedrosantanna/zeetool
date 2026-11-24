import { useState, type ReactNode } from 'react'
import { IconWarning } from './icons'
import { onRadioGroupKeyDown, tabStopOf } from './roving'
import { cx } from './theme'

export interface CardOption<T extends string> {
  value: T
  label: string
  /** Image URL, or any node (a live preview, an icon). */
  preview?: string | ReactNode
  /** Small pill on the preview's corner ("New", "2"). */
  badge?: ReactNode
  /** Second line under the label. */
  description?: string
  disabled?: boolean
  /** The preview failed or the option is broken: shown with a warning, still selectable. */
  error?: string
  testId?: string
}

export interface CardProps {
  label: string
  preview?: string | ReactNode
  badge?: ReactNode
  description?: string
  selected?: boolean
  disabled?: boolean
  error?: string
  /** `radio` inside a CardGrid; `button` for a stand-alone tile (Home gallery). */
  role?: 'radio' | 'button'
  tabIndex?: number
  testId?: string
  onClick?(): void
  className?: string
}

/** Visual tile: preview on top, label under it, selection as a 2 px ring around the preview. */
export function Card({ label, preview, badge, description, selected = false, disabled = false, error, role = 'button', tabIndex, testId, onClick, className }: CardProps) {
  return (
    <button
      type="button"
      data-testid={testId}
      role={role === 'radio' ? 'radio' : undefined}
      aria-checked={role === 'radio' ? selected : undefined}
      aria-pressed={role === 'button' && selected ? true : undefined}
      aria-invalid={error ? true : undefined}
      aria-description={error}
      disabled={disabled}
      tabIndex={tabIndex}
      onClick={onClick}
      title={error}
      data-selected={selected || undefined}
      className={cx(
        'group/card flex min-w-0 flex-col gap-1.5 rounded-card p-1 text-left select-none zee-focus zee-transition',
        'disabled:pointer-events-none disabled:opacity-45',
        className,
      )}
    >
      <span
        className={cx(
          'relative grid aspect-square w-full place-items-center overflow-hidden rounded-control bg-field text-fg-subtle zee-transition',
          'ring-1 ring-line ring-inset group-hover/card:ring-line-strong group-active/card:scale-[0.98]',
          selected && 'ring-2 ring-primary group-hover/card:ring-primary',
          error && 'ring-1 ring-danger/60 group-hover/card:ring-danger',
        )}
      >
        <Preview preview={preview} label={label} />
        {error && (
          <span className="absolute inset-0 grid place-items-center bg-danger-soft/80 text-danger">
            <IconWarning size={20} />
          </span>
        )}
        {badge != null && (
          <span className="absolute top-1.5 right-1.5 rounded-pill border border-line bg-card px-1.5 text-caption leading-4 font-medium text-fg shadow-xs zee-numeric">
            {badge}
          </span>
        )}
      </span>
      <span className="flex min-w-0 flex-col px-0.5">
        <span className={cx('truncate text-label font-medium', selected ? 'text-fg' : 'text-fg-muted group-hover/card:text-fg')}>{label}</span>
        {description && <span className="truncate text-caption text-fg-subtle">{description}</span>}
      </span>
    </button>
  )
}

function Preview({ preview, label }: { preview: CardProps['preview']; label: string }) {
  const [broken, setBroken] = useState(false)
  if (typeof preview === 'string') {
    if (broken) return <span className="text-caption">{label.slice(0, 1)}</span>
    return <img src={preview} alt="" draggable={false} onError={() => setBroken(true)} className="size-full object-cover" />
  }
  return <>{preview ?? <span className="text-title font-medium">{label.slice(0, 1)}</span>}</>
}

export interface CardGridProps<T extends string> {
  /** Accessible name of the group ("Style", "Motion"). */
  label: string
  options: readonly CardOption<T>[]
  value: T | null
  onChange(v: NoInfer<T>): void
  /** Minimum tile width in px (the grid fits as many columns as it can). Default 76. */
  minTileWidth?: number
  disabled?: boolean
  className?: string
}

/** Selectable cards as a radio group: arrows move and select (Up/Down by row), Home/End. */
export function CardGrid<T extends string>({ label, options, value, onChange, minTileWidth = 76, disabled = false, className }: CardGridProps<T>) {
  const tabStop = tabStopOf(options, value)
  return (
    <div
      role="radiogroup"
      aria-label={label}
      aria-disabled={disabled || undefined}
      onKeyDown={(e) => !disabled && onRadioGroupKeyDown(e, { grid: true })}
      className={cx('-m-1 grid gap-1', className)}
      style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${minTileWidth}px, 1fr))` }}
    >
      {options.map((o) => (
        <Card
          key={o.value}
          role="radio"
          label={o.label}
          preview={o.preview}
          badge={o.badge}
          description={o.description}
          error={o.error}
          testId={o.testId}
          selected={o.value === value}
          disabled={disabled || o.disabled}
          tabIndex={o.value === tabStop ? 0 : -1}
          onClick={() => o.value !== value && onChange(o.value)}
        />
      ))}
    </div>
  )
}
