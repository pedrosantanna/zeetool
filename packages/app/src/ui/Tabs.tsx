import type { ReactNode } from 'react'
import { Tabs as BaseTabs } from '@base-ui/react/tabs'
import { cx } from './theme'

export interface TabItem<T extends string> {
  value: T
  label: string
  disabled?: boolean
}

export interface TabsProps<T extends string> {
  tabs: readonly TabItem<T>[]
  value: T
  onChange(v: NoInfer<T>): void
  /** Panels by tab value; omit to render only the tab list. */
  panels?: Partial<Record<T, ReactNode>>
  /** Accessible name of the tab list. */
  label?: string
  className?: string
}

/** Text tabs with an underline under the active one (inspector top). Arrow keys move between tabs. */
export function Tabs<T extends string>({ tabs, value, onChange, panels, label, className }: TabsProps<T>) {
  return (
    <BaseTabs.Root value={value} onValueChange={(v) => onChange(v as T)} className={className}>
      <BaseTabs.List aria-label={label} className="relative flex h-10 items-stretch gap-4 border-b border-line px-4">
        {tabs.map((t) => (
          <BaseTabs.Tab
            key={t.value}
            value={t.value}
            disabled={t.disabled}
            className="relative -mb-px flex items-center rounded-inner text-body font-medium whitespace-nowrap text-fg-muted outline-none select-none zee-transition hover:text-fg focus-visible:after:absolute focus-visible:after:inset-x-[-6px] focus-visible:after:inset-y-2 focus-visible:after:rounded-inner focus-visible:after:outline-2 focus-visible:after:outline-ring data-active:text-fg data-disabled:pointer-events-none data-disabled:opacity-45"
          >
            {t.label}
          </BaseTabs.Tab>
        ))}
        <BaseTabs.Indicator className="absolute bottom-[-1px] left-0 h-0.5 w-(--active-tab-width) translate-x-(--active-tab-left) rounded-pill bg-fg transition-[translate,width] duration-180 ease-zee" />
      </BaseTabs.List>
      {panels &&
        tabs.map((t) => (
          <BaseTabs.Panel key={t.value} value={t.value} className="outline-none">
            {panels[t.value]}
          </BaseTabs.Panel>
        ))}
    </BaseTabs.Root>
  )
}
