import type { WorkspaceIndex } from '@zee-tool/engine'

export type LibraryFileKind = 'object' | 'scene' | 'look' | 'system'
export interface LibraryLeaf { kind: LibraryFileKind; path: string; name: string; error: string | null }
export interface LibraryFolder { id: string; name: string; path: string; folders: LibraryFolder[]; leaves: LibraryLeaf[] }

const byName = (a: { name: string }, b: { name: string }) =>
  a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)

function sortFolder(f: LibraryFolder): void {
  f.folders.sort(byName)
  f.leaves.sort(byName)
  f.folders.forEach(sortFolder)
}

/** The real folder tree of the index, folders first, both sorted by name; no fixed categories. */
export function buildLibraryTree(index: Pick<WorkspaceIndex, 'objects' | 'scenes'>, extra: readonly LibraryLeaf[] = []): LibraryFolder {
  const root: LibraryFolder = { id: '', name: '', path: '', folders: [], leaves: [] }
  const add = (leaf: LibraryLeaf) => {
    const parts = leaf.path.split('/').filter(Boolean)
    let folder = root
    parts.slice(0, -1).forEach((part, i) => {
      const path = parts.slice(0, i + 1).join('/')
      let next = folder.folders.find((f) => f.path === path)
      if (!next) {
        next = { id: path, name: part, path, folders: [], leaves: [] }
        folder.folders.push(next)
      }
      folder = next
    })
    folder.leaves.push(leaf)
  }
  const base = (path: string) => path.split('/').pop() ?? path
  for (const o of index.objects) add({ kind: 'object', path: o.path, name: o.name ?? base(o.path), error: o.error })
  for (const s of index.scenes) add({ kind: 'scene', path: s.path, name: s.name ?? base(s.path), error: s.error })
  for (const e of extra) add(e)
  sortFolder(root)
  return root
}

/** Keeps the leaves whose name or path contains the query (case-insensitive) and their ancestors. */
export function filterLibraryTree(root: LibraryFolder, query: string): LibraryFolder {
  const q = query.trim().toLowerCase()
  if (!q) return root
  const walk = (f: LibraryFolder): LibraryFolder => ({
    ...f,
    folders: f.folders.map(walk).filter((x) => x.folders.length > 0 || x.leaves.length > 0),
    leaves: f.leaves.filter((l) => l.name.toLowerCase().includes(q) || l.path.toLowerCase().includes(q)),
  })
  return walk(root)
}

export function countLeaves(f: LibraryFolder): number {
  return f.leaves.length + f.folders.reduce((n, x) => n + countLeaves(x), 0)
}

export function folderIds(f: LibraryFolder, out: string[] = []): string[] {
  for (const x of f.folders) { out.push(x.id); folderIds(x, out) }
  return out
}

/** Ids of every folder above `path` (`a/b/c.json` gives `a`, `a/b`). */
export function ancestorIds(path: string): string[] {
  const parts = path.split('/').filter(Boolean)
  return parts.slice(0, -1).map((_, i) => parts.slice(0, i + 1).join('/'))
}
