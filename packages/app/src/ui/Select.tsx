import type { ReactNode } from 'react'
import { Select as BaseSelect } from '@base-ui/react/select'
import { IconCheck, IconChevronUpDown } from './icons'
import { ITEM_CLASS, POPUP_CLASS } from './popup'
import { cx, usePortalContainer } from './theme'

export interface SelectOption<T extends string> {
  value: T
  label: string
  icon?: ReactNode
  disabled?: boolean
}

export interface SelectProps<T extends string> {
  /** Accessible name (the row label usually). */
  label: string
  options: readonly SelectOption<T>[]
  value: T
  onChange(v: NoInfer<T>): void
  disabled?: boolean
  /** `md` = 32 px bordered field (inspector); `sm` = 28 px (overlay pills, toolbars). */
  size?: 'sm' | 'md'
  /** Borderless trigger for use inside an OverlayPill. */
  quiet?: boolean
  error?: boolean
  testId?: string
  className?: string
}

/** Bordered select field with a chevron; the list opens over the field and keeps the choice aligned. */
export function Select<T extends string>({ label, options, value, onChange, disabled, size = 'md', quiet = false, error, testId, className }: SelectProps<T>) {
  const container = usePortalContainer()
  return (
    <BaseSelect.Root items={options.map((o) => ({ value: o.value, label: o.label }))} value={value} onValueChange={(v) => v != null && onChange(v as T)} disabled={disabled}>
      <BaseSelect.Trigger
        data-testid={testId}
        aria-label={label}
        aria-invalid={error || undefined}
        className={cx(
          'flex min-w-0 items-center justify-between gap-2 rounded-control pr-2 pl-3 text-body text-fg select-none zee-focus zee-transition',
          size === 'md' ? 'h-8' : 'h-7 rounded-inner pl-2.5',
          quiet ? 'hover:bg-hover data-popup-open:bg-hover' : 'border border-line bg-card shadow-xs hover:border-line-strong data-popup-open:border-line-strong',
          'aria-invalid:border-danger data-disabled:pointer-events-none data-disabled:opacity-50',
          className,
        )}
      >
        <BaseSelect.Value className="truncate" />
        <BaseSelect.Icon className="flex text-fg-subtle">
          <IconChevronUpDown size={14} />
        </BaseSelect.Icon>
      </BaseSelect.Trigger>
      <BaseSelect.Portal container={container}>
        <BaseSelect.Positioner sideOffset={4} className="z-50 outline-none select-none">
          <BaseSelect.Popup className={cx(POPUP_CLASS, 'min-w-(--anchor-width) p-1')}>
            <BaseSelect.List className="max-h-(--available-height) overflow-y-auto">
              {options.map((o) => (
                <BaseSelect.Item key={o.value} value={o.value} disabled={o.disabled} className={cx(ITEM_CLASS, 'pr-8 relative')}>
                  {o.icon}
                  <BaseSelect.ItemText className="truncate">{o.label}</BaseSelect.ItemText>
                  <BaseSelect.ItemIndicator className="absolute right-2 flex text-fg">
                    <IconCheck size={14} />
                  </BaseSelect.ItemIndicator>
                </BaseSelect.Item>
              ))}
            </BaseSelect.List>
          </BaseSelect.Popup>
        </BaseSelect.Positioner>
      </BaseSelect.Portal>
    </BaseSelect.Root>
  )
}
