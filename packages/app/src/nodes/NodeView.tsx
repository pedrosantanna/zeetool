import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { graphIssues, type GraphNodeType, type ShaderGraph } from '@zee-tool/engine'
import { isTypingTarget } from '../keyboard'
import { NodeCanvas, NODE_WIDTH, clampZoom, type Selection, type View } from './NodeCanvas'
import { NodePalette } from './NodePalette'
import { graphReducer, nextNodeId, type GraphAction } from './graphReducer'

export interface NodeViewProps {
  /** Id of the graph material being edited (shown in the title bar). */
  materialId: string
  /** The graph as shown: the live gesture value, else the committed one. */
  graph: ShaderGraph
  /** The latest graph without waiting for a render (edits are applied to it). */
  current(): ShaderGraph
  /** Every live change (wired to the material gesture, so the Stage previews it). */
  onLive(next: ShaderGraph): void
  /** Ends the gesture; a commit is recorded in the history as `label`. */
  onEnd(mode: 'commit' | 'cancel', label?: string): void
  /** From the Stage's last MaterialReport: `Graph failed: …` and the node it points at. */
  error: string | null
  errorNodeId: string | null
  warnings: string[]
  onClose(): void
}

const NODE_PREFIX = /^node ([^:\s]+): /

/** `Graph failed: node mix: input b expects …` → `input b expects …` */
function nodeMessage(message: string): string {
  return message.replace(/^Graph failed: /, '').replace(NODE_PREFIX, '')
}

/** A view that shows the graph's nodes from the top-left, zoomed out to fit when the canvas is known. */
function fitView(graph: ShaderGraph, canvas: HTMLElement | null): View {
  if (graph.nodes.length === 0) return { x: 40, y: 40, zoom: 1 }
  const xs = graph.nodes.map((n) => n.position[0])
  const ys = graph.nodes.map((n) => n.position[1])
  const minX = Math.min(...xs)
  const minY = Math.min(...ys)
  const w = Math.max(...xs) + NODE_WIDTH - minX
  const h = Math.max(...ys) + 240 - minY
  const cw = canvas?.clientWidth ?? 0
  const ch = canvas?.clientHeight ?? 0
  if (cw === 0 || ch === 0) return { x: 40 - minX, y: 40 - minY, zoom: 1 }
  const zoom = clampZoom(Math.min(1, (cw - 80) / w, (ch - 80) / h))
  return { zoom, x: (cw - w * zoom) / 2 - minX * zoom, y: Math.max(40, (ch - h * zoom) / 2) - minY * zoom }
}

const ICON_BUTTON =
  'grid size-6 place-items-center rounded-sm text-muted outline-none hover:bg-panel-raised hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent'

/**
 * The shader node view: an overlay over the viewport area with a node palette and a pan/zoom canvas.
 * Edits are pure `graphReducer` actions applied live; each gesture ends in one labeled commit.
 */
export function NodeView(props: NodeViewProps) {
  const { graph } = props
  const latest = useRef(props)
  latest.current = props
  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLDivElement>(null)
  const [view, setView] = useState<View>({ x: 40, y: 40, zoom: 1 })
  const [selection, setSelection] = useState<Selection>(null)
  const selectionRef = useRef(selection)
  selectionRef.current = selection
  const [spaceHeld, setSpaceHeld] = useState(false)
  const [maximized, setMaximized] = useState(false)
  const added = useRef(0)

  useLayoutEffect(() => {
    setView(fitView(latest.current.graph, canvasRef.current))
  }, [])

  const apply = (action: GraphAction): boolean => {
    const cur = latest.current.current()
    const next = graphReducer(cur, action)
    if (next === cur) return false
    latest.current.onLive(next)
    return true
  }
  const end = (mode: 'commit' | 'cancel', label?: string) => latest.current.onEnd(mode, label)
  const commit = (action: GraphAction, label: string): boolean => {
    if (!apply(action)) return false
    end('commit', label)
    return true
  }
  const commitRef = useRef(commit)
  commitRef.current = commit

  const add = (type: GraphNodeType) => {
    const id = nextNodeId(latest.current.current(), type)
    const c = canvasRef.current
    const n = added.current++ % 6
    const x = ((c?.clientWidth ?? 0) / 2 - view.x) / view.zoom - NODE_WIDTH / 2 + n * 24
    const y = ((c?.clientHeight ?? 0) / 2 - view.y) / view.zoom - 60 + n * 24
    if (commit({ type: 'add-node', nodeType: type, id, position: [x, y] }, 'Graph: Add node')) setSelection({ kind: 'node', id })
  }

  // Escape closes; Space held pans; Backspace / Delete remove the selected node or edge.
  useEffect(() => {
    const inView = (t: EventTarget | null) => t === document.body || (t instanceof Node && !!rootRef.current?.contains(t))
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return
      if (e.key === 'Escape') {
        e.preventDefault()
        latest.current.onClose()
        return
      }
      if (isTypingTarget(e.target) || !inView(e.target) || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === ' ') {
        e.preventDefault()
        setSpaceHeld(true)
      } else if (e.key === 'Backspace' || e.key === 'Delete') {
        const s = selectionRef.current
        if (!s) return
        e.preventDefault()
        const done =
          s.kind === 'node'
            ? commitRef.current({ type: 'delete-node', id: s.id }, 'Graph: Delete node')
            : commitRef.current({ type: 'disconnect', to: s.to }, 'Graph: Disconnect')
        if (done) setSelection(null)
      }
    }
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === ' ') setSpaceHeld(false)
    }
    const release = () => setSpaceHeld(false)
    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', release)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', release)
    }
  }, [])

  // Structural problems are found locally on every edit; compile errors come from the Stage's report.
  const { nodeErrors, nodeWarnings, banner } = useMemo(() => {
    const ids = new Set(graph.nodes.map((n) => n.id))
    const nodeErrors = new Map<string, string>()
    const banner: string[] = []
    for (const issue of graphIssues(graph)) {
      if (issue.nodeId && ids.has(issue.nodeId)) {
        if (!nodeErrors.has(issue.nodeId)) nodeErrors.set(issue.nodeId, nodeMessage(issue.message))
      } else banner.push(issue.message)
    }
    if (props.error) {
      if (props.errorNodeId && ids.has(props.errorNodeId)) {
        if (!nodeErrors.has(props.errorNodeId)) nodeErrors.set(props.errorNodeId, nodeMessage(props.error))
      } else if (banner.length === 0) banner.push(props.error)
    }
    const nodeWarnings = new Map<string, string[]>()
    for (const w of props.warnings) {
      const m = NODE_PREFIX.exec(w)
      if (!m || !ids.has(m[1]!)) continue
      nodeWarnings.set(m[1]!, [...(nodeWarnings.get(m[1]!) ?? []), w.slice(m[0].length)])
    }
    return { nodeErrors, nodeWarnings, banner }
  }, [graph, props.error, props.errorNodeId, props.warnings])

  const hasOutput = graph.nodes.some((n) => n.type === 'output')

  return (
    <div
      ref={rootRef}
      data-testid="node-view"
      role="dialog"
      aria-label="Shader graph"
      tabIndex={-1}
      className={`absolute z-30 flex flex-col overflow-hidden rounded-md border border-border bg-panel shadow-2xl shadow-black/60 outline-none ${
        maximized ? 'inset-2' : 'inset-x-2 top-[36%] bottom-2'
      }`}
    >
      <div className="flex h-8 shrink-0 items-center gap-2 border-b border-border px-3">
        <h2 className="text-[11px] font-semibold text-foreground">Shader graph</h2>
        <span className="truncate font-mono text-[11px] text-muted">{props.materialId}</span>
        <span className="ml-auto truncate text-[11px] text-muted max-md:hidden">
          Drag from an output to an input · Space-drag or middle mouse to pan · wheel to zoom · Backspace deletes
        </span>
        <button type="button" data-testid="node-view-fit" onClick={() => setView(fitView(graph, canvasRef.current))} className={`${ICON_BUTTON} w-auto px-1.5`}>
          Fit
        </button>
        <button
          type="button"
          data-testid="node-view-maximize"
          aria-label={maximized ? 'Restore node view size' : 'Maximize node view'}
          aria-pressed={maximized}
          onClick={() => setMaximized((m) => !m)}
          className={ICON_BUTTON}
        >
          <svg viewBox="0 0 12 12" className="size-3" fill="none" stroke="currentColor" strokeWidth="1.2">
            {maximized ? <path d="M3 5h4v4H3zM5 3h4v4" /> : <path d="M2.5 2.5h7v7h-7z" />}
          </svg>
        </button>
        <button type="button" data-testid="node-view-close" aria-label="Close node view (Esc)" onClick={() => props.onClose()} className={ICON_BUTTON}>
          <svg viewBox="0 0 12 12" className="size-3" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
            <path d="m3 3 6 6M9 3 3 9" />
          </svg>
        </button>
      </div>
      {banner.length > 0 && (
        <div role="alert" data-testid="node-view-error" className="shrink-0 border-b border-border bg-danger-surface px-3 py-1 text-[11px] text-danger">
          {banner.map((m, i) => (
            <p key={i} className="break-words">
              {m}
            </p>
          ))}
        </div>
      )}
      <div className="flex min-h-0 flex-1">
        <NodePalette canAddOutput={!hasOutput} onAdd={add} />
        <NodeCanvas
          graph={graph}
          view={view}
          onView={setView}
          selection={selection}
          onSelect={setSelection}
          nodeErrors={nodeErrors}
          nodeWarnings={nodeWarnings}
          apply={apply}
          end={end}
          canvasRef={canvasRef}
          spaceHeld={spaceHeld}
        />
      </div>
    </div>
  )
}
