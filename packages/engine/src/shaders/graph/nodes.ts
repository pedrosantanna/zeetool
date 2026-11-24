// Node types of the shader graph. Data plus build functions; it only imports types, so the schema
// (and Node consumers of the package root) can read the port tables without loading three.
import type * as TSL from 'three/tsl'
import type { Node } from 'three/webgpu'
import type { GraphNodeType } from '../../schema/material.js'
import type { ParamDef } from '../params.js'

/** Value types flowing along edges. `color` converts to `vec3`; `float` broadcasts to any vec type. */
export type GraphValueType = 'float' | 'vec2' | 'vec3' | 'color'
export const GRAPH_VALUE_TYPES: readonly GraphValueType[] = ['float', 'vec2', 'vec3', 'color']

/** Built-in node used by an unconnected input instead of a param value. */
export type GraphBuiltin = 'uv' | 'positionLocal'

export interface GraphInputDef {
  key: string
  label: string
  /** Expected type. Ignored for generic inputs, which take the node's resolved type. */
  type: GraphValueType
  /** Generic inputs all share one type: the widest connected one (`float` when none is connected). */
  generic?: boolean
  /** Types accepted besides `type` and the implicit conversions. */
  accepts?: GraphValueType[]
  /** Unconnected value: a number (float inputs), a `#rrggbb` color, or a built-in node. */
  default: number | string | { builtin: GraphBuiltin }
  min?: number
  max?: number
  step?: number
}

export interface GraphOutputDef {
  key: string
  label: string
  /** `generic` outputs have the node's resolved generic type. */
  type: GraphValueType | 'generic'
}

type Uniform = Node & { value: unknown }

export interface GraphBuildArgs {
  tsl: typeof TSL
  /** Every input, connected or not, already converted to its expected (or resolved generic) type. */
  inputs: Record<string, Node>
  /** Param uniforms by param key (texture params are texture nodes). */
  uniforms: Record<string, Uniform>
  /** Resolved generic type of the node (`float` when it has no connected generic input). */
  type: GraphValueType
}

export type GraphNodeCategory = 'input' | 'math' | 'texture' | 'output'

export interface GraphNodeDef {
  type: GraphNodeType
  label: string
  category: GraphNodeCategory
  inputs: GraphInputDef[]
  outputs: GraphOutputDef[]
  /** Params that are not inputs (rendered as fields by the node editor). */
  params: ParamDef[]
  /** Returns one node per output key. The `output` node returns its inputs (material slots). */
  build(args: GraphBuildArgs): Record<string, Node>
}

const float = (key: string, label: string, def: number, range: Partial<Pick<GraphInputDef, 'min' | 'max' | 'step'>> = {}): GraphInputDef => ({
  key,
  label,
  type: 'float',
  default: def,
  ...range,
})
const generic = (key: string, label: string, def: number): GraphInputDef => ({ key, label, type: 'float', generic: true, default: def })
const out = (key: string, label: string, type: GraphOutputDef['type']): GraphOutputDef => ({ key, label, type })
const result = [out('result', 'Result', 'generic')]

// `Node` from @types/three does not carry the TSL operator methods for every subtype; this keeps the
// build functions readable.
type Ops = Node & {
  add(b: Node): Node
  sub(b: Node): Node
  mul(b: Node): Node
  rgb: Node
  a: Node
  sample(uv: Node): Node
}
const ops = (n: Node): Ops => n as Ops
const N = (n: unknown): Node => n as Node

export const GRAPH_NODES: Record<GraphNodeType, GraphNodeDef> = {
  uv: {
    type: 'uv',
    label: 'UV',
    category: 'input',
    inputs: [],
    outputs: [out('uv', 'UV', 'vec2')],
    params: [],
    build: ({ tsl }) => ({ uv: N(tsl.uv()) }),
  },
  time: {
    type: 'time',
    label: 'Time',
    category: 'input',
    inputs: [],
    outputs: [out('time', 'Seconds', 'float')],
    params: [{ key: 'speed', label: 'Speed', type: 'number', default: 1, min: -10, max: 10, step: 0.1 }],
    build: ({ tsl, uniforms }) => ({ time: ops(N(tsl.time)).mul(uniforms.speed!) }),
  },
  position: {
    type: 'position',
    label: 'Position',
    category: 'input',
    inputs: [],
    outputs: [out('position', 'Local position', 'vec3')],
    params: [],
    build: ({ tsl }) => ({ position: N(tsl.positionLocal) }),
  },
  normal: {
    type: 'normal',
    label: 'Normal',
    category: 'input',
    inputs: [],
    outputs: [out('normal', 'World normal', 'vec3')],
    params: [],
    build: ({ tsl }) => ({ normal: N(tsl.normalWorld) }),
  },
  color: {
    type: 'color',
    label: 'Color',
    category: 'input',
    inputs: [],
    outputs: [out('color', 'Color', 'color')],
    params: [{ key: 'color', label: 'Color', type: 'color', default: '#ffffff' }],
    build: ({ uniforms }) => ({ color: uniforms.color! }),
  },
  float: {
    type: 'float',
    label: 'Number',
    category: 'input',
    inputs: [],
    outputs: [out('value', 'Value', 'float')],
    params: [{ key: 'value', label: 'Value', type: 'number', default: 0, step: 0.01 }],
    build: ({ uniforms }) => ({ value: uniforms.value! }),
  },
  vec3: {
    type: 'vec3',
    label: 'Vector 3',
    category: 'input',
    inputs: [float('x', 'X', 0, { step: 0.01 }), float('y', 'Y', 0, { step: 0.01 }), float('z', 'Z', 0, { step: 0.01 })],
    outputs: [out('vec', 'Vector', 'vec3')],
    params: [],
    build: ({ tsl, inputs }) => ({ vec: N(tsl.vec3(inputs.x! as never, inputs.y! as never, inputs.z! as never)) }),
  },
  texture: {
    type: 'texture',
    label: 'Texture',
    category: 'texture',
    inputs: [{ key: 'uv', label: 'UV', type: 'vec2', default: { builtin: 'uv' } }],
    outputs: [out('color', 'Color', 'color'), out('alpha', 'Alpha', 'float')],
    params: [{ key: 'texture', label: 'Texture', type: 'texture', default: 'builtin:matcaps/clay.png' }],
    build: ({ inputs, uniforms }) => {
      const sample = ops(ops(uniforms.texture!).sample(inputs.uv!))
      return { color: sample.rgb, alpha: sample.a }
    },
  },
  noise: {
    type: 'noise',
    label: 'Noise',
    category: 'texture',
    inputs: [
      { key: 'position', label: 'Position', type: 'vec3', accepts: ['vec2'], default: { builtin: 'positionLocal' } },
      float('scale', 'Scale', 1, { min: 0, max: 100, step: 0.1 }),
    ],
    outputs: [out('value', 'Value', 'float')],
    params: [],
    // Perlin noise, roughly −1…1.
    build: ({ tsl, inputs }) => ({ value: N(tsl.mx_noise_float(ops(inputs.position!).mul(inputs.scale!) as never)) }),
  },
  fresnel: {
    type: 'fresnel',
    label: 'Fresnel',
    category: 'input',
    inputs: [float('power', 'Power', 2, { min: 0, max: 16, step: 0.1 })],
    outputs: [out('value', 'Value', 'float')],
    params: [],
    // pow(1 − N·V, power); 1 − N·V is clamped because interpolated normals can face slightly away.
    build: ({ tsl, inputs }) => ({
      value: N(
        tsl.pow(tsl.clamp(tsl.float(1).sub(tsl.dot(tsl.normalView, tsl.positionViewDirection)), 0, 1), inputs.power! as never),
      ),
    }),
  },
  mix: {
    type: 'mix',
    label: 'Mix',
    category: 'math',
    inputs: [generic('a', 'A', 0), generic('b', 'B', 1), generic('t', 'Factor', 0.5)],
    outputs: result,
    params: [],
    build: ({ tsl, inputs }) => ({ result: N(tsl.mix(inputs.a! as never, inputs.b! as never, inputs.t! as never)) }),
  },
  add: {
    type: 'add',
    label: 'Add',
    category: 'math',
    inputs: [generic('a', 'A', 0), generic('b', 'B', 0)],
    outputs: result,
    params: [],
    build: ({ inputs }) => ({ result: ops(inputs.a!).add(inputs.b!) }),
  },
  multiply: {
    type: 'multiply',
    label: 'Multiply',
    category: 'math',
    inputs: [generic('a', 'A', 1), generic('b', 'B', 1)],
    outputs: result,
    params: [],
    build: ({ inputs }) => ({ result: ops(inputs.a!).mul(inputs.b!) }),
  },
  subtract: {
    type: 'subtract',
    label: 'Subtract',
    category: 'math',
    inputs: [generic('a', 'A', 0), generic('b', 'B', 0)],
    outputs: result,
    params: [],
    build: ({ inputs }) => ({ result: ops(inputs.a!).sub(inputs.b!) }),
  },
  step: {
    type: 'step',
    label: 'Step',
    category: 'math',
    inputs: [generic('edge', 'Edge', 0.5), generic('x', 'X', 0)],
    outputs: result,
    params: [],
    build: ({ tsl, inputs }) => ({ result: N(tsl.step(inputs.edge! as never, inputs.x! as never)) }),
  },
  smoothstep: {
    type: 'smoothstep',
    label: 'Smoothstep',
    category: 'math',
    inputs: [generic('edge0', 'Low', 0), generic('edge1', 'High', 1), generic('x', 'X', 0)],
    outputs: result,
    params: [],
    build: ({ tsl, inputs }) => ({ result: N(tsl.smoothstep(inputs.edge0! as never, inputs.edge1! as never, inputs.x! as never)) }),
  },
  sin: {
    type: 'sin',
    label: 'Sine',
    category: 'math',
    inputs: [generic('x', 'X', 0)],
    outputs: result,
    params: [],
    build: ({ tsl, inputs }) => ({ result: N(tsl.sin(inputs.x! as never)) }),
  },
  remap: {
    type: 'remap',
    label: 'Remap',
    category: 'math',
    inputs: [
      generic('value', 'Value', 0),
      generic('inMin', 'In min', 0),
      generic('inMax', 'In max', 1),
      generic('outMin', 'Out min', 0),
      generic('outMax', 'Out max', 1),
    ],
    outputs: result,
    params: [],
    build: ({ tsl, inputs }) => ({
      result: N(
        tsl.remap(inputs.value! as never, inputs.inMin! as never, inputs.inMax! as never, inputs.outMin! as never, inputs.outMax! as never),
      ),
    }),
  },
  output: {
    type: 'output',
    label: 'Material output',
    category: 'output',
    inputs: [
      { key: 'color', label: 'Color', type: 'color', accepts: ['vec3'], default: '#bfbfbf' },
      float('roughness', 'Roughness', 0.5, { min: 0, max: 1, step: 0.01 }),
      float('metalness', 'Metalness', 0, { min: 0, max: 1, step: 0.01 }),
      { key: 'emissive', label: 'Emissive', type: 'color', accepts: ['vec3'], default: '#000000' },
      float('opacity', 'Opacity', 1, { min: 0, max: 1, step: 0.01 }),
    ],
    outputs: [],
    params: [],
    build: ({ inputs }) => ({ ...inputs }),
  },
}

/** The ParamDef for an input's unconnected value, or null for built-in defaults (uv, position). */
export function inputParamDef(input: GraphInputDef): ParamDef | null {
  if (typeof input.default === 'object') return null
  if (typeof input.default === 'string') return { key: input.key, label: input.label, type: 'color', default: input.default }
  const def: ParamDef = { key: input.key, label: input.label, type: 'number', default: input.default }
  if (input.min !== undefined) def.min = input.min
  if (input.max !== undefined) def.max = input.max
  if (input.step !== undefined) def.step = input.step
  return def
}

/**
 * What a node's `params` may hold given which inputs are connected: its own params, then the value of
 * each unconnected input. The node editor renders these as fields.
 */
export function nodeParamDefs(def: GraphNodeDef, connected: ReadonlySet<string>): ParamDef[] {
  const out = [...def.params]
  for (const input of def.inputs) {
    if (connected.has(input.key)) continue
    const p = inputParamDef(input)
    if (p) out.push(p)
  }
  return out
}
