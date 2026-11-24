import { cx } from './theme'

export interface KbdProps {
  /** Keys as shown, e.g. `['⌘', 'Z']` or `'G'`. Each key renders as its own cap. */
  keys: string | string[]
  className?: string
}

/** Keyboard shortcut caps, for tooltips and menus. */
export function Kbd({ keys, className }: KbdProps) {
  const list = Array.isArray(keys) ? keys : [keys]
  return (
    <span className={cx('inline-flex items-center gap-0.5', className)}>
      {list.map((k, i) => (
        <kbd
          key={i}
          className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-[4px] border border-line bg-card px-1 font-sans text-caption font-medium text-fg-muted shadow-xs"
        >
          {k}
        </kbd>
      ))}
    </span>
  )
}
