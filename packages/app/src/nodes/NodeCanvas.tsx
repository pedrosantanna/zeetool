import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'
import { resolveParams, type GraphNode, type ParamDef, type ParamValue, type ShaderGraph } from '@zee-tool/engine'
import { ParamField } from '../components/ParamField'
import { GRAPH_NODES, inputParamDef, nodeParamDefs, type GraphValueType } from './defs'
import { nodeParamValue, splitRef, type GraphAction } from './graphReducer'
import { connectionProblem, inputPortType, outputPortType, resolveGenericTypes } from './graphTypes'

export const NODE_WIDTH = 232
export const MIN_ZOOM = 0.25
export const MAX_ZOOM = 2.5
const GRID = 20
/** Fallback port layout until the DOM has been measured: header, then one 24 px row per port. */
const HEADER_ESTIMATE = 34
const ROW = 24

export interface View {
  x: number
  y: number
  zoom: number
}

export type Selection = { kind: 'node'; id: string } | { kind: 'edge'; to: string } | null

export interface NodeCanvasProps {
  graph: ShaderGraph
  view: View
  onView(next: View): void
  selection: Selection
  onSelect(next: Selection): void
  /** Message per node id (structural issue or compile error), shown under the node's title. */
  nodeErrors: Map<string, string>
  nodeWarnings: Map<string, string[]>
  /** Applies an edit live (starting a gesture); false when it changed nothing. */
  apply(action: GraphAction): boolean
  /** Ends the gesture; a commit is recorded under `label`. */
  end(mode: 'commit' | 'cancel', label?: string): void
  canvasRef: RefObject<HTMLDivElement | null>
  /** Space is held: a left drag pans instead of selecting or moving. */
  spaceHeld: boolean
}

interface Connecting {
  from: string
  pointer: [number, number]
  hover: string | null
}

interface NodeDrag {
  id: string
  pointerId: number
  sx: number
  sy: number
  origin: [number, number]
  moved: boolean
}

interface Pan {
  pointerId: number
  sx: number
  sy: number
  origin: View
}

export const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z))

/** `view` zoomed by `factor` around the canvas point (`cx`, `cy`), so that point stays put. */
export function zoomAround(view: View, factor: number, cx: number, cy: number): View {
  const zoom = clampZoom(view.zoom * factor)
  const k = zoom / view.zoom
  return { zoom, x: cx - (cx - view.x) * k, y: cy - (cy - view.y) * k }
}

export function edgePath([x1, y1]: [number, number], [x2, y2]: [number, number]): string {
  const d = Math.max(40, Math.abs(x2 - x1) / 2)
  return `M ${x1} ${y1} C ${x1 + d} ${y1}, ${x2 - d} ${y2}, ${x2} ${y2}`
}

const portColor = (t: GraphValueType | null) => `var(--color-port-${t ?? 'float'})`

function blurTypedField() {
  const focused = document.activeElement
  if (focused instanceof HTMLElement && (focused.tagName === 'INPUT' || focused.tagName === 'SELECT')) focused.blur()
}

function capture(e: ReactPointerEvent<Element>) {
  if (typeof e.currentTarget.setPointerCapture === 'function') e.currentTarget.setPointerCapture(e.pointerId)
}

function sameOffsets(a: Record<string, [number, number]>, b: Record<string, [number, number]>): boolean {
  const ka = Object.keys(a)
  return ka.length === Object.keys(b).length && ka.every((k) => b[k] && a[k]![0] === b[k][0] && a[k]![1] === b[k][1])
}

/** Pan/zoom canvas with the graph's nodes and edges. Every edit goes through `apply` / `end`. */
export function NodeCanvas(props: NodeCanvasProps) {
  const { graph, view, selection, canvasRef, spaceHeld } = props
  const latest = useRef(props)
  latest.current = props
  const worldRef = useRef<HTMLDivElement>(null)
  const [offsets, setOffsets] = useState<Record<string, [number, number]>>({})
  const [connecting, setConnecting] = useState<Connecting | null>(null)
  const connectingRef = useRef<Connecting | null>(null)
  connectingRef.current = connecting
  const drag = useRef<NodeDrag | null>(null)
  const pan = useRef<Pan | null>(null)
  const [panning, setPanning] = useState(false)

  const byId = new Map(graph.nodes.map((n) => [n.id, n]))
  const types = resolveGenericTypes(graph)
  const connected = new Set(graph.edges.map((e) => e.to))

  const toWorld = (cx: number, cy: number): [number, number] => {
    const r = latest.current.canvasRef.current?.getBoundingClientRect()
    const v = latest.current.view
    return [(cx - (r?.left ?? 0) - v.x) / v.zoom, (cy - (r?.top ?? 0) - v.y) / v.zoom]
  }

  // Port centers relative to their node, measured from layout (offsets ignore the zoom transform).
  useLayoutEffect(() => {
    const world = worldRef.current
    if (!world) return
    const next: Record<string, [number, number]> = {}
    for (const el of Array.from(world.querySelectorAll<HTMLElement>('[data-port]'))) {
      const nodeEl = el.closest<HTMLElement>('[data-node-id]')
      if (!nodeEl) continue
      let x = el.offsetWidth / 2
      let y = el.offsetHeight / 2
      let cur: Element | null = el
      while (cur instanceof HTMLElement && cur !== nodeEl) {
        x += cur.offsetLeft
        y += cur.offsetTop
        cur = cur.offsetParent
      }
      if (cur !== nodeEl) continue
      next[`${el.dataset.port}:${el.dataset.ref}`] = [x + nodeEl.clientLeft, y + nodeEl.clientTop]
    }
    setOffsets((prev) => (sameOffsets(prev, next) ? prev : next))
  })

  // Wheel and trackpad pinch (ctrlKey) zoom around the cursor; needs a non-passive listener.
  useEffect(() => {
    const el = canvasRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const r = el.getBoundingClientRect()
      const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015))
      latest.current.onView(zoomAround(latest.current.view, factor, e.clientX - r.left, e.clientY - r.top))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [canvasRef])

  // While connecting: follow the pointer; a release anywhere but on an input (or Escape) cancels.
  const isConnecting = connecting !== null
  useEffect(() => {
    if (!isConnecting) return
    const stop = () => {
      connectingRef.current = null
      setConnecting(null)
    }
    const onMove = (e: PointerEvent) => {
      const pointer = toWorld(e.clientX, e.clientY)
      setConnecting((c) => c && { ...c, pointer })
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      stop()
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', stop)
    window.addEventListener('pointercancel', stop)
    document.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', stop)
      window.removeEventListener('pointercancel', stop)
      document.removeEventListener('keydown', onKey, true)
    }
    // toWorld reads refs only, so the listeners need no other dependency.
  }, [isConnecting])

  const portPos = (dir: 'in' | 'out', ref: string): [number, number] | null => {
    const r = splitRef(ref)
    const node = r && byId.get(r[0])
    const def = node && GRAPH_NODES[node.type]
    if (!node || !def) return null
    let o = offsets[`${dir}:${ref}`]
    if (!o) {
      const oi = def.outputs.findIndex((p) => p.key === r[1])
      const ii = def.inputs.findIndex((p) => p.key === r[1])
      o = dir === 'out' ? [NODE_WIDTH, HEADER_ESTIMATE + Math.max(0, oi) * ROW + ROW / 2] : [0, HEADER_ESTIMATE + (def.outputs.length + Math.max(0, ii)) * ROW + ROW / 2]
    }
    return [node.position[0] + o[0], node.position[1] + o[1]]
  }

  // Canvas: middle button or Space + left drag pans; a left click on empty space clears the selection.
  const onCanvasPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button === 1 || (e.button === 0 && spaceHeld)) {
      e.preventDefault()
      capture(e)
      pan.current = { pointerId: e.pointerId, sx: e.clientX, sy: e.clientY, origin: view }
      setPanning(true)
      return
    }
    if (e.button !== 0) return
    const nodeEl = (e.target as Element).closest?.('[data-node-id]') as HTMLElement | null
    props.onSelect(nodeEl ? { kind: 'node', id: nodeEl.dataset.nodeId! } : null)
  }
  const onCanvasPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const p = pan.current
    if (!p || p.pointerId !== e.pointerId) return
    props.onView({ ...p.origin, x: p.origin.x + e.clientX - p.sx, y: p.origin.y + e.clientY - p.sy })
  }
  const onCanvasPointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!pan.current || pan.current.pointerId !== e.pointerId) return
    pan.current = null
    setPanning(false)
  }

  // Node header: drag to move (live), one commit at the end.
  const onHeaderDown = (e: ReactPointerEvent<HTMLDivElement>, node: GraphNode) => {
    if (e.button !== 0 || spaceHeld) return
    e.stopPropagation()
    blurTypedField()
    capture(e)
    props.onSelect({ kind: 'node', id: node.id })
    drag.current = { id: node.id, pointerId: e.pointerId, sx: e.clientX, sy: e.clientY, origin: node.position, moved: false }
  }
  const onHeaderMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || d.pointerId !== e.pointerId) return
    const dx = e.clientX - d.sx
    const dy = e.clientY - d.sy
    if (!d.moved && Math.hypot(dx, dy) < 3) return
    d.moved = true
    const z = latest.current.view.zoom
    latest.current.apply({ type: 'move-node', id: d.id, position: [d.origin[0] + dx / z, d.origin[1] + dy / z] })
  }
  const onHeaderEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || d.pointerId !== e.pointerId) return
    drag.current = null
    if (d.moved) latest.current.end('commit', 'Graph: Move node')
  }

  const onOutputDown = (e: ReactPointerEvent<HTMLSpanElement>, ref: string) => {
    if (e.button !== 0 || spaceHeld) return
    e.preventDefault()
    e.stopPropagation()
    blurTypedField()
    const start = portPos('out', ref) ?? toWorld(e.clientX, e.clientY)
    const c: Connecting = { from: ref, pointer: start, hover: null }
    connectingRef.current = c
    setConnecting(c)
  }
  const onInputUp = (ref: string) => {
    const c = connectingRef.current
    if (!c) return
    connectingRef.current = null
    setConnecting(null)
    if (connectionProblem(graph, c.from, ref) !== null) return
    if (props.apply({ type: 'connect', from: c.from, to: ref })) props.end('commit', 'Graph: Connect')
  }

  const setParam = (nodeId: string, def: ParamDef, v: ParamValue) =>
    props.apply({ type: 'set-param', id: nodeId, key: def.key, value: nodeParamValue(def, v) })

  const problem = connecting?.hover ? connectionProblem(graph, connecting.from, connecting.hover) : null
  const previewFrom = connecting ? portPos('out', connecting.from) : null
  const previewTo = connecting ? ((connecting.hover && !problem ? portPos('in', connecting.hover) : null) ?? connecting.pointer) : null

  const cursor = panning ? 'grabbing' : spaceHeld ? 'grab' : undefined

  return (
    <div
      ref={canvasRef}
      data-testid="node-canvas"
      onPointerDown={onCanvasPointerDown}
      onPointerMove={onCanvasPointerMove}
      onPointerUp={onCanvasPointerEnd}
      onPointerCancel={onCanvasPointerEnd}
      onLostPointerCapture={onCanvasPointerEnd}
      onAuxClick={(e) => e.preventDefault()}
      style={{
        cursor,
        backgroundColor: 'var(--color-background)',
        backgroundImage: 'radial-gradient(circle, var(--color-border) 1px, transparent 1.2px)',
        backgroundSize: `${GRID * view.zoom}px ${GRID * view.zoom}px`,
        backgroundPosition: `${view.x}px ${view.y}px`,
      }}
      className="relative min-h-0 min-w-0 flex-1 touch-none overflow-hidden select-none"
    >
      <div
        ref={worldRef}
        data-testid="node-world"
        className="absolute top-0 left-0 origin-top-left"
        style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})` }}
      >
        <svg width={1} height={1} className="absolute top-0 left-0 overflow-visible" style={{ pointerEvents: 'none' }} aria-hidden>
          {graph.edges.map((e) => {
            const a = portPos('out', e.from)
            const b = portPos('in', e.to)
            if (!a || !b) return null
            const selected = selection?.kind === 'edge' && selection.to === e.to
            const d = edgePath(a, b)
            return (
              <g
                key={`${e.from}>${e.to}`}
                data-testid={`edge-${e.from}-${e.to}`}
                data-selected={selected || undefined}
                onPointerDown={(ev) => {
                  if (ev.button !== 0 || spaceHeld) return
                  ev.stopPropagation()
                  props.onSelect({ kind: 'edge', to: e.to })
                }}
              >
                <path d={d} fill="none" stroke="transparent" strokeWidth={12} style={{ pointerEvents: 'stroke' }} />
                <path
                  d={d}
                  fill="none"
                  stroke={selected ? 'var(--color-accent)' : portColor(outputPortType(graph, types, e.from))}
                  strokeWidth={selected ? 3 : 2}
                  strokeOpacity={selected ? 1 : 0.85}
                />
              </g>
            )
          })}
          {previewFrom && previewTo && (
            <path
              data-testid="edge-preview"
              data-invalid={problem ? 'true' : undefined}
              d={edgePath(previewFrom, previewTo)}
              fill="none"
              stroke={problem ? 'var(--color-danger)' : 'var(--color-accent)'}
              strokeWidth={2}
              strokeDasharray={problem ? '6 4' : undefined}
            />
          )}
        </svg>

        {graph.nodes.map((node) => {
          const def = GRAPH_NODES[node.type]
          const error = props.nodeErrors.get(node.id)
          const warnings = props.nodeWarnings.get(node.id) ?? []
          const selected = selection?.kind === 'node' && selection.id === node.id
          if (!def) {
            return (
              <div
                key={node.id}
                data-node-id={node.id}
                data-testid={`node-${node.id}`}
                data-error="true"
                style={{ left: node.position[0], top: node.position[1], width: NODE_WIDTH }}
                className="absolute rounded-md border border-danger bg-panel px-2.5 py-2"
              >
                <p className="font-semibold">{node.id}</p>
                {error && (
                  <p data-testid={`node-error-${node.id}`} className="text-[11px] break-words text-danger">
                    {error}
                  </p>
                )}
              </div>
            )
          }
          const nodeConnected = new Set(def.inputs.filter((i) => connected.has(`${node.id}.${i.key}`)).map((i) => i.key))
          const values = resolveParams(nodeParamDefs(def, nodeConnected), node.params).values
          return (
            <div
              key={node.id}
              data-node-id={node.id}
              data-testid={`node-${node.id}`}
              data-selected={selected || undefined}
              data-error={error ? 'true' : undefined}
              style={{ left: node.position[0], top: node.position[1], width: NODE_WIDTH }}
              className="absolute rounded-md border border-border bg-panel shadow-lg shadow-black/40 data-[error]:border-danger data-[error]:ring-1 data-[error]:ring-danger data-[selected]:border-accent data-[selected]:data-[error]:border-danger"
            >
              <div
                data-testid={`node-header-${node.id}`}
                onPointerDown={(e) => onHeaderDown(e, node)}
                onPointerMove={onHeaderMove}
                onPointerUp={onHeaderEnd}
                onPointerCancel={onHeaderEnd}
                onLostPointerCapture={onHeaderEnd}
                className={`flex h-[30px] items-center gap-1.5 rounded-t-md border-b border-border px-2.5 ${def.category === 'output' ? 'bg-accent/20' : 'bg-panel-raised'}`}
                style={{ cursor: cursor ?? 'move' }}
              >
                <span className="truncate font-semibold text-foreground">{def.label}</span>
                <span className="ml-auto truncate font-mono text-[10px] text-muted">{node.id}</span>
              </div>
              {error && (
                <p data-testid={`node-error-${node.id}`} role="alert" className="border-b border-border bg-danger-surface px-2.5 py-1 text-[11px] break-words text-danger">
                  {error}
                </p>
              )}
              {warnings.map((w, i) => (
                <p key={i} className="px-2.5 pt-1 text-[11px] break-words text-muted before:mr-1 before:text-danger before:content-['⚠']">
                  {w}
                </p>
              ))}
              <div className="py-1">
                {def.outputs.map((o) => {
                  const ref = `${node.id}.${o.key}`
                  const t = outputPortType(graph, types, ref)
                  return (
                    <div key={`out-${o.key}`} className="relative flex h-6 items-center justify-end px-3">
                      <span className="truncate text-muted">{o.label}</span>
                      <span
                        data-testid={`port-${node.id}-${o.key}`}
                        data-port="out"
                        data-ref={ref}
                        data-port-type={t ?? undefined}
                        title={`${o.label} (${t})`}
                        onPointerDown={(e) => onOutputDown(e, ref)}
                        style={{ left: NODE_WIDTH - 2 - 6, top: 6, backgroundColor: portColor(t), cursor: 'crosshair' }}
                        className="absolute size-3 rounded-full ring-2 ring-panel hover:scale-125"
                      />
                    </div>
                  )
                })}
                {def.inputs.map((input) => {
                  const ref = `${node.id}.${input.key}`
                  const t = inputPortType(graph, types, ref)
                  const isConnected = nodeConnected.has(input.key)
                  const field = isConnected ? null : inputParamDef(input)
                  const hovered = connecting?.hover === ref
                  return (
                    <div key={`in-${input.key}`} className="relative flex h-6 items-center px-3">
                      <span
                        data-testid={`port-${node.id}-${input.key}`}
                        data-port="in"
                        data-ref={ref}
                        data-port-type={t ?? undefined}
                        data-hover={hovered || undefined}
                        title={`${input.label} (${input.generic ? `any, now ${t}` : t})`}
                        onPointerOver={() => connectingRef.current && setConnecting((c) => c && { ...c, hover: ref })}
                        onPointerOut={() => setConnecting((c) => (c && c.hover === ref ? { ...c, hover: null } : c))}
                        onPointerUp={() => onInputUp(ref)}
                        style={{
                          left: -6,
                          top: 6,
                          backgroundColor: isConnected ? portColor(t) : 'var(--color-panel)',
                          borderColor: portColor(t),
                        }}
                        className={`absolute size-3 rounded-full border-2 ring-2 ring-panel ${hovered ? (problem ? 'ring-danger' : 'ring-accent') : ''}`}
                      />
                      {field ? (
                        <div className="min-w-0 flex-1">
                          <ParamField
                            def={field}
                            value={values[field.key] ?? field.default}
                            onChange={(v) => setParam(node.id, field, v)}
                            onCommitGesture={() => props.end('commit', 'Graph: Set param')}
                            onCancelGesture={() => props.end('cancel')}
                          />
                        </div>
                      ) : (
                        <span className="truncate text-muted">{input.label}</span>
                      )}
                    </div>
                  )
                })}
                {def.params.map((p) => (
                  <div key={`param-${p.key}`} className="px-3 py-0.5">
                    <ParamField
                      def={p}
                      value={values[p.key] ?? p.default}
                      onChange={(v) => setParam(node.id, p, v)}
                      onCommitGesture={() => props.end('commit', 'Graph: Set param')}
                      onCancelGesture={() => props.end('cancel')}
                    />
                  </div>
                ))}
              </div>
            </div>
          )
        })}
      </div>

      {problem && (
        <p
          data-testid="connect-problem"
          role="status"
          className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 rounded-sm border border-danger bg-danger-surface px-2 py-1 text-[11px] text-danger"
        >
          Can't connect: {problem}
        </p>
      )}
    </div>
  )
}
