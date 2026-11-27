// Library: the real folder tree of the workspace in a runtime floating panel (panel id "library").
import * as React from 'react'
import { MagnifyingGlassIcon, PlusIcon, WarningCircleIcon, FolderSimpleIcon } from '@phosphor-icons/react'
import { PanelContentSurface, PanelIconButton, PanelSurface, PrimitiveArrowIcon, stopPanelHeaderButtonPointerDown } from '@/toolcraft/ui'
import { PanelContainer } from '@/toolcraft/runtime/react/panel-host/panel-host'
import { useToolcraftPanelBinding } from '@/toolcraft/runtime/react/panel-host/use-toolcraft-panel-binding'
import type { WorkspaceIndex } from '@zee-tool/engine'
import { SectionState, TreeControl, type TreeNode } from '../controls'
import { LibraryIcon } from './icons'
import { loadCollapsed, saveCollapsed } from './expandMemory'
import { useLibrarySearch } from './search'
import { ancestorIds, buildLibraryTree, countLeaves, folderIds, type LibraryFolder, type LibraryLeaf } from './tree'

export type { LibraryFileKind, LibraryFolder, LibraryLeaf } from './tree'

export interface LibraryPanelProps {
  connection: 'loading' | 'connected' | 'disconnected'
  index: WorkspaceIndex | null
  activePath: string | null
  thumbs: ReadonlyMap<string, string>
  onOpen(path: string): void
  /** Present only while a scene tab is active: the row shows "Add <name> to scene". */
  onAddToScene?: (leaf: LibraryLeaf) => void
  /** 8B.13 passes the systems view; absent before 8A. */
  groups?: readonly { id: string; label: string; root: LibraryFolder }[]
}

const GROUP_PREFIX = 'group:'
const rowTestId = (node: TreeNode): string | undefined => {
  const kind = node.data?.kind
  if (kind === 'folder' || kind === 'group') return 'library-folder'
  if (kind === 'scene') return 'inventory-scene-row'
  if (kind === 'system') return 'inventory-system-row'
  return 'inventory-row'
}

function toNodes(folder: LibraryFolder, p: Pick<LibraryPanelProps, 'thumbs'>, idPrefix = ''): TreeNode[] {
  const folders = folder.folders.map<TreeNode>((f) => ({
    id: `${idPrefix}${f.id}`,
    label: f.name,
    icon: <FolderSimpleIcon aria-hidden className="size-3.5 opacity-70" />,
    data: { kind: 'folder', path: f.path },
    children: toNodes(f, p, idPrefix),
  }))
  const leaves = folder.leaves.map<TreeNode>((l) => ({
    id: `${idPrefix}${l.path}`,
    label: l.name,
    icon: <LibraryIcon kind={l.kind} thumb={p.thumbs.get(l.path)} />,
    tone: l.error ? 'error' : 'default',
    title: l.error ?? l.path,
    data: { kind: l.kind, path: l.path },
  }))
  return [...folders, ...leaves]
}

/** The panel's content without the floating shell: search, tree and the empty, loading, error states. */
export function LibraryPanelBody(p: LibraryPanelProps): React.JSX.Element {
  const { index, groups } = p
  const root = React.useMemo(() => (index ? buildLibraryTree(index) : null), [index])
  const { query, setQuery, filtered } = useLibrarySearch(root)
  const [collapsed, setCollapsed] = React.useState<Set<string>>(loadCollapsed)
  const listRef = React.useRef<HTMLDivElement>(null)

  const sources = React.useMemo(() => {
    if (groups && groups.length > 0) return groups.map((g) => ({ id: `${GROUP_PREFIX}${g.id}`, label: g.label, root: g.root, prefix: `${g.id}|` }))
    return filtered ? [{ id: '', label: '', root: filtered, prefix: '' }] : []
  }, [groups, filtered])

  const leavesByPath = React.useMemo(() => {
    const m = new Map<string, LibraryLeaf>()
    const walk = (f: LibraryFolder) => { f.leaves.forEach((l) => m.set(l.path, l)); f.folders.forEach(walk) }
    sources.forEach((s) => walk(s.root))
    return m
  }, [sources])

  const nodes = React.useMemo<TreeNode[]>(() => {
    if (groups && groups.length > 0) {
      return sources.map((s) => ({
        id: s.id, label: s.label, data: { kind: 'group' }, children: toNodes(s.root, p, s.prefix),
      }))
    }
    return sources[0] ? toNodes(sources[0].root, p) : []
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sources, groups, p.thumbs])

  const allFolders = React.useMemo(() => {
    const ids: string[] = []
    const visit = (ns: readonly TreeNode[]) => ns.forEach((n) => { if (n.children?.length) { ids.push(n.id); visit(n.children) } })
    visit(nodes)
    return ids
  }, [nodes])

  const searching = query.trim() !== ''
  const expanded = React.useMemo(() => new Set(searching ? allFolders : allFolders.filter((id) => !collapsed.has(id))), [allFolders, collapsed, searching])
  const onExpandedChange = (next: Set<string>) => {
    if (searching) return
    const nextCollapsed = new Set(allFolders.filter((id) => !next.has(id)))
    setCollapsed(nextCollapsed)
    saveCollapsed(nextCollapsed)
  }

  const prefixOf = (path: string) => (groups && groups.length > 0 ? sources.find((s) => leavesByPathIn(s.root, path))?.prefix ?? '' : '')
  const selectedId = p.activePath ? `${prefixOf(p.activePath)}${p.activePath}` : null

  // Reveal the active document: open its ancestors, then scroll its row into view.
  React.useEffect(() => {
    if (!p.activePath) return
    const ancestors = ancestorIds(p.activePath)
    setCollapsed((c) => {
      if (!ancestors.some((a) => c.has(a))) return c
      const n = new Set(c)
      ancestors.forEach((a) => n.delete(a))
      saveCollapsed(n)
      return n
    })
  }, [p.activePath])
  React.useEffect(() => {
    if (!p.activePath) return
    const el = [...(listRef.current?.querySelectorAll<HTMLElement>('[data-path]') ?? [])].find((e) => e.dataset.path === p.activePath)
    el?.scrollIntoView?.({ block: 'nearest' })
  }, [p.activePath, nodes, collapsed])

  const select = (id: string) => {
    const bare = id.includes('|') ? id.slice(id.indexOf('|') + 1) : id
    const leaf = leavesByPath.get(bare)
    if (leaf) { p.onOpen(leaf.path); return }
    const next = new Set(expanded)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    onExpandedChange(next)
  }

  const trailing = (node: TreeNode): React.ReactNode => {
    const leaf = node.data?.path ? leavesByPath.get(node.data.path) : undefined
    if (!leaf) return null
    return (
      <>
        {leaf.error ? (
          <span className="inline-flex shrink-0 text-[color:var(--destructive,#dc2626)]" data-testid="inventory-error" title={leaf.error}>
            <WarningCircleIcon aria-label={`Error in ${leaf.name}`} className="size-3.5" role="img" />
          </span>
        ) : null}
        {p.onAddToScene && leaf.kind === 'object' && !leaf.error ? (
          <button
            aria-label={`Add ${leaf.name} to scene`}
            className="inline-flex size-6 shrink-0 items-center justify-center rounded-md opacity-0 outline-none hover:bg-[color:color-mix(in_oklab,var(--foreground)_10%,transparent)] hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-1"
            data-testid="inventory-add-to-scene"
            onClick={() => p.onAddToScene?.(leaf)}
            title={`Add ${leaf.name} to scene`}
            type="button"
          >
            <PlusIcon aria-hidden className="size-3.5" />
          </button>
        ) : null}
      </>
    )
  }

  let state: React.ReactNode = null
  if (!index) {
    state = p.connection === 'disconnected'
      ? <SectionState message="Workspace not connected. Start `zee-tool dev`." state="error" testId="library-disconnected" />
      : <SectionState message="Connecting to workspace…" state="loading" testId="library-loading" />
  } else if (root && countLeaves(root) === 0 && !(groups && groups.length > 0)) {
    state = <SectionState message="No files in the workspace yet." state="empty" testId="library-empty" />
  } else if (searching && nodes.length === 0) {
    state = <SectionState message={`No results for “${query.trim()}”`} state="empty" testId="library-no-results" />
  }

  return (
    <div className="flex min-h-0 flex-col" data-connection={p.connection}>
      <label className="relative mx-1 mt-1 flex h-7 items-center">
        <MagnifyingGlassIcon aria-hidden className="pointer-events-none absolute left-2 size-3.5 opacity-60" />
        <input
          aria-label="Search library"
          className="h-7 w-full min-w-0 rounded-md bg-[color:color-mix(in_oklab,var(--foreground)_7%,transparent)] pr-2 pl-7 text-xs text-[color:var(--foreground)] outline-none placeholder:opacity-50 focus-visible:ring-1"
          data-testid="library-search"
          disabled={!index}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Escape' && query) { e.stopPropagation(); setQuery('') } }}
          placeholder="Search"
          type="search"
          value={query}
        />
      </label>
      {p.connection === 'disconnected' && index ? (
        <div className="px-2 pt-1 text-xs text-[color:var(--destructive,#dc2626)]" data-testid="library-disconnected" role="status">Disconnected; showing the last known files.</div>
      ) : null}
      <div className="min-h-0 overflow-y-auto p-1" ref={listRef}>
        {state ?? (
          <TreeControl
            empty=""
            expanded={expanded}
            nodes={nodes}
            onExpandedChange={onExpandedChange}
            onSelect={select}
            rowTestId={rowTestId}
            selected={selectedId}
            testId="library-tree"
            trailing={trailing}
          />
        )}
      </div>
    </div>
  )
}

function leavesByPathIn(folder: LibraryFolder, path: string): boolean {
  return folder.leaves.some((l) => l.path === path) || folder.folders.some((f) => leavesByPathIn(f, path))
}

export function LibraryPanel(props: LibraryPanelProps): React.JSX.Element {
  const binding = useToolcraftPanelBinding({ panelId: 'library' })
  const collapsedPanel = binding.panelState.collapsed ?? false
  return (
    <PanelContainer onPanelStateChange={binding.onPanelStateChange} panelState={binding.panelState} panelType="library" placement="floating">
      <PanelSurface className="pointer-events-auto flex max-h-[calc(100dvh-4rem)] w-[240px] flex-col overflow-hidden rounded-lg p-0" data-panel-id="library">
        <div className="flex h-9 shrink-0 touch-none items-center justify-between gap-3 pr-1 pl-3 hover:cursor-grab active:cursor-grabbing" data-panel-drag-handle="">
          <p className="m-0 truncate text-xs-plus font-medium text-[color:var(--foreground)]">Library</p>
          <PanelIconButton label={collapsedPanel ? 'Expand library' : 'Collapse library'} onClick={() => binding.onPanelStateChange({ collapsed: !collapsedPanel })} onPointerDown={stopPanelHeaderButtonPointerDown}>
            <PrimitiveArrowIcon direction={collapsedPanel ? 'down' : 'up'} />
          </PanelIconButton>
        </div>
        {collapsedPanel ? null : (
          <PanelContentSurface>
            <LibraryPanelBody {...props} />
          </PanelContentSurface>
        )}
      </PanelSurface>
    </PanelContainer>
  )
}
