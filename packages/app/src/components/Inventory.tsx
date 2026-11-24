import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { ScrollArea } from '@base-ui/react/scroll-area'
import { Separator } from '@base-ui/react/separator'
import type { ObjectIndexEntry, SceneIndexEntry } from '@zee-tool/engine'
import { basenameOf } from '../state/tabs'

export type Connection = 'loading' | 'connected' | 'disconnected'

export const INVENTORY_WIDTH = { initial: 240, min: 200, max: 400 } as const

export function clampInventoryWidth(w: number): number {
  return Math.min(INVENTORY_WIDTH.max, Math.max(INVENTORY_WIDTH.min, Math.round(w)))
}

export interface InventoryProps {
  connection: Connection
  entries: ObjectIndexEntry[]
  scenes: SceneIndexEntry[]
  selectedPath: string | null
  /** Opens an object tab. */
  onOpen(path: string): void
  onOpenScene(path: string): void
  /** Creates a scene from the typed name; rejects with a message to show. */
  onNewScene(name: string): Promise<void>
  /** Creates a character object from the typed name; rejects with a message to show. */
  onNewCharacter(name: string): Promise<void>
  /** True while a scene tab is active (enables "Add to scene" on object rows). */
  canAddToScene: boolean
  onAddToScene(entry: ObjectIndexEntry): void
  width: number
  onWidthChange(width: number): void
}

const KEY_RESIZE_STEP = 16

const ROW_CLASS =
  'flex h-7 w-full items-center gap-2 px-3 text-left outline-none select-none hover:bg-panel-raised focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset active:bg-border disabled:pointer-events-none disabled:opacity-40 data-[selected]:bg-accent/20 data-[selected]:text-foreground data-[error]:text-danger'
const ICON_BUTTON =
  'grid size-5 shrink-0 place-items-center rounded-xs text-muted outline-none hover:bg-panel-raised hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent active:bg-border disabled:opacity-40 disabled:hover:bg-transparent'

export function Inventory(props: InventoryProps) {
  const { connection, entries, scenes, selectedPath, onOpen, width, onWidthChange } = props
  const drag = useRef<{ pointerId: number; startX: number; startWidth: number } | null>(null)
  const [naming, setNaming] = useState(false)
  const [namingCharacter, setNamingCharacter] = useState(false)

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

  const connected = connection === 'connected'
  const characterEntries = entries.filter((e) => e.meshKind === 'character')
  const objectEntries = entries.filter((e) => e.meshKind !== 'character')

  const renderRow = (entry: ObjectIndexEntry, icon: ReactNode) => {
                const selected = entry.path === selectedPath
                const label = entry.name ?? basenameOf(entry.path)
                return (
                  <li key={entry.path} className="group relative">
                    <button
                      type="button"
                      data-testid="inventory-row"
                      data-path={entry.path}
                      data-selected={selected || undefined}
                      data-error={entry.error !== null || undefined}
                      aria-current={selected || undefined}
                      title={entry.error === null ? entry.path : undefined}
                      onClick={() => onOpen(entry.path)}
                      className={`${ROW_CLASS} pr-8`}
                    >
                      {icon}
                      <span className="min-w-0 flex-1 truncate">{label}</span>
                      {entry.error !== null && <ErrorBadge error={entry.error} />}
                    </button>
                    <button
                      type="button"
                      data-testid="inventory-add-to-scene"
                      aria-label={`Add ${label} to scene`}
                      title={props.canAddToScene ? 'Add to scene' : 'Open a scene to add objects to it'}
                      disabled={!props.canAddToScene}
                      onClick={() => props.onAddToScene(entry)}
                      className={`${ICON_BUTTON} absolute top-1 right-2 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 disabled:invisible`}
                    >
                      <PlusIcon />
                    </button>
                  </li>
                )
  }
  return (
    <aside
      aria-label="Inventory"
      style={{ width }}
      className="relative flex h-full shrink-0 flex-col border-r border-border bg-panel"
    >
      <ScrollArea.Root className="relative min-h-0 flex-1">
        <ScrollArea.Viewport className="h-full outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset">
          <GroupHeader title="Scenes" count={connected ? scenes.length : null} first>
            <button
              type="button"
              data-testid="inventory-new-scene"
              aria-label="New scene"
              title="New scene"
              disabled={!connected}
              onClick={() => setNaming(true)}
              className={ICON_BUTTON}
            >
              <PlusIcon />
            </button>
          </GroupHeader>
          {connection === 'loading' && <Skeleton label="Loading scenes" />}
          {connected && naming && (
            <NewNameField
              testId="inventory-new-scene-name"
              label="New scene name"
              placeholder="Scene name"
              icon={<SceneIcon />}
              onCreate={props.onNewScene}
              onDone={() => setNaming(false)}
            />
          )}
          {connected && scenes.length === 0 && !naming && (
            <p className="px-3 py-2 text-muted">No scenes yet. Use + to create one.</p>
          )}
          {connected && scenes.length > 0 && (
            <ul className="flex flex-col py-1">
              {scenes.map((entry) => {
                const selected = entry.path === selectedPath
                return (
                  <li key={entry.path}>
                    <button
                      type="button"
                      data-testid="inventory-scene-row"
                      data-path={entry.path}
                      data-selected={selected || undefined}
                      data-error={entry.error !== null || undefined}
                      aria-current={selected || undefined}
                      title={entry.error === null ? entry.path : undefined}
                      onClick={() => props.onOpenScene(entry.path)}
                      className={ROW_CLASS}
                    >
                      <SceneIcon />
                      <span className="min-w-0 flex-1 truncate">{entry.name ?? basenameOf(entry.path)}</span>
                      {entry.error === null ? (
                        <span className="text-muted tabular-nums" title={`${entry.instances} instances`}>
                          {entry.instances}
                        </span>
                      ) : (
                        <ErrorBadge error={entry.error} />
                      )}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}

          <GroupHeader title="Characters" count={connected ? characterEntries.length : null}>
            <button
              type="button"
              data-testid="inventory-new-character"
              aria-label="New character"
              title="New character"
              disabled={!connected}
              onClick={() => setNamingCharacter(true)}
              className={ICON_BUTTON}
            >
              <PlusIcon />
            </button>
          </GroupHeader>
          {connected && namingCharacter && (
            <NewNameField
              testId="inventory-new-character-name"
              label="New character name"
              placeholder="Character name"
              icon={<PersonIcon />}
              onCreate={props.onNewCharacter}
              onDone={() => setNamingCharacter(false)}
            />
          )}
          {connected && !namingCharacter && characterEntries.length === 0 && (
            <p className="px-3 py-2 text-muted">Use + to generate a character. It is saved as an object.</p>
          )}
          {connected && characterEntries.length > 0 && (
            <ul aria-label="Characters" className="flex flex-col py-1">
              {characterEntries.map((entry) => renderRow(entry, <PersonIcon />))}
            </ul>
          )}

          <GroupHeader title="Objects" count={connected ? objectEntries.length : null} />
          {connection === 'loading' && <Skeleton label="Loading objects" />}
          {connection === 'disconnected' && (
            <p className="px-3 py-3 text-muted">No workspace connected.</p>
          )}
          {connected && entries.length === 0 && (
            <p className="px-3 py-3 text-muted">
              No objects yet. Add a <code className="font-mono text-foreground">*.object.json</code> under{' '}
              <code className="font-mono text-foreground">zee/objects/</code>.
            </p>
          )}
          {connected && objectEntries.length > 0 && (
            <ul aria-label="Objects" className="flex flex-col py-1">
              {objectEntries.map((entry) => renderRow(entry, <CubeIcon />))}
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

function GroupHeader({ title, count, first = false, children }: { title: string; count: number | null; first?: boolean; children?: ReactNode }) {
  return (
    <header
      className={`flex shrink-0 items-center gap-2 border-b border-border pr-2 pl-3 ${first ? 'h-9' : 'h-8 border-t'}`}
    >
      <h2 className="flex-1 text-[11px] font-semibold">{title}</h2>
      {count !== null && <span className="text-muted tabular-nums">{count}</span>}
      {children}
    </header>
  )
}

function Skeleton({ label }: { label: string }) {
  return (
    <ul aria-busy="true" aria-label={label} className="flex flex-col gap-1 p-2">
      {[0, 1, 2].map((i) => (
        <li key={i} className="h-6 animate-pulse rounded-sm bg-panel-raised/60" />
      ))}
    </ul>
  )
}

function ErrorBadge({ error }: { error: string }) {
  return (
    <span
      data-testid="inventory-error"
      title={error}
      role="img"
      aria-label={`Error: ${error}`}
      className="grid size-4 shrink-0 place-items-center rounded-full bg-danger text-[10px] leading-none font-bold text-accent-foreground"
    >
      !
    </span>
  )
}

/** Inline name field for a new scene or character: Enter creates, Escape (or leaving it empty) cancels. */
function NewNameField({
  testId,
  label,
  placeholder,
  icon,
  onCreate,
  onDone,
}: {
  testId: string
  label: string
  placeholder: string
  icon: ReactNode
  onCreate(name: string): Promise<void>
  onDone(): void
}) {
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async () => {
    const trimmed = name.trim()
    if (!trimmed || busy) return
    setBusy(true)
    setError(null)
    try {
      await onCreate(trimmed)
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setBusy(false)
    }
  }

  return (
    <div className="px-2 py-1">
      <div className="flex h-6 items-center gap-2 rounded-sm border border-accent bg-panel-raised px-1.5">
        {icon}
        <input
          autoFocus
          aria-label={label}
          data-testid={testId}
          placeholder={placeholder}
          autoComplete="off"
          spellCheck={false}
          value={name}
          disabled={busy}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              void submit()
            } else if (e.key === 'Escape') {
              e.preventDefault()
              onDone()
            }
          }}
          onBlur={() => {
            if (!name.trim()) onDone()
          }}
          className="h-full min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-muted"
        />
      </div>
      {error && (
        <p role="alert" className="mt-1 break-words text-[11px] text-danger">
          {error}
        </p>
      )}
    </div>
  )
}

function PlusIcon() {
  return (
    <svg aria-hidden viewBox="0 0 10 10" className="size-2.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
      <path d="M5 1.5v7M1.5 5h7" />
    </svg>
  )
}

function SceneIcon() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className="size-3.5 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth="1.2">
      <rect x="1.75" y="3.25" width="12.5" height="9.5" rx="1" />
      <path d="M1.75 6.25h12.5M5.5 3.25l-1.5 3M9.5 3.25l-1.5 3M13.5 3.25l-1.5 3" />
    </svg>
  )
}

function PersonIcon() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className="size-3.5 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round">
      <circle cx="8" cy="4" r="2.25" />
      <path d="M3.5 14.25v-2.5a4.5 4.5 0 0 1 9 0v2.5" />
    </svg>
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
