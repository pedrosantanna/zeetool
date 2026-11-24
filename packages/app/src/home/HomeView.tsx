import { useEffect, useMemo, useState } from 'react'
import type { ObjectIndexEntry, SceneIndexEntry, WorkspaceEvent } from '@zee-tool/engine'
import type { Connection } from '../components/Inventory'
import { subscribe } from '../workspace/client'
import { ThumbnailQueue, type HomeKind, type ThumbState, type ThumbnailDeps } from './ThumbnailCache'
import { assetLabel, filterAssets, sortAssets, type HomeAsset, type HomeSort } from './model'
import { OffscreenThumbnailer, createThumbnailDeps } from './thumbRender'

export interface HomeViewProps {
  connection: Connection
  entries: ObjectIndexEntry[]
  scenes: SceneIndexEntry[]
  /** Whether the Home tab is the active one (the view stays mounted so thumbnails keep rendering). */
  active: boolean
  onOpenObject(path: string): void
  onOpenScene(path: string): void
  /** Test seam: thumbnail I/O. Default: one offscreen Stage plus the workspace client. */
  thumbnails?: ThumbnailDeps
}

const KIND_LABEL: Record<HomeKind, string> = { object: 'Object', scene: 'Scene', character: 'Character' }
const SECTIONS: { kind: HomeKind; title: string }[] = [
  { kind: 'scene', title: 'Scenes' },
  { kind: 'object', title: 'Objects' },
  { kind: 'character', title: 'Characters' },
]

export function HomeView({ connection, entries, scenes, active, onOpenObject, onOpenScene, thumbnails }: HomeViewProps) {
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<HomeSort>('name')
  const [thumbs, setThumbs] = useState<Record<string, ThumbState>>({})
  const [lastEvent, setLastEvent] = useState<Record<string, number>>({})
  const [queue, setQueue] = useState<ThumbnailQueue | null>(null)

  // ONE queue (and one hidden Stage) for the app's lifetime; cancelled when the view unmounts.
  useEffect(() => {
    const thumbnailer = thumbnails ? null : new OffscreenThumbnailer()
    const q = new ThumbnailQueue(thumbnails ?? createThumbnailDeps(thumbnailer!), (path, state) =>
      setThumbs((m) => ({ ...m, [path]: state })),
    )
    setQueue(q)
    return () => {
      q.cancel()
      thumbnailer?.dispose()
      setQueue(null)
    }
  }, [thumbnails])

  const assets = useMemo<HomeAsset[]>(
    () => [
      ...scenes.map((e): HomeAsset => ({ path: e.path, id: e.id, name: e.name, kind: 'scene', error: e.error })),
      ...entries.map((e): HomeAsset => ({ path: e.path, id: e.id, name: e.name, kind: thumbs[e.path]?.kind ?? (e.meshKind === 'character' ? 'character' : 'object'), error: e.error })),
    ],
    [entries, scenes, thumbs],
  )

  // Request a thumbnail for every valid file that has none yet.
  useEffect(() => {
    if (!queue || connection !== 'connected') return
    for (const a of assets) if (a.error === null && !thumbs[a.path]) queue.request(a.path)
  }, [queue, connection, assets, thumbs])

  // Changes re-render the file's thumbnail (an object change also refreshes every scene that may use it).
  useEffect(
    () =>
      subscribe((event: WorkspaceEvent) => {
        if (event.type !== 'object-changed' && event.type !== 'scene-changed') return
        const now = Date.now()
        setLastEvent((m) => ({ ...m, [event.path]: now }))
        queue?.request(event.path)
        if (event.type === 'object-changed') for (const s of scenes) if (s.error === null) queue?.request(s.path)
      }),
    [queue, scenes],
  )

  const visible = useMemo(() => sortAssets(filterAssets(assets, query), sort, lastEvent), [assets, query, sort, lastEvent])
  const connected = connection === 'connected'

  return (
    <div
      data-testid="home"
      hidden={!active}
      aria-hidden={!active}
      className="absolute inset-x-0 top-9 bottom-0 z-10 flex flex-col overflow-hidden bg-background"
    >
      <div className="flex shrink-0 items-center gap-2 border-b border-border px-4 py-2">
        <input
          type="search"
          data-testid="home-search"
          aria-label="Search assets"
          placeholder="Search by name or id"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="h-6 w-64 rounded-sm bg-panel-raised px-2 text-foreground outline-none placeholder:text-muted focus-visible:ring-2 focus-visible:ring-accent"
        />
        <label className="ml-auto flex items-center gap-1.5 text-muted">
          Sort
          <select
            data-testid="home-sort"
            value={sort}
            onChange={(e) => setSort(e.target.value as HomeSort)}
            className="h-6 rounded-sm bg-panel-raised px-1 text-foreground outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <option value="name">Name</option>
            <option value="modified">Last change</option>
          </select>
        </label>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {connection === 'loading' && <p className="text-muted">Connecting to workspace…</p>}
        {connection === 'disconnected' && (
          <p data-testid="workspace-disconnected" className="text-muted">
            No workspace connected. Run <code className="font-mono text-foreground">npx zee-tool dev</code> from a folder with a
            zee/ workspace.
          </p>
        )}
        {connected && assets.length === 0 && (
          <p data-testid="home-empty" className="text-muted">
            Nothing here yet. Run <code className="font-mono text-foreground">npx zee-tool init</code> to create a workspace with
            examples, or add a <code className="font-mono text-foreground">*.object.json</code> under{' '}
            <code className="font-mono text-foreground">zee/objects/</code>.
          </p>
        )}
        {connected && assets.length > 0 && visible.length === 0 && (
          <p data-testid="home-no-match" className="text-muted">No assets match “{query}”.</p>
        )}
        {SECTIONS.map(({ kind, title }) => {
          const items = visible.filter((a) => a.kind === kind)
          if (items.length === 0) return null
          return (
            <section key={kind} aria-label={title} className="mb-5">
              <h2 className="mb-2 text-[11px] font-semibold tracking-wide text-muted uppercase">
                {title} <span className="tabular-nums">{items.length}</span>
              </h2>
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(176px,1fr))] gap-3">
                {items.map((a) => (
                  <li key={a.path}>
                    <Card
                      asset={a}
                      state={thumbs[a.path]}
                      onOpen={() => (a.path.endsWith('.scene.json') ? onOpenScene(a.path) : onOpenObject(a.path))}
                    />
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
      </div>
    </div>
  )
}

function Card({ asset, state, onOpen }: { asset: HomeAsset; state: ThumbState | undefined; onOpen(): void }) {
  const error = asset.error ?? (state?.status === 'error' ? state.error! : null)
  return (
    <button
      type="button"
      data-testid="home-card"
      data-path={asset.path}
      data-error={error !== null || undefined}
      title={error ?? asset.path}
      onClick={onOpen}
      className="flex w-full flex-col overflow-hidden rounded-md border border-border bg-panel text-left outline-none hover:bg-panel-raised focus-visible:ring-2 focus-visible:ring-accent data-[error]:border-danger/60"
    >
      <div className="relative grid aspect-square w-full place-items-center bg-background">
        {state?.status === 'ready' && state.url ? (
          <img data-testid="home-thumb" src={state.url} alt="" draggable={false} className="size-full object-contain" />
        ) : error ? (
          <p data-testid="home-thumb" data-placeholder="error" className="max-h-full overflow-hidden p-2 text-[11px] break-words text-danger">
            {error}
          </p>
        ) : (
          <span data-testid="home-thumb" data-placeholder="loading" className="text-[11px] text-muted">
            {asset.error === null ? 'Rendering…' : ''}
          </span>
        )}
      </div>
      <div className="flex items-center gap-1.5 px-2 py-1.5">
        <span className="min-w-0 flex-1 truncate text-foreground">{assetLabel(asset)}</span>
        {error !== null && (
          <span className="shrink-0 rounded-xs bg-danger-surface px-1 text-[10px] text-danger" data-testid="home-card-error">
            Error
          </span>
        )}
        <span className="shrink-0 rounded-xs bg-panel-raised px-1 text-[10px] text-muted">{KIND_LABEL[asset.kind]}</span>
      </div>
    </button>
  )
}
