import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Tooltip } from './Tooltip'
import { cx } from './theme'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
export type ButtonSize = 'sm' | 'md' | 'lg'

const BASE =
  'relative inline-flex shrink-0 items-center justify-center gap-1.5 rounded-control font-medium whitespace-nowrap select-none zee-transition zee-focus disabled:pointer-events-none disabled:opacity-40 aria-disabled:pointer-events-none aria-disabled:opacity-40 [&>svg]:shrink-0'

const VARIANT: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-primary-fg shadow-xs hover:bg-primary-hover active:bg-primary-pressed',
  secondary: 'border border-line bg-card text-fg shadow-xs hover:bg-field active:bg-field-hover',
  ghost: 'text-fg-muted hover:bg-hover hover:text-fg active:bg-pressed aria-pressed:bg-field aria-pressed:text-fg',
  danger: 'bg-danger text-white shadow-xs hover:bg-danger/90 active:bg-danger/80',
}

const SIZE: Record<ButtonSize, string> = {
  sm: 'h-6 rounded-inner px-2 text-label',
  md: 'h-7 px-3 text-body',
  lg: 'h-8 px-3.5 text-body',
}

const ICON_SIZE: Record<ButtonSize, string> = { sm: 'size-6 rounded-inner', md: 'size-7', lg: 'size-8' }

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  /** Leading icon. */
  icon?: ReactNode
  /** Trailing icon (a chevron for menu triggers). */
  trailing?: ReactNode
}

/** Text button. Primary is for the one main action in a region (Export); secondary for the rest. */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', icon, trailing, className, children, type = 'button', ...rest },
  ref,
) {
  return (
    <button ref={ref} type={type} className={cx(BASE, VARIANT[variant], SIZE[size], icon != null && 'pl-2', className)} {...rest}>
      {icon}
      {children}
      {trailing && <span className="-mr-1 text-current opacity-70">{trailing}</span>}
    </button>
  )
})

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  /** Accessible name and tooltip text. */
  label: string
  icon: ReactNode
  variant?: ButtonVariant
  size?: ButtonSize
  /** Toggle state (`aria-pressed`); omit for a plain action. */
  pressed?: boolean
  /** Shortcut shown in the tooltip. */
  shortcut?: string | string[]
  tooltipSide?: 'top' | 'bottom' | 'left' | 'right'
  /** Set false to skip the tooltip (when a visible label sits next to the button). */
  tooltip?: boolean
}

/** Square icon button with a tooltip that repeats its accessible name. */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, icon, variant = 'ghost', size = 'md', pressed, shortcut, tooltipSide, tooltip = true, className, type = 'button', ...rest },
  ref,
) {
  const button = (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      aria-pressed={pressed}
      className={cx(BASE, VARIANT[variant], ICON_SIZE[size], 'px-0', className)}
      {...rest}
    >
      {icon}
    </button>
  )
  if (!tooltip) return button
  return (
    <Tooltip content={label} shortcut={shortcut} side={tooltipSide}>
      {button}
    </Tooltip>
  )
})
