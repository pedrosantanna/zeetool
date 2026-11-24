import { Switch as BaseSwitch } from '@base-ui/react/switch'
import { cx } from './theme'

export interface SwitchProps {
  /** Accessible name (the row label usually). */
  label: string
  checked: boolean
  onChange(checked: boolean): void
  disabled?: boolean
  id?: string
  testId?: string
  className?: string
}

/** Small iOS-like toggle: near-black track when on, white knob. Space/Enter toggles. */
export function Switch({ label, checked, onChange, disabled, id, testId, className }: SwitchProps) {
  return (
    <BaseSwitch.Root
      id={id}
      data-testid={testId}
      aria-label={label}
      checked={checked}
      disabled={disabled}
      onCheckedChange={(c) => onChange(c)}
      className={cx(
        'relative inline-flex h-5 w-9 shrink-0 items-center rounded-pill bg-line-strong p-0.5 zee-focus zee-transition hover:bg-fg-subtle/70',
        'data-checked:bg-primary data-checked:hover:bg-primary-hover data-disabled:pointer-events-none data-disabled:opacity-45',
        className,
      )}
    >
      <BaseSwitch.Thumb className="size-4 rounded-pill bg-white shadow-[0_1px_2px_rgb(0_0_0/0.2)] transition-transform duration-150 ease-zee data-checked:translate-x-4 data-checked:bg-primary-fg" />
    </BaseSwitch.Root>
  )
}
