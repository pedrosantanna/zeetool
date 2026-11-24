import type { DataTexture } from 'three'
import * as tsl from 'three/tsl'
import { MeshStandardNodeMaterial, type Node } from 'three/webgpu'
import { type GraphNode, graphIssues, type ParamValue, type ShaderGraph } from '../../schema/material.js'
import type { MaterialContext } from '../createMaterial.js'
import { type ParamDef, resolveParams } from '../params.js'
import { TextureSlot, whiteTexture } from '../textures.js'
import { createParamUniforms, type ParamUniforms } from '../uniforms.js'
import { GRAPH_NODES, type GraphBuiltin, type GraphNodeDef, type GraphValueType, nodeParamDefs } from './nodes.js'

export * from './nodes.js'

/** A graph failed to compile. `nodeId` is the node to flag in the editor (null for graph-wide problems). */
export class GraphError extends Error {
  override readonly name = 'GraphError'
  readonly nodeId: string | null

  constructor(message: string, nodeId: string | null, options?: { cause?: unknown }) {
    super(message, options)
    this.nodeId = nodeId
  }
}

type Uniform = Node & { value: unknown }

export interface CompiledGraph {
  material: MeshStandardNodeMaterial
  /** Uniform (or texture node) per `<nodeId>.<param key>`, for params and unconnected value inputs. */
  uniforms: Record<string, Uniform>
  warnings: string[]
  /**
   * Same topology (node ids, types, edges, output): writes param values into the uniforms and returns
   * warnings. A different topology returns `false`; the caller compiles the new graph instead.
   */
  update(graph: ShaderGraph): Promise<string[] | false>
  dispose(): void
}

/** Canonical text of what a compiled graph depends on: node ids and types, edges and the output id. */
export function graphTopology(graph: ShaderGraph): string {
  const nodes = graph.nodes.map((n) => `${n.id}:${n.type}`).sort()
  const edges = graph.edges.map((e) => `${e.from}>${e.to}`).sort()
  return JSON.stringify([graph.output, nodes, edges])
}

/** 53-bit hash of `graphTopology` (cyrb53), as hex. Part of the material key of graph materials. */
export function graphTopologyHash(graph: ShaderGraph): string {
  const str = graphTopology(graph)
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, '0')
}

interface Link {
  from: string
  port: string
}

interface Analysed {
  order: GraphNode[]
  /** Incoming edge per node id, by input key. */
  incoming: Map<string, Map<string, Link>>
  /** Resolved generic type per node id. */
  generic: Map<string, GraphValueType>
}

function split(ref: string): [string, string] {
  const dot = ref.indexOf('.')
  return [ref.slice(0, dot), ref.slice(dot + 1)]
}

/** Kahn's algorithm; on a cycle, throws with one cycle found by DFS among the leftover nodes. */
function sortNodes(graph: ShaderGraph): GraphNode[] {
  const index = new Map(graph.nodes.map((n, i) => [n.id, i]))
  const indegree = new Map(graph.nodes.map((n) => [n.id, 0]))
  const next = new Map<string, string[]>(graph.nodes.map((n) => [n.id, []]))
  for (const e of graph.edges) {
    const [from] = split(e.from)
    const [to] = split(e.to)
    next.get(from)!.push(to)
    indegree.set(to, indegree.get(to)! + 1)
  }
  const queue = graph.nodes.filter((n) => indegree.get(n.id) === 0).map((n) => n.id)
  const order: string[] = []
  while (queue.length) {
    const id = queue.shift()!
    order.push(id)
    for (const to of next.get(id)!) {
      const d = indegree.get(to)! - 1
      indegree.set(to, d)
      if (d === 0) queue.push(to)
    }
  }
  if (order.length < graph.nodes.length) {
    const cycle = findCycle(graph, next, new Set(order))
    // Start at the node listed first in the graph, so the message is stable under DFS order.
    let start = 0
    for (let i = 1; i < cycle.length; i++) if (index.get(cycle[i]!)! < index.get(cycle[start]!)!) start = i
    const loop = [...cycle.slice(start), ...cycle.slice(0, start)]
    throw new GraphError(`cycle through nodes ${[...loop, loop[0]].join(' → ')}`, loop[0]!)
  }
  const byId = new Map(graph.nodes.map((n) => [n.id, n]))
  return order.map((id) => byId.get(id)!)
}

function findCycle(graph: ShaderGraph, next: Map<string, string[]>, done: Set<string>): string[] {
  const state = new Map<string, 1 | 2>() // 1 on the stack, 2 finished
  const stack: string[] = []
  const visit = (id: string): string[] | null => {
    state.set(id, 1)
    stack.push(id)
    for (const to of next.get(id)!) {
      if (done.has(to)) continue
      if (state.get(to) === 1) return stack.slice(stack.indexOf(to))
      if (state.get(to) === undefined) {
        const found = visit(to)
        if (found) return found
      }
    }
    stack.pop()
    state.set(id, 2)
    return null
  }
  for (const n of graph.nodes) {
    if (done.has(n.id) || state.has(n.id)) continue
    const found = visit(n.id)
    if (found) return found
  }
  /* c8 ignore next */
  throw new Error('unreachable: Kahn left nodes but no cycle was found')
}

const normalize = (t: GraphValueType): GraphValueType => (t === 'color' ? 'vec3' : t)

function accepts(expected: GraphValueType, got: GraphValueType, extra: GraphValueType[] = []): boolean {
  return got === expected || got === 'float' || (got === 'color' && expected === 'vec3') || extra.includes(got)
}

/** Sorts the nodes and type-checks every edge; throws `GraphError` on the first problem. */
function analyse(graph: ShaderGraph): Analysed {
  const first = graphIssues(graph)[0]
  if (first) throw new GraphError(first.message, first.nodeId)
  const order = sortNodes(graph)
  const incoming = new Map<string, Map<string, Link>>(graph.nodes.map((n) => [n.id, new Map()]))
  for (const e of graph.edges) {
    const [from, port] = split(e.from)
    const [to, input] = split(e.to)
    incoming.get(to)!.set(input, { from, port })
  }
  const byId = new Map(graph.nodes.map((n) => [n.id, n]))
  const generic = new Map<string, GraphValueType>()
  const outputType = (link: Link): GraphValueType => {
    const t = GRAPH_NODES[byId.get(link.from)!.type].outputs.find((o) => o.key === link.port)!.type
    return t === 'generic' ? generic.get(link.from)! : t
  }
  for (const node of order) {
    const def = GRAPH_NODES[node.type]
    const links = incoming.get(node.id)!
    const mismatch = (input: string, expected: GraphValueType, got: GraphValueType) =>
      new GraphError(`node ${node.id}: input ${input} expects ${expected}, got ${got}`, node.id)
    let t: GraphValueType = 'float'
    for (const input of def.inputs) {
      const link = links.get(input.key)
      if (!link) continue
      const got = outputType(link)
      if (input.generic) {
        if (got === 'float' || got === t) continue
        if (t === 'float') t = got
        else if (normalize(got) === normalize(t)) t = 'vec3'
        else throw mismatch(input.key, t, got)
      } else if (!accepts(input.type, got, input.accepts)) {
        throw mismatch(input.key, input.type, got)
      }
    }
    generic.set(node.id, t)
  }
  return { order, incoming, generic }
}

/** Converts `node` of type `got` so it can be used where `expected` is wanted (float → vecN only). */
function convert(node: Node, got: GraphValueType, expected: GraphValueType): Node {
  if (got !== 'float' || expected === 'float') return node
  return (expected === 'vec2' ? tsl.vec2(node as never) : tsl.vec3(node as never)) as Node
}

function builtin(name: GraphBuiltin): Node {
  return (name === 'uv' ? tsl.uv() : tsl.positionLocal) as Node
}

interface NodeState {
  node: GraphNode
  def: GraphNodeDef
  defs: ParamDef[]
  u: ParamUniforms
  textures: { key: string; slot: TextureSlot; node: Uniform }[]
}

/**
 * Compiles a shader graph into a `MeshStandardNodeMaterial`: structural checks, topological sort,
 * type check, then one TSL node per graph node in order. Params and unconnected value inputs are
 * uniforms, so `update` with the same topology never rebuilds. Rejects with `GraphError`.
 */
export async function compileGraph(graph: ShaderGraph, ctx: MaterialContext): Promise<CompiledGraph> {
  const { order, incoming, generic } = analyse(graph)
  const topology = graphTopology(graph)
  const warnings: string[] = []
  const uniforms: Record<string, Uniform> = {}
  const states: NodeState[] = []
  const owned: { white: DataTexture | null } = { white: null }
  const placeholder = (): DataTexture => (owned.white ??= whiteTexture())
  const disposeTextures = () => {
    for (const s of states) for (const t of s.textures) t.slot.dispose()
    owned.white?.dispose()
  }

  // Nodes that do not feed the output are compiled (cheap) but flagged.
  const reached = new Set([graph.output])
  for (const node of [...order].reverse()) {
    if (!reached.has(node.id)) continue
    for (const link of incoming.get(node.id)!.values()) reached.add(link.from)
  }
  for (const n of graph.nodes) if (!reached.has(n.id)) warnings.push(`node ${n.id}: not connected to the output`)

  const built = new Map<string, Record<string, Node>>()
  const types = new Map<string, (port: string) => GraphValueType>()
  let slots: Record<string, Node> = {}
  let opacityConnected = false
  try {
    for (const node of order) {
      const def = GRAPH_NODES[node.type]
      const links = incoming.get(node.id)!
      const t = generic.get(node.id)!
      const defs = nodeParamDefs(def, new Set(links.keys()))
      const resolved = resolveParams(defs, node.params)
      warnings.push(...resolved.warnings.map((w) => `node ${node.id}: ${w}`))
      const u = createParamUniforms(defs, resolved.values)
      const local: Record<string, Uniform> = { ...u.color, ...u.num }
      const state: NodeState = { node, def, defs, u, textures: [] }
      states.push(state)
      for (const p of defs) {
        if (p.type !== 'texture') continue
        const slot = new TextureSlot(p.key, ctx, true)
        const first = await slot.set(resolved.values[p.key] as string)
        warnings.push(...first.warnings.map((w) => `node ${node.id}: ${w}`))
        const texNode = tsl.texture(slot.texture ?? placeholder()) as unknown as Uniform
        state.textures.push({ key: p.key, slot, node: texNode })
        local[p.key] = texNode
      }
      for (const [key, value] of Object.entries(local)) uniforms[`${node.id}.${key}`] = value

      const inputs: Record<string, Node> = {}
      for (const input of def.inputs) {
        const expected = input.generic ? t : input.type
        const link = links.get(input.key)
        if (link) {
          const got = types.get(link.from)!(link.port)
          inputs[input.key] = convert(built.get(link.from)![link.port]!, got, expected)
        } else if (typeof input.default === 'object') {
          inputs[input.key] = builtin(input.default.builtin)
        } else {
          inputs[input.key] = convert(local[input.key]!, typeof input.default === 'string' ? 'color' : 'float', expected)
        }
      }
      let outputs: Record<string, Node>
      try {
        outputs = def.build({ tsl, inputs, uniforms: local, type: t })
      } catch (err) {
        throw new GraphError(`node ${node.id}: ${err instanceof Error ? err.message : String(err)}`, node.id, { cause: err })
      }
      built.set(node.id, outputs)
      types.set(node.id, (port) => {
        const o = def.outputs.find((x) => x.key === port)!.type
        return o === 'generic' ? t : o
      })
      if (node.id === graph.output) {
        slots = outputs
        opacityConnected = links.has('opacity')
      }
    }
  } catch (err) {
    disposeTextures()
    throw err
  }

  const material = new MeshStandardNodeMaterial()
  material.colorNode = slots.color! as never
  material.roughnessNode = slots.roughness!
  material.metalnessNode = slots.metalness!
  material.emissiveNode = slots.emissive!
  material.opacityNode = slots.opacity!
  const outputState = states.find((s) => s.node.id === graph.output)!
  const syncTransparent = (values: Record<string, ParamValue>) => {
    const transparent = opacityConnected || (values.opacity as number) < 1
    if (material.transparent !== transparent) {
      material.transparent = transparent
      material.needsUpdate = true
    }
  }
  syncTransparent(resolveParams(outputState.defs, outputState.node.params).values)

  let disposed = false
  return {
    material,
    uniforms,
    warnings,
    async update(next) {
      if (graphTopology(next) !== topology) return false
      const byId = new Map(next.nodes.map((n) => [n.id, n]))
      const out: string[] = []
      for (const state of states) {
        const params = byId.get(state.node.id)!.params
        const resolved = resolveParams(state.defs, params)
        out.push(...resolved.warnings.map((w) => `node ${state.node.id}: ${w}`))
        state.u.write(resolved.values)
        for (const tex of state.textures) {
          const r = await tex.slot.set(resolved.values[tex.key] as string)
          out.push(...r.warnings.map((w) => `node ${state.node.id}: ${w}`))
          if (r.changed && !disposed) tex.node.value = tex.slot.texture ?? placeholder()
        }
        if (state === outputState) syncTransparent(resolved.values)
      }
      return out
    },
    dispose() {
      disposed = true
      material.dispose()
      disposeTextures()
    },
  }
}
