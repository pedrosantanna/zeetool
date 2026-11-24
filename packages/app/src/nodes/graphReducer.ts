import {
  MAX_GRAPH_NODES,
  resolveParams,
  type GraphNode,
  type GraphNodeType,
  type ParamDef,
  type ParamValue,
  type ShaderGraph,
} from '@zee-tool/engine'
import { GRAPH_NODES } from './defs'

/** Edits of the node view. Edges are named by their target input (`<node>.<port>`), which is unique. */
export type GraphAction =
  | { type: 'add-node'; nodeType: GraphNodeType; position: [number, number]; id?: string }
  | { type: 'move-node'; id: string; position: [number, number] }
  | { type: 'set-param'; id: string; key: string; value: ParamValue | undefined }
  | { type: 'connect'; from: string; to: string }
  | { type: 'disconnect'; to: string }
  | { type: 'delete-node'; id: string }

/** `<node>.<port>` split in two, or null. */
export function splitRef(ref: string): [string, string] | null {
  const m = /^([^.]+)\.([^.]+)$/.exec(ref)
  return m ? [m[1]!, m[2]!] : null
}

/** `<type>-<n>` with the smallest n ≥ 1 that no node uses. */
export function nextNodeId(graph: ShaderGraph, type: GraphNodeType): string {
  const taken = new Set(graph.nodes.map((n) => n.id))
  let i = 1
  while (taken.has(`${type}-${i}`)) i++
  return `${type}-${i}`
}

/** A param value as the Stage reads it (clamped, colors lowercased), or undefined when it is the default. */
export function nodeParamValue(def: ParamDef, v: ParamValue): ParamValue | undefined {
  const norm = (x: ParamValue) => {
    const out = resolveParams([def], { [def.key]: x }).values[def.key]!
    return def.type === 'color' && typeof out === 'string' ? out.toLowerCase() : out
  }
  const value = norm(v)
  return value === norm(def.default) ? undefined : value
}

const round = (p: [number, number]): [number, number] => [Math.round(p[0]), Math.round(p[1])]

function mapNode(graph: ShaderGraph, id: string, fn: (n: GraphNode) => GraphNode): ShaderGraph {
  const i = graph.nodes.findIndex((n) => n.id === id)
  if (i < 0) return graph
  const node = graph.nodes[i]!
  const next = fn(node)
  if (next === node) return graph
  const nodes = graph.nodes.slice()
  nodes[i] = next
  return { ...graph, nodes }
}

function withoutParam(node: GraphNode, key: string): GraphNode {
  if (!(key in node.params)) return node
  const { [key]: _, ...params } = node.params
  return { ...node, params }
}

/**
 * Pure graph edits. A refused or no-op action returns `graph` itself, so callers can tell nothing
 * changed. Type compatibility is not checked here (see `connectionProblem`): files may hold graphs the
 * compiler rejects, and the editor must still be able to repair them.
 */
export function graphReducer(graph: ShaderGraph, action: GraphAction): ShaderGraph {
  switch (action.type) {
    case 'add-node': {
      if (action.nodeType === 'output' && graph.nodes.some((n) => n.type === 'output')) return graph
      if (graph.nodes.length >= MAX_GRAPH_NODES) return graph
      const id = action.id ?? nextNodeId(graph, action.nodeType)
      if (graph.nodes.some((n) => n.id === id)) return graph
      return { ...graph, nodes: [...graph.nodes, { id, type: action.nodeType, params: {}, position: round(action.position) }] }
    }
    case 'move-node': {
      const position = round(action.position)
      return mapNode(graph, action.id, (n) =>
        n.position[0] === position[0] && n.position[1] === position[1] ? n : { ...n, position },
      )
    }
    case 'set-param':
      return mapNode(graph, action.id, (n) => {
        if (action.value === undefined) return withoutParam(n, action.key)
        if (n.params[action.key] === action.value) return n
        return { ...n, params: { ...n.params, [action.key]: action.value } }
      })
    case 'connect': {
      const from = splitRef(action.from)
      const to = splitRef(action.to)
      if (!from || !to || from[0] === to[0]) return graph
      const src = graph.nodes.find((n) => n.id === from[0])
      const dst = graph.nodes.find((n) => n.id === to[0])
      if (!src || !dst) return graph
      if (!GRAPH_NODES[src.type]?.outputs.some((o) => o.key === from[1])) return graph
      if (!GRAPH_NODES[dst.type]?.inputs.some((i) => i.key === to[1])) return graph
      if (graph.edges.some((e) => e.from === action.from && e.to === action.to)) return graph
      const edges = [...graph.edges.filter((e) => e.to !== action.to), { from: action.from, to: action.to }]
      // A connected input has no value of its own; a leftover one would be an "unknown parameter".
      const next = mapNode(graph, dst.id, (n) => withoutParam(n, to[1]))
      return { ...next, edges }
    }
    case 'disconnect': {
      const edges = graph.edges.filter((e) => e.to !== action.to)
      return edges.length === graph.edges.length ? graph : { ...graph, edges }
    }
    case 'delete-node': {
      const node = graph.nodes.find((n) => n.id === action.id)
      if (!node || node.id === graph.output || node.type === 'output') return graph
      const touches = (ref: string) => splitRef(ref)?.[0] === action.id
      return {
        ...graph,
        nodes: graph.nodes.filter((n) => n.id !== action.id),
        edges: graph.edges.filter((e) => !touches(e.from) && !touches(e.to)),
      }
    }
  }
}
