import { useState, type ReactNode } from 'react'
import { Collapsible } from '@base-ui/react/collapsible'
import type { ObjectIndexEntry, SceneIndexEntry } from '@zee-tool/engine'
import { basenameOf } from '../state/tabs'
import type { ThumbState } from '../home/ThumbnailCache'
import { IconButton, IconCharacter, IconChevronDown, IconCube, IconPlus, IconScene, IconSearch, IconSparkles, ScrollFade, cx } from '../ui'
import { readPref, writePref } from '../ui/storage'

export type Connection = 'loading' | 'connected' | 'disconnected'

export interface LibraryProps {
  connection: Connection
  entries: ObjectIndexEntry[]
  scenes: SceneIndexEntry[]
  selectedPath: string | null
  /** Per path thumbnails (shared with Home); rows show an icon until one is ready. */
  thumbs?: Record<string, ThumbState>
  /** Opens an object tab. */
  onOpen(path: string): void
  onOpenScene(path: string): void
  /** True while a scene tab is active (enables "Add to scene" on object rows). */
  canAddToScene: boolean
  onAddToScene(entry: ObjectIndexEntry): void
}

const ROW =
  'flex h-9 w-full items-center gap-2.5 rounded-inner px-2 text-left text-body text-fg-muted select-none zee-focus zee-transition hover:bg-hover hover:text-fg active:bg-pressed data-[selected]:bg-field data-[selected]:font-medium data-[selected]:text-fg data-[error]:text-danger'

function matches(query: string, name: string | null, id: string | null, path: string): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return true
  return (name ?? basenameOf(path)).toLowerCase().includes(q) || (id ?? '').toLowerCase().includes(q)
}

/**
 * Left column: every scene, character, illustration and object in the workspace, with thumbnails and
 * a filter field. Groups collapse (remembered per group). Nothing is created here: the user's agent
 * writes the files and they appear live, so the empty states point there.
 */
export function Library(props: LibraryProps) {
  const { connection, entries, scenes, selectedPath, onOpen, thumbs = {} } = props
  const [query, setQuery] = useState('')

  const connected = connection === 'connected'
  const shownScenes = scenes.filter((e) => matches(query, e.name, e.id, e.path))
  const shown = entries.filter((e) => matches(query, e.name, e.id, e.path))
  const characterEntries = shown.filter((e) => e.meshKind === 'character')
  const illustrationEntries = shown.filter((e) => e.meshKind === 'model')
  const objectEntries = shown.filter((e) => e.meshKind !== 'character' && e.meshKind !== 'model')
  const filtering = query.trim() !== ''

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
          className={cx(ROW, 'pr-9')}
        >
          <Thumb state={thumbs[entry.path]} icon={icon} />
          <span className="min-w-0 flex-1 truncate">{label}</span>
          {entry.error !== null && <ErrorBadge error={entry.error} />}
        </button>
        <span className="absolute top-1.5 right-1.5">
          <IconButton
            size="sm"
            data-testid="inventory-add-to-scene"
            label={`Add ${label} to scene`}
            tooltip={false}
            title={props.canAddToScene ? 'Add to scene' : 'Open a scene to add objects to it'}
            disabled={!props.canAddToScene}
            onClick={() => props.onAddToScene(entry)}
            icon={<IconPlus size={14} />}
            className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 disabled:invisible"
          />
        </span>
      </li>
    )
  }

  return (
    <section aria-label="Library" className="flex h-full min-h-0 flex-col bg-chrome text-body text-fg">
      <header className="flex h-11 shrink-0 items-center gap-2 pr-2 pl-4">
        <h2 className="m-0 min-w-0 flex-1 truncate text-body font-semibold">Library</h2>
      </header>
      <div className="shrink-0 px-3 pb-2">
        <label className="flex h-8 items-center gap-2 rounded-control border border-line bg-card px-2.5 text-fg-subtle shadow-xs zee-transition focus-within:border-line-strong">
          <IconSearch size={14} />
          <input
            type="search"
            data-testid="library-search"
            aria-label="Filter library"
            placeholder="Filter"
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && query) {
                e.preventDefault()
                setQuery('')
              }
            }}
            className="h-full min-w-0 flex-1 bg-transparent text-body text-fg outline-none placeholder:text-fg-subtle"
          />
        </label>
      </div>
      <ScrollFade className="min-h-0 flex-1">
        <div className="flex flex-col gap-1 px-2 pb-4">
          <Group id="scenes" title="Scenes" count={connected ? shownScenes.length : null}>
            {connection === 'loading' && <Skeleton label="Loading scenes" />}
            {connected && scenes.length === 0 && <Empty testId="library-empty-scenes">No scenes yet. Ask your agent to create one.</Empty>}
            {connected && shownScenes.length > 0 && (
              <ul aria-label="Scenes" className="m-0 flex list-none flex-col p-0">
                {shownScenes.map((entry) => {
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
                        className={ROW}
                      >
                        <Thumb state={thumbs[entry.path]} icon={<IconScene size={14} />} />
                        <span className="min-w-0 flex-1 truncate">{entry.name ?? basenameOf(entry.path)}</span>
                        {entry.error === null ? (
                          <span className="pr-1 text-label text-fg-subtle zee-numeric" title={`${entry.instances} instances`}>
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
          </Group>

          <Group id="characters" title="Characters" count={connected ? characterEntries.length : null}>
            {connected && characterEntries.length === 0 && !filtering && (
              <Empty testId="library-empty-characters">No characters yet. Ask your agent to generate one.</Empty>
            )}
            {connected && characterEntries.length > 0 && (
              <ul aria-label="Characters" className="m-0 flex list-none flex-col p-0">
                {characterEntries.map((entry) => renderRow(entry, <IconCharacter size={14} />))}
              </ul>
            )}
          </Group>

          {connected && illustrationEntries.length > 0 && (
            <Group id="illustrations" title="Illustrations" count={illustrationEntries.length}>
              <ul aria-label="Illustrations" className="m-0 flex list-none flex-col p-0">
                {illustrationEntries.map((entry) => renderRow(entry, <IconSparkles size={14} />))}
              </ul>
            </Group>
          )}

          <Group id="objects" title="Objects" count={connected ? objectEntries.length : null}>
            {connection === 'loading' && <Skeleton label="Loading objects" />}
            {connection === 'disconnected' && <Empty>No workspace connected.</Empty>}
            {connected && objectEntries.length === 0 && !filtering && (
              <Empty testId="library-empty-objects">No objects yet. Ask your agent to model one.</Empty>
            )}
            {connected && objectEntries.length > 0 && (
              <ul aria-label="Objects" className="m-0 flex list-none flex-col p-0">
                {objectEntries.map((entry) => renderRow(entry, <IconCube size={14} />))}
              </ul>
            )}
          </Group>
          {connected && filtering && shownScenes.length + shown.length === 0 && (
            <Empty>Nothing matches “{query.trim()}”.</Empty>
          )}
        </div>
      </ScrollFade>
    </section>
  )
}

function Group({ id, title, count, children }: { id: string; title: string; count: number | null; children: ReactNode }) {
  const key = `zee.ui.library.${id}`
  const [open, setOpen] = useState(() => readPref(key, true))
  const onOpenChange = (next: boolean) => {
    setOpen(next)
    writePref(key, next)
  }
  return (
    <Collapsible.Root open={open} onOpenChange={onOpenChange} className="flex flex-col pt-2">
      <header className="flex h-7 shrink-0 items-center gap-1 pr-0.5 pl-1">
        <h3 className="m-0 min-w-0 flex-1 text-label font-medium text-fg-muted">
          <Collapsible.Trigger className="group/g -mx-1 flex items-center gap-1 rounded-inner px-1 py-0.5 text-left zee-focus hover:text-fg">
            <IconChevronDown size={12} className="-rotate-90 text-fg-subtle transition-transform duration-150 ease-zee group-data-panel-open/g:rotate-0" />
            {title}
          </Collapsible.Trigger>
        </h3>
        {count !== null && <span className="text-label text-fg-subtle zee-numeric">{count}</span>}
      </header>
      <Collapsible.Panel className="zee-disclosure">
        <div>{children}</div>
      </Collapsible.Panel>
    </Collapsible.Root>
  )
}

function Thumb({ state, icon }: { state: ThumbState | undefined; icon: ReactNode }) {
  return (
    <span className="grid size-7 shrink-0 place-items-center overflow-hidden rounded-inner bg-field text-fg-subtle ring-1 ring-line ring-inset">
      {state?.status === 'ready' && state.url ? (
        <img src={state.url} alt="" draggable={false} className="size-full object-cover" />
      ) : (
        icon
      )}
    </span>
  )
}

function Empty({ testId, children }: { testId?: string; children: ReactNode }) {
  return (
    <p data-testid={testId} className="m-0 px-2 py-1.5 text-label text-fg-muted">
      {children}
    </p>
  )
}

function Skeleton({ label }: { label: string }) {
  return (
    <ul aria-busy="true" aria-label={label} className="m-0 flex list-none flex-col gap-1 p-0 py-1">
      {[0, 1, 2].map((i) => (
        <li key={i} className="flex h-9 items-center gap-2.5 px-2">
          <span className="size-7 animate-pulse rounded-inner bg-field" />
          <span className="h-3 flex-1 animate-pulse rounded-pill bg-field" />
        </li>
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
      className="grid size-4 shrink-0 place-items-center rounded-pill bg-danger text-[10px] leading-none font-bold text-white"
    >
      !
    </span>
  )
}
