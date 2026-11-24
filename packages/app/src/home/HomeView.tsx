import { useMemo, useState, type ReactNode } from 'react'
import type { ObjectIndexEntry, SceneIndexEntry } from '@zee-tool/engine'
import type { Connection } from '../components/Library'
import type { ThumbState, ThumbnailDeps } from './ThumbnailCache'
import { HOME_FILTERS, assetLabel, categoryOf, filterAssets, filterByCategory, sortAssets, type HomeAsset, type HomeFilter, type HomeSort } from './model'
import { useThumbnails, type Thumbnails } from './useThumbnails'
import { ChipGroup, IconSearch, Select, cx } from '../ui'

export interface HomeViewProps {
  connection: Connection
  entries: ObjectIndexEntry[]
  scenes: SceneIndexEntry[]
  /** Whether the Home tab is the active one (the view stays mounted so thumbnails keep rendering). */
  active: boolean
  onOpenObject(path: string): void
  onOpenScene(path: string): void
  /** Thumbnails owned by the app (shared with the Library). Omitted: this view runs its own queue. */
  shared?: Thumbnails
  /** Test seam: thumbnail I/O for the view's own queue. */
  thumbnails?: ThumbnailDeps
}

const CATEGORY_LABEL: Record<Exclude<HomeFilter, 'all'>, string> = {
  scene: 'Scene',
  object: 'Object',
  character: 'Character',
  illustration: 'Illustration',
}

const SECTIONS: { category: Exclude<HomeFilter, 'all'>; title: string }[] = [
  { category: 'scene', title: 'Scenes' },
  { category: 'character', title: 'Characters' },
  { category: 'illustration', title: 'Illustrations' },
  { category: 'object', title: 'Objects' },
]

/**
 * The pinned Home tab: a gallery of every asset with thumbnails, kind filters and search. Assets are made by
 * the user's agent (it writes files into `zee/`), so there is no New menu; the empty state says how.
 */
export function HomeView(props: HomeViewProps) {
  const { connection, entries, scenes, active, onOpenObject, onOpenScene, shared, thumbnails } = props
  const own = useThumbnails({ connection, entries, scenes, deps: thumbnails, enabled: !shared })
  const { thumbs, lastEvent } = shared ?? own
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<HomeSort>('name')
  const [filter, setFilter] = useState<HomeFilter>('all')

  const assets = useMemo<HomeAsset[]>(
    () => [
      ...scenes.map((e): HomeAsset => ({ path: e.path, id: e.id, name: e.name, kind: 'scene', error: e.error })),
      ...entries.map(
        (e): HomeAsset => ({
          path: e.path,
          id: e.id,
          name: e.name,
          kind: thumbs[e.path]?.kind ?? (e.meshKind === 'character' ? 'character' : 'object'),
          error: e.error,
          illustration: e.meshKind === 'model',
        }),
      ),
    ],
    [entries, scenes, thumbs],
  )

  const searched = useMemo(() => sortAssets(filterAssets(assets, query), sort, lastEvent), [assets, query, sort, lastEvent])
  const visible = useMemo(() => filterByCategory(searched, filter), [searched, filter])
  const counts = useMemo(() => {
    const c: Record<HomeFilter, number> = { all: searched.length, scene: 0, object: 0, character: 0, illustration: 0 }
    for (const a of searched) c[categoryOf(a)]++
    return c
  }, [searched])
  const connected = connection === 'connected'
  /** An empty workspace hides search and filters: there is nothing to narrow down yet. */
  const empty = connected && assets.length === 0

  return (
    <div
      data-testid="home"
      hidden={!active}
      aria-hidden={!active}
      className="absolute inset-0 z-10 flex flex-col overflow-hidden bg-card text-body text-fg"
    >
      <div className="flex shrink-0 flex-col gap-4 px-8 pt-7 pb-4">
        <div className="flex items-center gap-3">
          <h1 className="m-0 flex-1 text-heading font-semibold tracking-tight">Home</h1>
          {!empty && (
            <label className="flex h-8 w-64 items-center gap-2 rounded-control border border-line bg-card px-2.5 text-fg-subtle shadow-xs zee-transition focus-within:border-line-strong">
              <IconSearch size={14} />
              <input
                type="search"
                data-testid="home-search"
                aria-label="Search assets"
                placeholder="Search by name or id"
                autoComplete="off"
                spellCheck={false}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="h-full min-w-0 flex-1 bg-transparent text-body text-fg outline-none placeholder:text-fg-subtle"
              />
            </label>
          )}
        </div>
        {!empty && (
          <div className="flex items-center gap-3">
            <ChipGroup
              label="Kind"
              value={filter}
              onChange={setFilter}
              options={HOME_FILTERS.map((f) => ({ ...f, count: connected ? counts[f.value] : undefined }))}
              className="flex-1"
            />
            <Select<HomeSort>
              label="Sort"
              testId="home-sort"
              size="sm"
              value={sort}
              onChange={setSort}
              options={[
                { value: 'name', label: 'Name' },
                { value: 'modified', label: 'Last change' },
              ]}
            />
          </div>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-8 pb-8">
        {connection === 'loading' && <Grid>{[0, 1, 2, 3, 4, 5].map((i) => <CardSkeleton key={i} />)}</Grid>}
        {connection === 'disconnected' && (
          <Message testId="workspace-disconnected">
            No workspace connected. Run <code className="font-mono text-fg">npx zee-tool dev</code> from a folder with a zee/
            workspace.
          </Message>
        )}
        {connected && assets.length === 0 && <EmptyWorkspace />}
        {connected && assets.length > 0 && visible.length === 0 && (
          <Message testId="home-no-match">
            {query.trim() ? `No assets match “${query}”.` : EMPTY_KIND[filter as Exclude<HomeFilter, 'all'>]}
          </Message>
        )}
        {SECTIONS.map(({ category, title }) => {
          const items = visible.filter((a) => categoryOf(a) === category)
          if (items.length === 0) return null
          return (
            <section key={category} aria-label={title} className="pt-3 pb-5">
              {filter === 'all' && (
                <h2 className="m-0 mb-3 flex items-baseline gap-2 text-title font-semibold">
                  {title}
                  <span className="text-label font-normal text-fg-subtle zee-numeric">{items.length}</span>
                </h2>
              )}
              <Grid>
                {items.map((a) => (
                  <li key={a.path}>
                    <AssetCard
                      asset={a}
                      state={thumbs[a.path]}
                      onOpen={() => (a.path.endsWith('.scene.json') ? onOpenScene(a.path) : onOpenObject(a.path))}
                    />
                  </li>
                ))}
              </Grid>
            </section>
          )
        })}
      </div>
    </div>
  )
}

/** "No characters yet" and friends, for a kind chip with nothing under it. */
const EMPTY_KIND: Record<Exclude<HomeFilter, 'all'>, string> = {
  scene: 'No scenes yet. Ask your agent to create one.',
  character: 'No characters yet. Ask your agent to generate one.',
  illustration: 'No illustrations yet. Ask your agent to model one in code.',
  object: 'No objects yet. Ask your agent to model one.',
}

const SKILLS: { name: string; what: string }[] = [
  { name: 'zee-object', what: 'an object: mesh, materials and its own animations' },
  { name: 'zee-scene', what: 'a scene: instances, camera, lights and a timeline' },
  { name: 'zee-character', what: 'a rigged character with walk and idle loops' },
]

/** Connected workspace with no assets: creation happens through the agent, so say how to ask for it. */
function EmptyWorkspace() {
  return (
    <div data-testid="home-empty" className="flex min-h-full items-center justify-center py-10">
      <div className="flex w-full max-w-[460px] flex-col gap-5">
        <div className="flex flex-col gap-2">
          <h2 className="m-0 text-title font-semibold text-fg">Nothing in this workspace yet</h2>
          <p className="m-0 text-body text-fg-muted">
            Ask your agent for an asset. It writes objects and scenes into <code className="font-mono text-fg">zee/</code>, and each one
            shows up here as soon as the file is saved. Open it to fine-tune, render or export.
          </p>
        </div>
        <figure className="m-0 flex flex-col gap-1.5 rounded-card bg-chrome px-4 py-3 ring-1 ring-line ring-inset">
          <figcaption className="text-label text-fg-subtle">For example</figcaption>
          <p className="m-0 text-body text-fg">“Model a ceramic mug with a matte glaze and put it in a product shot.”</p>
        </figure>
        <div className="flex flex-col gap-2">
          <p className="m-0 text-label text-fg-muted">The agent works through these skills:</p>
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
            {SKILLS.map((s) => (
              <li key={s.name} className="flex items-baseline gap-3 text-body">
                <code className="w-28 shrink-0 font-mono text-label text-fg">{s.name}</code>
                <span className="text-fg-muted">{s.what}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  )
}

function Grid({ children }: { children: ReactNode }) {
  return <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(184px,1fr))] gap-4 p-0">{children}</ul>
}

function Message({ testId, children }: { testId: string; children: ReactNode }) {
  return (
    <p data-testid={testId} className="m-0 max-w-lg py-6 text-body text-fg-muted">
      {children}
    </p>
  )
}

function CardSkeleton() {
  return (
    <li aria-hidden className="flex flex-col gap-2">
      <span className="aspect-[4/3] animate-pulse rounded-card bg-field" />
      <span className="h-3 w-2/3 animate-pulse rounded-pill bg-field" />
    </li>
  )
}

function AssetCard({ asset, state, onOpen }: { asset: HomeAsset; state: ThumbState | undefined; onOpen(): void }) {
  const error = asset.error ?? (state?.status === 'error' ? state.error! : null)
  return (
    <button
      type="button"
      data-testid="home-card"
      data-path={asset.path}
      data-error={error !== null || undefined}
      title={error ?? asset.path}
      onClick={onOpen}
      className="group flex w-full flex-col gap-2 rounded-card text-left zee-focus"
    >
      <div
        className={cx(
          'relative grid aspect-[4/3] w-full place-items-center overflow-hidden rounded-card bg-chrome ring-1 ring-line ring-inset zee-transition group-hover:ring-line-strong group-active:scale-[0.99]',
          error !== null && 'bg-danger-soft ring-danger/40',
        )}
      >
        {state?.status === 'ready' && state.url ? (
          <img
            data-testid="home-thumb"
            src={state.url}
            alt=""
            draggable={false}
            className="size-full object-contain p-2 transition-transform duration-180 ease-zee group-hover:scale-[1.03]"
          />
        ) : error ? (
          <p data-testid="home-thumb" data-placeholder="error" className="m-0 max-h-full overflow-hidden p-3 text-label break-words text-danger">
            {error}
          </p>
        ) : (
          <span data-testid="home-thumb" data-placeholder="loading" className="text-label text-fg-subtle">
            {asset.error === null ? 'Rendering…' : ''}
          </span>
        )}
      </div>
      <div className="flex min-w-0 items-center gap-2 px-0.5">
        <span className="min-w-0 flex-1 truncate text-body font-medium text-fg">{assetLabel(asset)}</span>
        {error !== null ? (
          <span className="shrink-0 rounded-pill bg-danger-soft px-1.5 text-caption font-medium text-danger" data-testid="home-card-error">
            Error
          </span>
        ) : (
          <span className="shrink-0 text-label text-fg-subtle">{CATEGORY_LABEL[categoryOf(asset)]}</span>
        )}
      </div>
    </button>
  )
}
