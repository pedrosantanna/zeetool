import * as React from 'react'
import { SectionState } from './SectionState'

export const ROW_CLASS =
  'flex h-7 min-w-0 w-full items-center gap-2 rounded-md px-2 text-left text-xs outline-none ' +
  'data-[hover]:bg-[color:color-mix(in_oklab,var(--foreground)_8%,transparent)] ' +
  'data-[focus-visible]:ring-1 data-[focus-visible]:ring-[color:var(--ring,currentColor)] ' +
  'aria-selected:bg-[color:color-mix(in_oklab,var(--foreground)_14%,transparent)]'

/** Mouse and focus state as data attributes, so styles and tests share one switch. */
export function useRowState() {
  const [hover, setHover] = React.useState(false)
  const [focusVisible, setFocusVisible] = React.useState(false)
  return {
    attrs: { 'data-hover': hover ? '' : undefined, 'data-focus-visible': focusVisible ? '' : undefined },
    handlers: {
      onMouseEnter: () => setHover(true),
      onMouseLeave: () => setHover(false),
      onFocus: (e: React.FocusEvent<HTMLElement>) => setFocusVisible(e.currentTarget.matches(':focus-visible') || true),
      onBlur: () => setFocusVisible(false),
    },
  }
}

function Row<T>({ item, p, index, tabbable, setRef }: {
  item: T; p: ListControlProps<T>; index: number; tabbable: boolean; setRef(i: number, el: HTMLDivElement | null): void
}) {
  const { attrs, handlers } = useRowState()
  const key = p.itemKey(item)
  const error = p.error?.(item) ?? null
  const selected = p.selected === key
  return (
    <div className="flex min-w-0 items-center gap-1" data-zee-list-row-wrap="">
      <div
        {...attrs}
        {...handlers}
        aria-selected={selected}
        className={`${ROW_CLASS} cursor-default ${error ? 'text-[color:var(--destructive,#dc2626)]' : ''}`}
        data-error={error ? '' : undefined}
        data-key={key}
        data-testid={p.rowTestId}
        onClick={() => p.onSelect?.(key)}
        ref={(el) => setRef(index, el)}
        role="option"
        tabIndex={tabbable ? 0 : -1}
        title={error ?? undefined}
      >
        <span className="min-w-0 flex-1 truncate">{p.label(item)}</span>
        {error ? <span className="shrink-0 truncate text-[11px]">{error}</span> : null}
      </div>
      {p.trailing?.(item)}
    </div>
  )
}

export interface ListControlProps<T> {
  items: readonly T[]
  itemKey(item: T): string
  label(item: T): string
  selected?: string | null
  onSelect?(key: string): void
  trailing?(item: T): React.ReactNode
  error?(item: T): string | null
  empty: string
  testId: string
  rowTestId?: string
}

/** Selectable rows with roving focus (Up, Down, Home, End, Enter, Space), optional trailing actions and an error tone. */
export function ListControl<T>(p: ListControlProps<T>): React.JSX.Element {
  const refs = React.useRef<(HTMLDivElement | null)[]>([])
  const [active, setActive] = React.useState(0)
  if (p.items.length === 0) return <SectionState message={p.empty} state="empty" testId={p.testId} />
  const selectedIndex = p.items.findIndex((it) => p.itemKey(it) === p.selected)
  const tabIndex = Math.min(active, p.items.length - 1)
  const focusAt = (i: number) => {
    const n = Math.max(0, Math.min(p.items.length - 1, i))
    setActive(n)
    refs.current[n]?.focus()
  }
  return (
    <div
      className="flex min-w-0 flex-col gap-px"
      data-testid={p.testId}
      onKeyDown={(e) => {
        const cur = refs.current.findIndex((el) => el === document.activeElement)
        const i = cur < 0 ? (selectedIndex < 0 ? 0 : selectedIndex) : cur
        if (e.key === 'ArrowDown') { e.preventDefault(); focusAt(i + 1) }
        else if (e.key === 'ArrowUp') { e.preventDefault(); focusAt(i - 1) }
        else if (e.key === 'Home') { e.preventDefault(); focusAt(0) }
        else if (e.key === 'End') { e.preventDefault(); focusAt(p.items.length - 1) }
        else if ((e.key === 'Enter' || e.key === ' ') && cur >= 0) {
          e.preventDefault()
          p.onSelect?.(p.itemKey(p.items[cur]!))
        }
      }}
      role="listbox"
    >
      {p.items.map((item, i) => (
        <Row index={i} item={item} key={p.itemKey(item)} p={p} setRef={(idx, el) => { refs.current[idx] = el }} tabbable={i === tabIndex} />
      ))}
    </div>
  )
}
