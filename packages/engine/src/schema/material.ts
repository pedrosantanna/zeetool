import { z } from 'zod'
import { GRAPH_NODES } from '../shaders/graph/nodes.js'
import { ID_PATTERN, vec2Schema } from './common.js'

/** Built-in TSL shader presets. Their parameters are defined in `shaders/params.ts`. */
export const SHADER_PRESETS = ['pbr', 'toon', 'pixel', 'matcap', 'clay', 'glass', 'illustration', 'plush'] as const
export type ShaderPreset = (typeof SHADER_PRESETS)[number]

/**
 * A material parameter value. Colors are `#rrggbb`. Textures are a path relative to the object
 * file (`./wood.png`) or a built-in asset (`builtin:matcaps/clay.png`).
 */
export type ParamValue = number | boolean | string

export const COLOR_PATTERN = /^#[0-9a-f]{6}$/i
export const BUILTIN_PREFIX = 'builtin:'
/** Custom shader modules are plain ES modules with no imports (see skills/zee-shader). */
export const SHADER_MODULE_SUFFIX = '.tsl.js'

/** Node types of a shader graph. Their ports and params are declared in `shaders/graph/nodes.ts`. */
export const GRAPH_NODE_TYPES = [
  'uv',
  'time',
  'position',
  'normal',
  'color',
  'float',
  'vec3',
  'texture',
  'noise',
  'fresnel',
  'mix',
  'add',
  'multiply',
  'subtract',
  'step',
  'smoothstep',
  'sin',
  'remap',
  'output',
] as const
export type GraphNodeType = (typeof GRAPH_NODE_TYPES)[number]
export const MAX_GRAPH_NODES = 128

export interface GraphNode {
  /** Kebab-case, unique in the graph. */
  id: string
  type: GraphNodeType
  /** Param values and the values of unconnected inputs, by key. Missing keys use the defaults. */
  params: Record<string, ParamValue>
  /** Editor position; ignored by the compiler. */
  position: [number, number]
}

export interface GraphEdge {
  /** `<nodeId>.<output port>` */
  from: string
  /** `<nodeId>.<input port>`; an input takes at most one edge. */
  to: string
}

export interface ShaderGraph {
  nodes: GraphNode[]
  edges: GraphEdge[]
  /** Id of the single `output` node. */
  output: string
}

export type MaterialSpec =
  | { id: string; preset: ShaderPreset; params: Record<string, ParamValue> }
  | { id: string; module: string; params: Record<string, ParamValue> }
  | { id: string; graph: ShaderGraph; params?: never }

const paramValueSchema = z.union([z.number(), z.boolean(), z.string()])
const paramsSchema = z
  .record(z.string(), paramValueSchema)
  .default({})
  .describe('Parameter values by key; missing keys use the preset or module defaults.')
const materialIdSchema = z.string().regex(ID_PATTERN).describe('Kebab-case material id, unique in the object.')

export const presetMaterialSchema = z
  .object({
    id: materialIdSchema,
    preset: z.enum(SHADER_PRESETS).describe('Built-in shader preset.'),
    params: paramsSchema,
  })
  .strict()

export const moduleMaterialSchema = z
  .object({
    id: materialIdSchema,
    module: z
      .string()
      .refine((s) => s.endsWith(SHADER_MODULE_SUFFIX), { message: `must end with ${SHADER_MODULE_SUFFIX}` })
      .describe('Path to a custom shader module (*.tsl.js), relative to the object file.'),
    params: paramsSchema,
  })
  .strict()

/** A structural problem in a shader graph; `nodeId` is the node to flag, when there is one. */
export interface GraphIssue {
  message: string
  nodeId: string | null
  path: (string | number)[]
}

const PORT_REF = /^([^.]+)\.([^.]+)$/

/**
 * Structural checks shared by the zod schema and the compiler: node count, ids, types, exactly one
 * `output` node, and edges that name existing `nodeId.port`s with at most one edge per input.
 * Type compatibility and cycles are checked by the compiler.
 */
export function graphIssues(graph: ShaderGraph): GraphIssue[] {
  const issues: GraphIssue[] = []
  const add = (message: string, nodeId: string | null, path: (string | number)[]) => issues.push({ message, nodeId, path })
  if (graph.nodes.length > MAX_GRAPH_NODES) {
    add(`a graph has at most ${MAX_GRAPH_NODES} nodes, found ${graph.nodes.length}`, null, ['nodes'])
  }
  const byId = new Map<string, GraphNode>()
  graph.nodes.forEach((n, i) => {
    if (!ID_PATTERN.test(n.id)) add(`node ${n.id}: id must be kebab-case`, n.id, ['nodes', i, 'id'])
    if (byId.has(n.id)) add(`duplicate node id ${n.id}`, n.id, ['nodes', i, 'id'])
    else byId.set(n.id, n)
    if (!(n.type in GRAPH_NODES)) add(`node ${n.id}: unknown type "${n.type}"`, n.id, ['nodes', i, 'type'])
    if (!n.position.every(Number.isFinite)) add(`node ${n.id}: position must be finite`, n.id, ['nodes', i, 'position'])
  })
  const outputs = graph.nodes.filter((n) => n.type === 'output')
  if (outputs.length !== 1) add(`a graph needs exactly one output node, found ${outputs.length}`, null, ['nodes'])
  else if (graph.output !== outputs[0]!.id) add(`output "${graph.output}" is not the output node`, null, ['output'])
  const fed = new Set<string>()
  graph.edges.forEach((e, i) => {
    const from = PORT_REF.exec(e.from)
    const to = PORT_REF.exec(e.to)
    if (!from || !to) {
      add(`edge "${from ? e.to : e.from}": expected <node>.<port>`, null, ['edges', i, from ? 'to' : 'from'])
      return
    }
    const src = byId.get(from[1]!)
    const dst = byId.get(to[1]!)
    if (!src || !dst) {
      add(`edge ${e.from} → ${e.to}: unknown node ${src ? to[1] : from[1]}`, null, ['edges', i, src ? 'to' : 'from'])
      return
    }
    const srcDef = GRAPH_NODES[src.type]
    const dstDef = GRAPH_NODES[dst.type]
    if (srcDef && !srcDef.outputs.some((o) => o.key === from[2])) {
      add(`node ${src.id}: no output ${from[2]}`, src.id, ['edges', i, 'from'])
    }
    if (dstDef && !dstDef.inputs.some((p) => p.key === to[2])) {
      add(`node ${dst.id}: no input ${to[2]}`, dst.id, ['edges', i, 'to'])
    } else if (fed.has(e.to)) {
      add(`node ${dst.id}: input ${to[2]} has more than one edge`, dst.id, ['edges', i, 'to'])
    }
    fed.add(e.to)
  })
  return issues
}

const graphNodeSchema = z
  .object({
    id: z.string().regex(ID_PATTERN).describe('Kebab-case node id, unique in the graph.'),
    type: z.enum(GRAPH_NODE_TYPES).describe('Node type; its ports and params are declared by GRAPH_NODES in the engine.'),
    params: paramsSchema.describe('Param values and the values of unconnected inputs, by key.'),
    position: vec2Schema.describe('Editor position [x, y]; ignored by the compiler.'),
  })
  .strict()

const graphEdgeSchema = z
  .object({
    from: z.string().describe('Source `<nodeId>.<output port>`.'),
    to: z.string().describe('Target `<nodeId>.<input port>`; an input takes at most one edge.'),
  })
  .strict()

export const shaderGraphSchema = z
  .object({
    nodes: z.array(graphNodeSchema).describe(`Graph nodes (at most ${MAX_GRAPH_NODES}, exactly one of type output).`),
    edges: z.array(graphEdgeSchema).default([]).describe('Connections from an output port to an input port.'),
    output: z.string().describe('Id of the output node.'),
  })
  .strict()
  .superRefine((graph, ctx) => {
    for (const issue of graphIssues(graph)) ctx.addIssue({ code: 'custom', message: issue.message, path: issue.path })
  })

export const graphMaterialSchema = z
  .object({
    id: materialIdSchema,
    graph: shaderGraphSchema.describe('Node graph compiled to a standard node material.'),
  })
  .strict()

export const materialSpecSchema = z.union([presetMaterialSchema, moduleMaterialSchema, graphMaterialSchema])

export function isModuleMaterial(spec: MaterialSpec): spec is Extract<MaterialSpec, { module: string }> {
  return 'module' in spec
}

export function isGraphMaterial(spec: MaterialSpec): spec is Extract<MaterialSpec, { graph: ShaderGraph }> {
  return 'graph' in spec
}
