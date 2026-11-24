import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Collapsible } from '@base-ui/react/collapsible'
import { IconChevronDown } from './icons'
import { readPref, writePref } from './storage'
import { cx } from './theme'

export interface PanelProps {
  /** `sidebar`: flush on the chrome background (Library, Inspector). `floating`: a card over the canvas. */
  variant?: 'sidebar' | 'floating'
  /** Header title; omit for a header-less panel. */
  title?: ReactNode
  /** Header actions (icon buttons) on the right. */
  actions?: ReactNode
  /** Content between the header and the scroll area (tabs, search). */
  toolbar?: ReactNode
  footer?: ReactNode
  children: ReactNode
  /** Accessible name when there is no visible title. */
  label?: string
  className?: string
  style?: CSSProperties
}

/** A UI surface with an optional header and a scroll area that fades at its scrolled edges. */
export function Panel({ variant = 'sidebar', title, actions, toolbar, footer, children, label, className, style }: PanelProps) {
  return (
    <section
      aria-label={typeof title === 'string' ? title : label}
      style={style}
      className={cx(
        'flex min-h-0 flex-col text-body text-fg',
        variant === 'floating'
          ? 'rounded-card border border-line bg-card/90 shadow-popover backdrop-blur-xl backdrop-saturate-150'
          : 'bg-chrome',
        className,
      )}
    >
      {(title != null || actions != null) && (
        <header className="flex h-11 shrink-0 items-center gap-2 pr-2 pl-4">
          <h2 className="min-w-0 flex-1 truncate text-body font-semibold">{title}</h2>
          {actions && <div className="flex items-center gap-0.5">{actions}</div>}
        </header>
      )}
      {toolbar}
      <ScrollFade className="min-h-0 flex-1">{children}</ScrollFade>
      {footer && <footer className="shrink-0 border-t border-line px-4 py-3">{footer}</footer>}
    </section>
  )
}

/** Vertical scroll container whose top/bottom edges fade out while there is more content there. */
export function ScrollFade({ children, className }: { children: ReactNode; className?: string }) {
  const el = useRef<HTMLDivElement>(null)
  const [fade, setFade] = useState({ top: false, bottom: false })
  const measure = useCallback(() => {
    const n = el.current
    if (!n) return
    const top = n.scrollTop > 1
    const bottom = n.scrollTop + n.clientHeight < n.scrollHeight - 1
    setFade((f) => (f.top === top && f.bottom === bottom ? f : { top, bottom }))
  }, [])
  useEffect(() => {
    measure()
    const n = el.current
    if (!n || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(n)
    for (const child of Array.from(n.children)) ro.observe(child)
    return () => ro.disconnect()
  }, [measure])
  const size = 24
  return (
    <div
      ref={el}
      onScroll={measure}
      data-fade-top={fade.top || undefined}
      data-fade-bottom={fade.bottom || undefined}
      className={cx('overflow-y-auto overscroll-contain [scrollbar-width:thin]', className)}
      style={{
        maskImage: `linear-gradient(to bottom, transparent 0, #000 ${fade.top ? size : 0}px, #000 calc(100% - ${fade.bottom ? size : 0}px), transparent 100%)`,
      }}
    >
      {children}
    </div>
  )
}

export interface PanelSectionProps {
  title: string
  /** Buttons on the header's right (not inside the collapse trigger). */
  actions?: ReactNode
  children: ReactNode
  /** Collapsible by clicking the title (default true). */
  collapsible?: boolean
  defaultOpen?: boolean
  /** Remembers open/closed in localStorage under `zee.ui.section.<storageKey>`. */
  storageKey?: string
  className?: string
}

/** Inspector block: bold title, rows under it, hairline between blocks. */
export function PanelSection({ title, actions, children, collapsible = true, defaultOpen = true, storageKey, className }: PanelSectionProps) {
  const prefKey = storageKey ? `zee.ui.section.${storageKey}` : null
  const [open, setOpen] = useState(() => (prefKey ? readPref(prefKey, defaultOpen) : defaultOpen))
  const onOpenChange = (next: boolean) => {
    setOpen(next)
    if (prefKey) writePref(prefKey, next)
  }
  const header = collapsible ? (
    <Collapsible.Trigger className="group/sec -mx-1 flex min-w-0 flex-1 items-center gap-1 rounded-inner px-1 py-0.5 text-left text-body font-semibold text-fg zee-focus">
      <span className="truncate">{title}</span>
      <IconChevronDown
        size={14}
        className="shrink-0 -rotate-90 text-fg-subtle transition-transform duration-150 ease-zee group-hover/sec:text-fg-muted group-data-panel-open/sec:rotate-0"
      />
    </Collapsible.Trigger>
  ) : (
    <h3 className="min-w-0 flex-1 truncate text-body font-semibold text-fg">{title}</h3>
  )
  return (
    <Collapsible.Root open={collapsible ? open : true} onOpenChange={onOpenChange} className={cx('border-b border-line px-4 py-3.5 last:border-b-0', className)}>
      <div className="flex min-h-6 items-center gap-2">
        {header}
        {actions && <div className="-my-1 -mr-1.5 flex items-center gap-0.5">{actions}</div>}
      </div>
      <Collapsible.Panel className="h-(--collapsible-panel-height) overflow-hidden transition-[height] duration-180 ease-zee data-ending-style:h-0 data-starting-style:h-0">
        <div className="flex flex-col gap-2.5 pt-3">{children}</div>
      </Collapsible.Panel>
    </Collapsible.Root>
  )
}

export interface RowProps {
  label: string
  /** id of the control, so clicking the label focuses it (for inputs). */
  htmlFor?: string
  /** One-line muted help under the row. */
  hint?: ReactNode
  /** Label above a full-width control (swatch rows, card grids). */
  stacked?: boolean
  children: ReactNode
  className?: string
}

/** "Label left (muted) · control right" inspector row. */
export function Row({ label, htmlFor, hint, stacked = false, children, className }: RowProps) {
  if (stacked)
    return (
      <div className={cx('flex flex-col gap-2', className)}>
        <label htmlFor={htmlFor} className="text-label text-fg-muted">
          {label}
        </label>
        {children}
        {hint && <Hint>{hint}</Hint>}
      </div>
    )
  return (
    <div className={cx('flex flex-col gap-1', className)}>
      <div className="flex min-h-8 items-center gap-3">
        <label htmlFor={htmlFor} className="w-[30%] max-w-28 shrink-0 truncate text-label text-fg-muted">
          {label}
        </label>
        <div className="flex min-w-0 flex-1 items-center justify-end">{children}</div>
      </div>
      {hint && <Hint>{hint}</Hint>}
    </div>
  )
}

/** One-line muted explanation under a control. */
export function Hint({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cx('m-0 text-label text-fg-muted/85', className)}>{children}</p>
}
