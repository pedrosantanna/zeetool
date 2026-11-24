import { useState, type ReactNode } from 'react'
import { Collapsible } from '@base-ui/react/collapsible'
import { IconChevronRight } from './icons'
import { readPref, writePref } from './storage'
import { cx } from './theme'

export interface DisclosureProps {
  /** Trigger text ("Advanced"). */
  label: string
  /** Muted text after the label (a count, the current value). */
  summary?: ReactNode
  children: ReactNode
  /** Uncontrolled initial state (default closed). */
  defaultOpen?: boolean
  open?: boolean
  onOpenChange?(open: boolean): void
  /** Remembers open/closed in localStorage under `zee.ui.disclosure.<storageKey>`. */
  storageKey?: string
  disabled?: boolean
  testId?: string
  className?: string
}

/** "Advanced"-style expander: a quiet trigger row that reveals more controls below it. */
export function Disclosure({ label, summary, children, defaultOpen = false, open: openProp, onOpenChange, storageKey, disabled, testId, className }: DisclosureProps) {
  const prefKey = storageKey ? `zee.ui.disclosure.${storageKey}` : null
  const [inner, setInner] = useState(() => (prefKey ? readPref(prefKey, defaultOpen) : defaultOpen))
  const open = openProp ?? inner
  return (
    <Collapsible.Root
      open={open}
      disabled={disabled}
      onOpenChange={(next) => {
        setInner(next)
        if (prefKey) writePref(prefKey, next)
        onOpenChange?.(next)
      }}
      className={className}
    >
      <Collapsible.Trigger
        data-testid={testId}
        className="group/dis -mx-1.5 flex h-8 w-[calc(100%+12px)] items-center gap-1.5 rounded-inner px-1.5 text-left text-label font-medium text-fg-muted zee-focus zee-transition hover:bg-hover hover:text-fg data-disabled:pointer-events-none data-disabled:opacity-50"
      >
        <IconChevronRight size={14} className="shrink-0 transition-transform duration-150 ease-zee group-data-panel-open/dis:rotate-90" />
        <span className="flex-1 truncate">{label}</span>
        {summary != null && <span className="text-fg-subtle zee-numeric">{summary}</span>}
      </Collapsible.Trigger>
      <Collapsible.Panel className="h-(--collapsible-panel-height) overflow-hidden transition-[height] duration-180 ease-zee data-ending-style:h-0 data-starting-style:h-0">
        <div className={cx('flex flex-col gap-2.5 pt-1.5 pb-1')}>{children}</div>
      </Collapsible.Panel>
    </Collapsible.Root>
  )
}
