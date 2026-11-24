import { forwardRef, type HTMLAttributes, type ReactNode } from 'react'
import { Popover } from '@base-ui/react/popover'
import { Kbd } from './Kbd'
import { POPUP_CLASS } from './popup'
import { cx, usePortalContainer } from './theme'

export interface OverlayPillProps extends HTMLAttributes<HTMLDivElement> {
  /** Stack children vertically (the zoom/pan/frame rail on the canvas edge). */
  vertical?: boolean
}

/** White pill floating on the canvas: hairline border, soft shadow, holds buttons and selects. */
export const OverlayPill = forwardRef<HTMLDivElement, OverlayPillProps>(function OverlayPill({ vertical = false, className, children, ...rest }, ref) {
  return (
    <div
      ref={ref}
      role="toolbar"
      aria-orientation={vertical ? 'vertical' : 'horizontal'}
      className={cx(
        'pointer-events-auto inline-flex items-center gap-0.5 rounded-control border border-line bg-card/95 p-1 text-body text-fg shadow-pill backdrop-blur-md',
        vertical ? 'flex-col' : 'h-9',
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  )
})

/** Thin vertical divider between groups inside an OverlayPill. */
export function PillDivider({ vertical = false }: { vertical?: boolean }) {
  return <span aria-hidden className={cx('shrink-0 bg-line', vertical ? 'mx-1 h-px w-5' : 'mx-1 h-4 w-px')} />
}

/** Small status text with a dot, for the canvas pill ("Rendering", "Ready"). */
export function StatusDot({ tone = 'neutral', children }: { tone?: 'neutral' | 'success' | 'warning' | 'danger'; children: ReactNode }) {
  const dot = { neutral: 'bg-fg-subtle', success: 'bg-success', warning: 'bg-warning', danger: 'bg-danger' }[tone]
  return (
    <span className="inline-flex items-center gap-1.5 px-2 text-label text-fg-muted">
      <span aria-hidden className={cx('size-1.5 rounded-pill', dot)} />
      {children}
    </span>
  )
}

export interface Shortcut {
  keys: string | string[]
  label: string
}

export interface ShortcutSheetProps {
  /** Grouped shortcuts: `{ heading: 'View', items: [...] }`. */
  groups: readonly { heading: string; items: readonly Shortcut[] }[]
  /** Trigger text (default "Shortcuts"). */
  label?: string
  /** Controlled open state (the app opens it with `?`); omit for an uncontrolled sheet. */
  open?: boolean
  onOpenChange?(open: boolean): void
}

/** "Shortcuts ?" canvas pill that opens a popover listing every shortcut with its keys. */
export function ShortcutSheet({ groups, label = 'Shortcuts', open, onOpenChange }: ShortcutSheetProps) {
  const container = usePortalContainer()
  return (
    <Popover.Root open={open} onOpenChange={onOpenChange ? (next) => onOpenChange(next) : undefined}>
      <Popover.Trigger data-testid="shortcut-sheet-trigger" className="pointer-events-auto inline-flex h-9 items-center gap-2 rounded-control border border-line bg-card/95 pr-1.5 pl-3 text-label font-medium text-fg-muted shadow-pill backdrop-blur-md select-none zee-focus zee-transition hover:text-fg data-popup-open:text-fg">
        {label}
        <Kbd keys="?" />
      </Popover.Trigger>
      <Popover.Portal container={container}>
        <Popover.Positioner side="top" align="end" sideOffset={8} className="z-50">
          <Popover.Popup className={cx(POPUP_CLASS, 'max-h-[min(480px,var(--available-height))] w-[300px] overflow-y-auto p-1.5')}>
            <Popover.Title className="px-2 pt-1.5 pb-1 text-body font-semibold">Keyboard shortcuts</Popover.Title>
            {groups.map((g) => (
              <section key={g.heading} className="pb-1">
                <h3 className="m-0 px-2 pt-2 pb-1 text-caption font-medium text-fg-subtle">{g.heading}</h3>
                <dl className="m-0">
                  {g.items.map((s) => (
                    <div key={s.label} className="flex h-8 items-center justify-between gap-4 rounded-inner px-2">
                      <dt className="text-body text-fg">{s.label}</dt>
                      <dd className="m-0">
                        <Kbd keys={s.keys} />
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}
