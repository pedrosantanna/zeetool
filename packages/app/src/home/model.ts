import type { HomeKind } from './ThumbnailCache'

export interface HomeAsset {
  path: string
  id: string | null
  name: string | null
  kind: HomeKind
  error: string | null
  /** Code-modeled object (`mesh.kind: 'model'`): listed under Illustrations. */
  illustration?: boolean
}

/** Home's kind filter chips. Categories are exclusive: an illustration is not also listed under Objects. */
export type HomeFilter = 'all' | 'scene' | 'object' | 'character' | 'illustration'

export const HOME_FILTERS: { value: HomeFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'scene', label: 'Scenes' },
  { value: 'object', label: 'Objects' },
  { value: 'character', label: 'Characters' },
  { value: 'illustration', label: 'Illustrations' },
]

export function categoryOf(a: HomeAsset): Exclude<HomeFilter, 'all'> {
  if (a.kind === 'scene' || a.kind === 'character') return a.kind
  return a.illustration ? 'illustration' : 'object'
}

export function filterByCategory(items: HomeAsset[], filter: HomeFilter): HomeAsset[] {
  return filter === 'all' ? items : items.filter((a) => categoryOf(a) === filter)
}

export type HomeSort = 'name' | 'modified'

export function assetLabel(a: HomeAsset): string {
  const file = a.path.split('/').pop() ?? a.path
  return a.name ?? file.replace(/\.(object|scene)\.json$/, '')
}

/** Case-insensitive match of the query against the display name and the id. */
export function filterAssets(items: HomeAsset[], query: string): HomeAsset[] {
  const q = query.trim().toLowerCase()
  if (!q) return items
  return items.filter((a) => assetLabel(a).toLowerCase().includes(q) || (a.id ?? '').toLowerCase().includes(q))
}

/** By name, or by last change event (most recent first; files never changed this session keep index order). */
export function sortAssets(items: HomeAsset[], sort: HomeSort, lastEvent: Record<string, number>): HomeAsset[] {
  const indexed = items.map((a, i) => ({ a, i }))
  if (sort === 'name') {
    indexed.sort((x, y) => assetLabel(x.a).localeCompare(assetLabel(y.a)) || x.i - y.i)
  } else {
    indexed.sort((x, y) => (lastEvent[y.a.path] ?? 0) - (lastEvent[x.a.path] ?? 0) || x.i - y.i)
  }
  return indexed.map((x) => x.a)
}
