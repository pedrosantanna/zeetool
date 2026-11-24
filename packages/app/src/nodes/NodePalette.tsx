import { useState } from 'react'
import { GRAPH_NODE_TYPES, type GraphNodeType } from '@zee-tool/engine'
import { GRAPH_NODES, type GraphNodeCategory } from './defs'

const CATEGORY_ORDER: { id: GraphNodeCategory; label: string }[] = [
  { id: 'input', label: 'Inputs' },
  { id: 'texture', label: 'Textures' },
  { id: 'math', label: 'Math' },
  { id: 'output', label: 'Output' },
]

export interface NodePaletteProps {
  /** The output node is offered only when the graph has none. */
  canAddOutput: boolean
  onAdd(type: GraphNodeType): void
}

function matches(type: GraphNodeType, query: string): boolean {
  if (!query) return true
  const def = GRAPH_NODES[type]
  const q = query.toLowerCase()
  return def.label.toLowerCase().includes(q) || type.includes(q) || def.category.includes(q)
}

/** Searchable list of node types; a click (or Enter on the search, for the first match) adds one. */
export function NodePalette({ canAddOutput, onAdd }: NodePaletteProps) {
  const [query, setQuery] = useState('')
  const q = query.trim()
  const types = GRAPH_NODE_TYPES.filter((t) => (t !== 'output' || canAddOutput) && matches(t, q))
  const groups = CATEGORY_ORDER.map((c) => ({ ...c, types: types.filter((t) => GRAPH_NODES[t].category === c.id) })).filter(
    (g) => g.types.length > 0,
  )

  return (
    <div className="flex w-44 shrink-0 flex-col border-r border-border bg-panel">
      <div className="p-2">
        <input
          data-testid="node-palette-search"
          aria-label="Search nodes"
          placeholder="Search nodes"
          autoComplete="off"
          spellCheck={false}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              const first = types[0]
              if (first) onAdd(first)
            } else if (e.key === 'Escape' && query) {
              // First Escape clears the search; the next one closes the node view.
              e.preventDefault()
              setQuery('')
            }
          }}
          className="h-6 w-full rounded-sm border border-transparent bg-panel-raised px-1.5 text-foreground outline-none placeholder:text-muted hover:border-border focus:border-accent"
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-1 pb-2">
        {groups.length === 0 && <p className="px-1.5 text-muted">No node matches “{q}”.</p>}
        {groups.map((g) => (
          <div key={g.id} className="mb-2">
            <h3 className="px-1.5 pb-0.5 text-[10px] font-semibold tracking-wide text-muted uppercase">{g.label}</h3>
            {g.types.map((t) => (
              <button
                key={t}
                type="button"
                data-testid={`palette-${t}`}
                title={`Add a ${GRAPH_NODES[t].label} node`}
                onClick={() => onAdd(t)}
                className="flex h-6 w-full items-center rounded-sm px-1.5 text-left text-foreground outline-none hover:bg-panel-raised focus-visible:ring-2 focus-visible:ring-accent"
              >
                {GRAPH_NODES[t].label}
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
