import { useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { ScrollArea } from '@base-ui/react/scroll-area'
import { Separator } from '@base-ui/react/separator'
import type { ObjectIndexEntry } from '@zee-tool/engine'
import { basenameOf } from '../state/tabs'

export type Connection = 'loading' | 'connected' | 'disconnected'

export const INVENTORY_WIDTH = { initial: 240, min: 200, max: 400 } as const

export function clampInventoryWidth(w: number): number {
  return Math.min(INVENTORY_WIDTH.max, Math.max(INVENTORY_WIDTH.min, Math.round(w)))
}

export interface InventoryProps {
  connection: Connection
  entries: ObjectIndexEntry[]
  selectedPath: string | null
  onOpen(path: string): void
  width: number
  onWidthChange(width: number): void
}

const KEY_RESIZE_STEP = 16

export function Inventory({ connection, entries, selectedPath, onOpen, width, onWidthChange }: InventoryProps) {
  const drag = useRef<{ pointerId: number; startX: number; startWidth: number } | null>(null)

  const onHandleDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    e.preventDefault()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    drag.current = { pointerId: e.pointerId, startX: e.clientX, startWidth: width }
  }
  const onHandleMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || d.pointerId !== e.pointerId) return
    onWidthChange(clampInventoryWidth(d.startWidth + e.clientX - d.startX))
  }
  const onHandleUp = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.pointerId === e.pointerId) drag.current = null
  }
  const onHandleKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const delta = e.key === 'ArrowLeft' ? -KEY_RESIZE_STEP : e.key === 'ArrowRight' ? KEY_RESIZE_STEP : 0
    if (delta === 0) return
    e.preventDefault()
    onWidthChange(clampInventoryWidth(width + delta))
  }

  return (
    <aside
      aria-label="Inventory"
      style={{ width }}
      className="relative flex h-full shrink-0 flex-col border-r border-border bg-panel"
    >
      <header className="flex h-9 shrink-0 items-center justify-between border-b border-border px-3">
        <h2 className="text-[11px] font-semibold">Objects</h2>
        {connection === 'connected' && <span className="text-muted tabular-nums">{entries.length}</span>}
      </header>

      <ScrollArea.Root className="relative min-h-0 flex-1">
        <ScrollArea.Viewport className="h-full outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset">
          {connection === 'loading' && (
            <ul aria-busy="true" aria-label="Loading objects" className="flex flex-col gap-1 p-2">
              {[0, 1, 2].map((i) => (
                <li key={i} className="h-6 animate-pulse rounded-sm bg-panel-raised/60" />
              ))}
            </ul>
          )}
          {connection === 'disconnected' && (
            <p className="px-3 py-3 text-muted">No workspace connected.</p>
          )}
          {connection === 'connected' && entries.length === 0 && (
            <p className="px-3 py-3 text-muted">
              No objects yet. Add a <code className="font-mono text-foreground">*.object.json</code> under{' '}
              <code className="font-mono text-foreground">zee/objects/</code>.
            </p>
          )}
          {connection === 'connected' && entries.length > 0 && (
            <ul className="flex flex-col py-1">
              {entries.map((entry) => {
                const selected = entry.path === selectedPath
                const label = entry.name ?? basenameOf(entry.path)
                return (
                  <li key={entry.path}>
                    <button
                      type="button"
                      data-testid="inventory-row"
                      data-path={entry.path}
                      data-selected={selected || undefined}
                      data-error={entry.error !== null || undefined}
                      aria-current={selected || undefined}
                      title={entry.error === null ? entry.path : undefined}
                      onClick={() => onOpen(entry.path)}
                      className="flex h-7 w-full items-center gap-2 px-3 text-left outline-none select-none hover:bg-panel-raised focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset active:bg-border disabled:pointer-events-none disabled:opacity-40 data-[selected]:bg-accent/20 data-[selected]:text-foreground data-[error]:text-danger"
                    >
                      <CubeIcon />
                      <span className="min-w-0 flex-1 truncate">{label}</span>
                      {entry.error !== null && (
                        <span
                          data-testid="inventory-error"
                          title={entry.error}
                          role="img"
                          aria-label={`Error: ${entry.error}`}
                          className="grid size-4 shrink-0 place-items-center rounded-full bg-danger text-[10px] leading-none font-bold text-accent-foreground"
                        >
                          !
                        </span>
                      )}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </ScrollArea.Viewport>
        <ScrollArea.Scrollbar className="flex w-1.5 justify-center p-px opacity-0 transition-opacity data-[hovering]:opacity-100 data-[scrolling]:opacity-100">
          <ScrollArea.Thumb className="w-full rounded-full bg-muted/50" />
        </ScrollArea.Scrollbar>
      </ScrollArea.Root>

      <Separator
        orientation="vertical"
        aria-label="Resize inventory"
        aria-valuemin={INVENTORY_WIDTH.min}
        aria-valuemax={INVENTORY_WIDTH.max}
        aria-valuenow={width}
        tabIndex={0}
        onPointerDown={onHandleDown}
        onPointerMove={onHandleMove}
        onPointerUp={onHandleUp}
        onPointerCancel={onHandleUp}
        onKeyDown={onHandleKey}
        onDoubleClick={() => onWidthChange(INVENTORY_WIDTH.initial)}
        className="absolute top-0 -right-1 z-10 h-full w-2 cursor-col-resize touch-none outline-none after:absolute after:inset-y-0 after:left-1/2 after:w-px after:-translate-x-1/2 after:bg-transparent hover:after:bg-accent focus-visible:after:w-0.5 focus-visible:after:bg-accent active:after:bg-accent"
      />
    </aside>
  )
}

function CubeIcon() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className="size-3.5 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth="1.2">
      <path d="M8 1.75 13.5 4.75v6.5L8 14.25 2.5 11.25v-6.5L8 1.75Z" />
      <path d="M2.5 4.75 8 7.75l5.5-3M8 7.75v6.5" />
    </svg>
  )
}
