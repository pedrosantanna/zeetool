import { useEffect, useRef, type ReactNode } from 'react'
import { Tabs } from '@base-ui/react/tabs'
import { isTypingTarget } from '../keyboard'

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
 * Tab strip above the viewport. Base UI Tabs gives roving focus: ArrowLeft/Right on the focused strip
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
      className="flex h-9 shrink-0 border-b border-border bg-panel"
    >
      <Tabs.List
        activateOnFocus
        aria-label="Open objects"
        className="flex h-full min-w-0 flex-1 items-stretch overflow-x-auto [scrollbar-width:none]"
      >
        {pinned && (
          <div
            data-testid="tab-home"
            data-pinned="true"
            data-active={String(pinned.id === activeId)}
            className="relative flex shrink-0 items-stretch border-r border-border text-muted data-[active=true]:bg-background data-[active=true]:text-foreground"
          >
            <Tabs.Tab
              value={pinned.id}
              title="Home (Cmd/Ctrl+Shift+H)"
              className="flex min-w-0 flex-1 items-center gap-1.5 px-3 text-left outline-none select-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset active:bg-panel-raised"
            >
              <span className="truncate">{pinned.title}</span>
            </Tabs.Tab>
            {pinned.id === activeId && <span aria-hidden className="absolute inset-x-0 top-0 h-0.5 bg-accent" />}
          </div>
        )}
        {tabs.length === 0 && !pinned && (
          <span className="flex items-center px-3 text-muted select-none">No open objects</span>
        )}
        {tabs.map((tab) => {
          const active = tab.id === activeId
          return (
            <div
              key={tab.id}
              data-testid="tab"
              data-active={String(active)}
              data-error={tab.error ? 'true' : undefined}
              className="group relative flex max-w-56 min-w-24 shrink-0 items-stretch border-r border-border text-muted data-[active=true]:bg-background data-[active=true]:text-foreground data-[error=true]:text-danger"
              onAuxClick={(e) => {
                if (e.button === 1) onClose(tab.id)
              }}
            >
              <Tabs.Tab
                value={tab.id}
                title={tab.id}
                className="flex min-w-0 flex-1 items-center gap-1.5 truncate pr-1 pl-3 text-left outline-none select-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset active:bg-panel-raised disabled:pointer-events-none disabled:opacity-40"
              >
                {tab.error && <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-danger" />}
                <span className="truncate">{tab.title}</span>
              </Tabs.Tab>
              <button
                type="button"
                tabIndex={-1}
                aria-label={`Close ${tab.title}`}
                title="Close (Cmd/Ctrl+W)"
                onClick={() => onClose(tab.id)}
                className="mr-1 grid size-5 place-items-center self-center rounded-xs text-muted opacity-0 group-hover:opacity-100 group-data-[active=true]:opacity-100 hover:bg-panel-raised hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-accent active:bg-border disabled:opacity-30"
              >
                <svg aria-hidden viewBox="0 0 10 10" className="size-2.5" fill="none" stroke="currentColor" strokeWidth="1.4">
                  <path d="M2 2l6 6M8 2l-6 6" />
                </svg>
              </button>
              {active && <span aria-hidden className="absolute inset-x-0 top-0 h-0.5 bg-accent" />}
            </div>
          )
        })}
      </Tabs.List>
      {actions && <div className="flex shrink-0 items-center gap-1 border-l border-border px-2">{actions}</div>}
    </Tabs.Root>
  )
}
