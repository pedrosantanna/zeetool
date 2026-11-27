import * as React from 'react'
import { PrimitiveArrowIcon } from '@/toolcraft/ui'
import { SectionState } from './SectionState'
import { ROW_CLASS, useRowState } from './ListControl'

export interface TreeNode {
  id: string
  label: string
  icon?: React.ReactNode
  children?: TreeNode[]
  tone?: 'default' | 'muted' | 'error' | 'accent'
  title?: string
  data?: Record<string, string>
}

const TONE: Record<NonNullable<TreeNode['tone']>, string> = {
  default: '',
  muted: 'opacity-60',
  error: 'text-[color:var(--destructive,#dc2626)]',
  accent: 'text-[color:var(--primary,currentColor)]',
}

export interface TreeControlProps {
  nodes: readonly TreeNode[]
  expanded: ReadonlySet<string>
  onExpandedChange(next: Set<string>): void
  selected?: string | null
  onSelect?(id: string): void
  onActivate?(id: string): void
  trailing?(node: TreeNode): React.ReactNode
  empty: string
  testId: string
  /** One test id for every row, or a function that picks it per node. */
  rowTestId?: string | ((node: TreeNode) => string | undefined)
}

interface Flat { node: TreeNode; depth: number; parent: string | null }

function flatten(nodes: readonly TreeNode[], expanded: ReadonlySet<string>, depth = 0, parent: string | null = null, out: Flat[] = []): Flat[] {
  for (const node of nodes) {
    out.push({ node, depth, parent })
    if (node.children?.length && expanded.has(node.id)) flatten(node.children, expanded, depth + 1, node.id, out)
  }
  return out
}

function Row({ f, p, tabbable, setRef }: { f: Flat; p: TreeControlProps; tabbable: boolean; setRef(id: string, el: HTMLDivElement | null): void }) {
  const { attrs, handlers } = useRowState()
  const { node, depth } = f
  const hasChildren = Boolean(node.children?.length)
  const open = p.expanded.has(node.id)
  const toggle = () => {
    const next = new Set(p.expanded)
    if (open) next.delete(node.id)
    else next.add(node.id)
    p.onExpandedChange(next)
  }
  const rowTestId = typeof p.rowTestId === 'function' ? p.rowTestId(node) : p.rowTestId
  const dataAttrs = Object.fromEntries(Object.entries(node.data ?? {}).map(([k, v]) => [`data-${k}`, v]))
  return (
    <div className="flex min-w-0 items-center gap-1">
      <div
        {...attrs}
        {...handlers}
        {...dataAttrs}
        aria-expanded={hasChildren ? open : undefined}
        aria-level={depth + 1}
        aria-selected={p.selected === node.id}
        className={`${ROW_CLASS} cursor-default ${TONE[node.tone ?? 'default']}`}
        data-id={node.id}
        data-testid={rowTestId}
        data-tone={node.tone ?? 'default'}
        onClick={() => p.onSelect?.(node.id)}
        onDoubleClick={() => p.onActivate?.(node.id)}
        ref={(el) => setRef(node.id, el)}
        role="treeitem"
        style={{ paddingLeft: 8 + depth * 14 }}
        tabIndex={tabbable ? 0 : -1}
        title={node.title}
      >
        {hasChildren ? (
          <span
            aria-hidden
            className="inline-flex size-3.5 shrink-0 items-center justify-center"
            data-testid={rowTestId ? `${rowTestId}-toggle` : undefined}
            onClick={(e) => { e.stopPropagation(); toggle() }}
          >
            <PrimitiveArrowIcon direction={open ? 'down' : 'right'} />
          </span>
        ) : (
          <span aria-hidden className="size-3.5 shrink-0" />
        )}
        {node.icon ? <span className="inline-flex shrink-0 items-center">{node.icon}</span> : null}
        <span className="min-w-0 flex-1 truncate">{node.label}</span>
      </div>
      {p.trailing?.(node)}
    </div>
  )
}

/** A tree with expand state (Left, Right, Up, Down, Home, End, Enter), icons, selection and per-row tone. */
export function TreeControl(p: TreeControlProps): React.JSX.Element {
  const refs = React.useRef(new Map<string, HTMLDivElement | null>())
  const [active, setActive] = React.useState<string | null>(null)
  if (p.nodes.length === 0) return <SectionState message={p.empty} state="empty" testId={p.testId} />
  const flat = flatten(p.nodes, p.expanded)
  const tabbableId = flat.some((f) => f.node.id === active) ? active : flat.some((f) => f.node.id === p.selected) ? p.selected : flat[0]!.node.id
  const focusId = (id: string | undefined) => {
    if (!id) return
    setActive(id)
    refs.current.get(id)?.focus()
  }
  return (
    <div
      className="flex min-w-0 flex-col gap-px"
      data-testid={p.testId}
      onKeyDown={(e) => {
        const cur = flat.findIndex((f) => refs.current.get(f.node.id) === document.activeElement)
        if (cur < 0) return
        const f = flat[cur]!
        const hasChildren = Boolean(f.node.children?.length)
        const open = p.expanded.has(f.node.id)
        const setOpen = (v: boolean) => {
          const next = new Set(p.expanded)
          if (v) next.add(f.node.id)
          else next.delete(f.node.id)
          p.onExpandedChange(next)
        }
        if (e.key === 'ArrowDown') { e.preventDefault(); focusId(flat[cur + 1]?.node.id) }
        else if (e.key === 'ArrowUp') { e.preventDefault(); focusId(flat[cur - 1]?.node.id) }
        else if (e.key === 'Home') { e.preventDefault(); focusId(flat[0]?.node.id) }
        else if (e.key === 'End') { e.preventDefault(); focusId(flat[flat.length - 1]?.node.id) }
        else if (e.key === 'ArrowRight') {
          e.preventDefault()
          if (hasChildren && !open) setOpen(true)
          else if (hasChildren) focusId(f.node.children![0]!.id)
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault()
          if (hasChildren && open) setOpen(false)
          else if (f.parent) focusId(f.parent)
        } else if (e.key === 'Enter') {
          e.preventDefault()
          p.onSelect?.(f.node.id)
          p.onActivate?.(f.node.id)
        }
      }}
      role="tree"
    >
      {flat.map((f) => (
        <Row f={f} key={f.node.id} p={p} setRef={(id, el) => { refs.current.set(id, el) }} tabbable={f.node.id === tabbableId} />
      ))}
    </div>
  )
}
