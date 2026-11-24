import { useEffect, useRef, type ReactNode } from 'react'
import { Tabs } from '@base-ui/react/tabs'
import { isTypingTarget } from '../keyboard'
import { IconClose, IconHome, cx } from '../ui'

export interface TabStripItem {
  id: string
  title: string
  /** shows the tab in the error accent */
  error?: boolean
}

export interface TabStripProps {
  tabs: TabStripItem[]
  activeId: string | null
  onSelect(id: string): void
  onClose(id: string): void
  /** A tab pinned first with no close button (Home). */
  pinned?: TabStripItem
  /** right-aligned slot after the tabs (e.g. the Render button) */
  actions?: ReactNode
}

/**
 * Tab pills in the top bar (Home pinned first). Base UI Tabs gives roving focus: ArrowLeft/Right on the focused strip
 * moves focus and (with `activateOnFocus`) the active tab. Cmd/Ctrl+W, listened to on the document,
 * closes the active tab unless focus is in a text field.
 */
export function TabStrip({ tabs, activeId, onSelect, onClose, actions, pinned }: TabStripProps) {
  const latest = useRef({ activeId, onClose, pinnedId: pinned?.id })
  latest.current = { activeId, onClose, pinnedId: pinned?.id }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== 'w') return
      if (isTypingTarget(e.target)) return
      const { activeId: id, onClose: close, pinnedId } = latest.current
      if (id === null || id === pinnedId) return
      e.preventDefault()
      close(id)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <Tabs.Root
      value={activeId}
      onValueChange={(value) => {
        if (typeof value === 'string') onSelect(value)
      }}
      className="flex h-full min-w-0 flex-1 items-center"
    >
      <Tabs.List
        activateOnFocus
        aria-label="Open objects"
        className="flex h-full min-w-0 flex-1 items-center gap-1 overflow-x-auto [scrollbar-width:none]"
      >
        {pinned && (
          <div
            data-testid="tab-home"
            data-pinned="true"
            data-active={String(pinned.id === activeId)}
            className={cx(PILL, 'shrink-0')}
          >
            <Tabs.Tab value={pinned.id} title="Home (Cmd/Ctrl+Shift+H)" className={cx(TAB, 'px-2.5')}>
              <IconHome size={14} className="shrink-0" />
              <span className="truncate">{pinned.title}</span>
            </Tabs.Tab>
          </div>
        )}
        {pinned && tabs.length > 0 && <span aria-hidden className="mx-1 h-4 w-px shrink-0 bg-line" />}
        {tabs.length === 0 && !pinned && <span className="flex items-center px-3 text-fg-muted select-none">No open objects</span>}
        {tabs.map((tab) => (
          <div
            key={tab.id}
            data-testid="tab"
            data-active={String(tab.id === activeId)}
            data-error={tab.error ? 'true' : undefined}
            className={cx(PILL, 'group max-w-56 min-w-0 shrink-0 data-[error=true]:text-danger')}
            onAuxClick={(e) => {
              if (e.button === 1) onClose(tab.id)
            }}
          >
            <Tabs.Tab value={tab.id} title={tab.id} className={cx(TAB, 'pr-1 pl-2.5')}>
              {tab.error && <span aria-hidden className="size-1.5 shrink-0 rounded-pill bg-danger" />}
              <span className="truncate">{tab.title}</span>
            </Tabs.Tab>
            <button
              type="button"
              tabIndex={-1}
              aria-label={`Close ${tab.title}`}
              title="Close (Cmd/Ctrl+W)"
              onClick={() => onClose(tab.id)}
              className="mr-1 grid size-5 shrink-0 place-items-center rounded-[5px] text-fg-subtle opacity-0 zee-transition group-hover:opacity-100 group-data-[active=true]:opacity-100 hover:bg-hover hover:text-fg focus-visible:opacity-100 active:bg-pressed"
            >
              <IconClose size={12} />
            </button>
          </div>
        ))}
      </Tabs.List>
      {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
    </Tabs.Root>
  )
}

/** One tab pill; the active one is a raised white pill (`data-active`). */
const PILL =
  'relative flex h-7 items-center rounded-control text-body text-fg-muted zee-transition hover:bg-hover hover:text-fg data-[active=true]:bg-card data-[active=true]:font-medium data-[active=true]:text-fg data-[active=true]:shadow-[0_1px_2px_rgb(9_9_11/0.08),0_0_0_1px_var(--zee-line)]'
const TAB =
  'flex h-full min-w-0 flex-1 items-center gap-1.5 rounded-control text-left outline-none select-none zee-focus disabled:pointer-events-none disabled:opacity-40'
