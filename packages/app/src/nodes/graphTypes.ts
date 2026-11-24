import type { ShaderGraph } from '@zee-tool/engine'
import { GRAPH_NODES, type GraphValueType } from './defs'
import { splitRef } from './graphReducer'

// The compiler's type rules (packages/engine/src/shaders/graph/compile.ts), restated for the editor:
// it needs them before compiling, to color generic ports and refuse an incompatible connection while
// the user drags. Unlike the compiler it never throws: cycles and mismatches resolve to something.

const normalize = (t: GraphValueType): GraphValueType => (t === 'color' ? 'vec3' : t)

function accepts(expected: GraphValueType, got: GraphValueType, extra: GraphValueType[] = []): boolean {
  return got === expected || got === 'float' || (got === 'color' && expected === 'vec3') || extra.includes(got)
}

/** Widens the generic type `t` by `got`, or returns null when they clash. */
function widen(t: GraphValueType, got: GraphValueType): GraphValueType | null {
  if (got === 'float' || got === t) return t
  if (t === 'float') return got
  if (normalize(got) === normalize(t)) return 'vec3'
  return null
}

type Incoming = Map<string, Map<string, [string, string]>>

function incomingOf(graph: ShaderGraph): Incoming {
  const incoming: Incoming = new Map(graph.nodes.map((n) => [n.id, new Map()]))
  for (const e of graph.edges) {
    const from = splitRef(e.from)
    const to = splitRef(e.to)
    if (from && to) incoming.get(to[0])?.set(to[1], from)
  }
  return incoming
}

/** Resolved generic type per node (`float` when none of its generic inputs carries another type). */
export function resolveGenericTypes(graph: ShaderGraph): Map<string, GraphValueType> {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]))
  const incoming = incomingOf(graph)
  const types = new Map<string, GraphValueType>()
  const visiting = new Set<string>()
  const typeOf = (id: string): GraphValueType => {
    const known = types.get(id)
    if (known) return known
    const node = byId.get(id)
    const def = node && GRAPH_NODES[node.type]
    if (!def || visiting.has(id)) return 'float'
    visiting.add(id)
    let t: GraphValueType = 'float'
    for (const input of def.inputs) {
      if (!input.generic) continue
      const link = incoming.get(id)?.get(input.key)
      if (!link) continue
      const got = outputType(link[0], link[1])
      if (got) t = widen(t, got) ?? t
    }
    visiting.delete(id)
    types.set(id, t)
    return t
  }
  const outputType = (id: string, port: string): GraphValueType | null => {
    const node = byId.get(id)
    const out = node && GRAPH_NODES[node.type]?.outputs.find((o) => o.key === port)
    if (!out) return null
    return out.type === 'generic' ? typeOf(id) : out.type
  }
  for (const n of graph.nodes) typeOf(n.id)
  return types
}

/** Type of `<node>.<output>`, generic outputs resolved; null for an unknown port. */
export function outputPortType(graph: ShaderGraph, types: Map<string, GraphValueType>, ref: string): GraphValueType | null {
  const r = splitRef(ref)
  const node = r && graph.nodes.find((n) => n.id === r[0])
  const out = node && GRAPH_NODES[node.type]?.outputs.find((o) => o.key === r![1])
  if (!out) return null
  return out.type === 'generic' ? (types.get(node.id) ?? 'float') : out.type
}

/** Type an input port expects now (generic inputs: the node's resolved type). */
export function inputPortType(graph: ShaderGraph, types: Map<string, GraphValueType>, ref: string): GraphValueType | null {
  const r = splitRef(ref)
  const node = r && graph.nodes.find((n) => n.id === r[0])
  const input = node && GRAPH_NODES[node.type]?.inputs.find((i) => i.key === r![1])
  if (!input) return null
  return input.generic ? (types.get(node.id) ?? 'float') : input.type
}

/**
 * Why `from` (an output) cannot feed `to` (an input), in the compiler's wording, or null when it can.
 * An edge already in `to` is ignored, since connecting replaces it.
 */
export function connectionProblem(graph: ShaderGraph, from: string, to: string): string | null {
  const f = splitRef(from)
  const t = splitRef(to)
  if (!f || !t) return 'unknown port'
  if (f[0] === t[0]) return 'a node cannot feed itself'
  const dst = graph.nodes.find((n) => n.id === t[0])
  const input = dst && GRAPH_NODES[dst.type]?.inputs.find((i) => i.key === t[1])
  const without = { ...graph, edges: graph.edges.filter((e) => e.to !== to) }
  const types = resolveGenericTypes(without)
  const got = outputPortType(without, types, from)
  if (!input || !got) return 'unknown port'
  if (input.generic) {
    const current = types.get(dst.id) ?? 'float'
    return widen(current, got) ? null : `input ${input.key} expects ${current}, got ${got}`
  }
  return accepts(input.type, got, input.accepts) ? null : `input ${input.key} expects ${input.type}, got ${got}`
}
