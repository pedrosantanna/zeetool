import { describe, expect, it } from 'vitest'
import { graphIssues, MAX_GRAPH_NODES, type ShaderGraph } from '@zee-tool/engine'
import { graphReducer, nextNodeId, nodeParamValue } from '../src/nodes/graphReducer'
import { connectionProblem, resolveGenericTypes } from '../src/nodes/graphTypes'
import { graphFromPreset } from '../src/nodes/convert'

const BASE: ShaderGraph = {
  nodes: [
    { id: 'tint', type: 'color', params: { color: '#ff0000' }, position: [0, 0] },
    { id: 'rough', type: 'float', params: { value: 0.3 }, position: [0, 120] },
    { id: 'output', type: 'output', params: { roughness: 0.9 }, position: [400, 0] },
  ],
  edges: [{ from: 'tint.color', to: 'output.color' }],
  output: 'output',
}

describe('graphReducer', () => {
  it('add-node appends a node with the given id, empty params and a rounded position', () => {
    const g = graphReducer(BASE, { type: 'add-node', nodeType: 'noise', id: 'noise-1', position: [10.4, 20.6] })
    expect(g.nodes.at(-1)).toEqual({ id: 'noise-1', type: 'noise', params: {}, position: [10, 21] })
    expect(g.edges).toBe(BASE.edges)
    expect(BASE.nodes).toHaveLength(3)
  })

  it('add-node picks the next free id when none is given', () => {
    const one = graphReducer(BASE, { type: 'add-node', nodeType: 'mix', position: [0, 0] })
    const two = graphReducer(one, { type: 'add-node', nodeType: 'mix', position: [0, 0] })
    expect(two.nodes.slice(-2).map((n) => n.id)).toEqual(['mix-1', 'mix-2'])
    expect(nextNodeId(two, 'mix')).toBe('mix-3')
    expect(nextNodeId(BASE, 'output')).toBe('output-1')
  })

  it('add-node refuses a second output node, a taken id and a full graph', () => {
    expect(graphReducer(BASE, { type: 'add-node', nodeType: 'output', position: [0, 0] })).toBe(BASE)
    expect(graphReducer(BASE, { type: 'add-node', nodeType: 'uv', id: 'tint', position: [0, 0] })).toBe(BASE)
    const full: ShaderGraph = {
      ...BASE,
      nodes: [
        ...BASE.nodes,
        ...Array.from({ length: MAX_GRAPH_NODES - 3 }, (_, i) => ({ id: `n-${i}`, type: 'uv' as const, params: {}, position: [0, 0] as [number, number] })),
      ],
    }
    expect(graphReducer(full, { type: 'add-node', nodeType: 'uv', position: [0, 0] })).toBe(full)
  })

  it('move-node sets the rounded position of one node', () => {
    const g = graphReducer(BASE, { type: 'move-node', id: 'rough', position: [33.3, -7.7] })
    expect(g.nodes[1]!.position).toEqual([33, -8])
    expect(g.nodes[0]).toBe(BASE.nodes[0])
    expect(graphReducer(BASE, { type: 'move-node', id: 'nope', position: [1, 1] })).toBe(BASE)
    expect(graphReducer(BASE, { type: 'move-node', id: 'rough', position: [0, 120] })).toBe(BASE)
  })

  it('set-param sets a value and undefined removes the key', () => {
    const set = graphReducer(BASE, { type: 'set-param', id: 'rough', key: 'value', value: 0.7 })
    expect(set.nodes[1]!.params).toEqual({ value: 0.7 })
    const cleared = graphReducer(set, { type: 'set-param', id: 'rough', key: 'value', value: undefined })
    expect(cleared.nodes[1]!.params).toEqual({})
    expect(graphReducer(BASE, { type: 'set-param', id: 'nope', key: 'value', value: 1 })).toBe(BASE)
    expect(graphReducer(BASE, { type: 'set-param', id: 'rough', key: 'value', value: 0.3 })).toBe(BASE)
  })

  it('connect adds an edge and drops the param of the now-connected input', () => {
    const g = graphReducer(BASE, { type: 'connect', from: 'rough.value', to: 'output.roughness' })
    expect(g.edges).toEqual([...BASE.edges, { from: 'rough.value', to: 'output.roughness' }])
    expect(g.nodes[2]!.params).toEqual({})
    expect(graphIssues(g)).toEqual([])
  })

  it('connect replaces an existing edge into the same input', () => {
    const withMix = graphReducer(BASE, { type: 'add-node', nodeType: 'mix', id: 'mix-1', position: [200, 0] })
    const g = graphReducer(withMix, { type: 'connect', from: 'mix-1.result', to: 'output.color' })
    expect(g.edges).toEqual([{ from: 'mix-1.result', to: 'output.color' }])
  })

  it('connect refuses unknown ports, a node feeding itself and an edge that already exists', () => {
    expect(graphReducer(BASE, { type: 'connect', from: 'rough.nope', to: 'output.roughness' })).toBe(BASE)
    expect(graphReducer(BASE, { type: 'connect', from: 'rough.value', to: 'output.nope' })).toBe(BASE)
    expect(graphReducer(BASE, { type: 'connect', from: 'ghost.value', to: 'output.roughness' })).toBe(BASE)
    expect(graphReducer(BASE, { type: 'connect', from: 'tint.color', to: 'output.color' })).toBe(BASE)
    const withMix = graphReducer(BASE, { type: 'add-node', nodeType: 'mix', id: 'mix-1', position: [0, 0] })
    expect(graphReducer(withMix, { type: 'connect', from: 'mix-1.result', to: 'mix-1.a' })).toBe(withMix)
  })

  it('disconnect removes the edge into an input', () => {
    const g = graphReducer(BASE, { type: 'disconnect', to: 'output.color' })
    expect(g.edges).toEqual([])
    expect(graphReducer(BASE, { type: 'disconnect', to: 'output.roughness' })).toBe(BASE)
  })

  it('delete-node removes the node and every edge touching it', () => {
    let g = graphReducer(BASE, { type: 'add-node', nodeType: 'mix', id: 'mix-1', position: [0, 0] })
    g = graphReducer(g, { type: 'connect', from: 'tint.color', to: 'mix-1.a' })
    g = graphReducer(g, { type: 'connect', from: 'mix-1.result', to: 'output.emissive' })
    const out = graphReducer(g, { type: 'delete-node', id: 'mix-1' })
    expect(out.nodes.map((n) => n.id)).toEqual(['tint', 'rough', 'output'])
    expect(out.edges).toEqual([{ from: 'tint.color', to: 'output.color' }])
    const noTint = graphReducer(BASE, { type: 'delete-node', id: 'tint' })
    expect(noTint.edges).toEqual([])
  })

  it('delete-node refuses the output node and unknown ids', () => {
    expect(graphReducer(BASE, { type: 'delete-node', id: 'output' })).toBe(BASE)
    expect(graphReducer(BASE, { type: 'delete-node', id: 'nope' })).toBe(BASE)
  })
})

describe('nodeParamValue', () => {
  it('normalizes a value and returns undefined for the default', () => {
    const num = { key: 'value', label: 'Value', type: 'number' as const, default: 0, min: 0, max: 1 }
    expect(nodeParamValue(num, 5)).toBe(1)
    expect(nodeParamValue(num, 0)).toBeUndefined()
    const col = { key: 'color', label: 'Color', type: 'color' as const, default: '#ffffff' }
    expect(nodeParamValue(col, '#FF0000')).toBe('#ff0000')
    expect(nodeParamValue(col, '#FFFFFF')).toBeUndefined()
  })
})

describe('graph types', () => {
  const g: ShaderGraph = {
    nodes: [
      { id: 'uv', type: 'uv', params: {}, position: [0, 0] },
      { id: 'tint', type: 'color', params: {}, position: [0, 0] },
      { id: 'num', type: 'float', params: {}, position: [0, 0] },
      { id: 'mix', type: 'mix', params: {}, position: [0, 0] },
      { id: 'add', type: 'add', params: {}, position: [0, 0] },
      { id: 'output', type: 'output', params: {}, position: [0, 0] },
    ],
    edges: [{ from: 'tint.color', to: 'mix.a' }],
    output: 'output',
  }

  it('resolves generic node types from their connected inputs', () => {
    const t = resolveGenericTypes(g)
    expect(t.get('mix')).toBe('color')
    expect(t.get('add')).toBe('float')
  })

  it('accepts matching types, float broadcasts and color into vec3', () => {
    expect(connectionProblem(g, 'num.value', 'output.roughness')).toBeNull()
    expect(connectionProblem(g, 'num.value', 'output.color')).toBeNull()
    expect(connectionProblem(g, 'mix.result', 'output.color')).toBeNull()
    expect(connectionProblem(g, 'uv.uv', 'add.a')).toBeNull()
    expect(connectionProblem(g, 'num.value', 'mix.b')).toBeNull()
  })

  it('refuses mismatched types with the compiler wording', () => {
    expect(connectionProblem(g, 'tint.color', 'output.roughness')).toBe('input roughness expects float, got color')
    expect(connectionProblem(g, 'uv.uv', 'mix.b')).toBe('input b expects color, got vec2')
    expect(connectionProblem(g, 'uv.uv', 'output.color')).toBe('input color expects color, got vec2')
  })

  it('replacing the only typed generic input is judged without that edge', () => {
    expect(connectionProblem(g, 'uv.uv', 'mix.a')).toBeNull()
  })

  it('refuses a node feeding itself and unknown ports', () => {
    expect(connectionProblem(g, 'mix.result', 'mix.b')).toBe('a node cannot feed itself')
    expect(connectionProblem(g, 'num.nope', 'mix.b')).toBe('unknown port')
  })
})

describe('graphFromPreset', () => {
  it('pbr becomes constants wired into the output and stays valid', () => {
    const g = graphFromPreset({
      id: 'main',
      preset: 'pbr',
      params: { color: '#ff0000', roughness: 0.2, metalness: 1, emissive: '#00ff00', emissiveIntensity: 2 },
    })
    expect(graphIssues(g)).toEqual([])
    const byId = new Map(g.nodes.map((n) => [n.id, n]))
    expect(byId.get('base-color')!.params).toEqual({ color: '#ff0000' })
    expect(byId.get('roughness')!.params).toEqual({ value: 0.2 })
    expect(byId.get('metalness')!.params).toEqual({ value: 1 })
    expect(byId.get('emissive')!.params).toEqual({ color: '#00ff00' })
    expect(byId.get('emissive-intensity')!.params).toEqual({ value: 2 })
    expect(g.edges).toEqual(
      expect.arrayContaining([
        { from: 'base-color.color', to: 'output.color' },
        { from: 'roughness.value', to: 'output.roughness' },
        { from: 'metalness.value', to: 'output.metalness' },
        { from: 'emissive.color', to: 'emissive-scale.a' },
        { from: 'emissive-intensity.value', to: 'emissive-scale.b' },
        { from: 'emissive-scale.result', to: 'output.emissive' },
      ]),
    )
    expect(g.edges).toHaveLength(6)
    expect(g.output).toBe('output')
  })

  it('pbr defaults keep only the non-default values', () => {
    const g = graphFromPreset({ id: 'main', preset: 'pbr', params: {} })
    const byId = new Map(g.nodes.map((n) => [n.id, n]))
    expect(byId.get('base-color')!.params).toEqual({ color: '#bfbfbf' })
    expect(byId.get('roughness')!.params).toEqual({ value: 0.5 })
    expect(byId.get('metalness')!.params).toEqual({})
    expect(byId.get('emissive')!.params).toEqual({ color: '#000000' })
  })

  it('other presets become color → output.color with the preset color', () => {
    const g = graphFromPreset({ id: 'main', preset: 'toon', params: { color: '#123456', bands: 4 } })
    expect(graphIssues(g)).toEqual([])
    expect(g.nodes.map((n) => [n.id, n.type])).toEqual([
      ['base-color', 'color'],
      ['output', 'output'],
    ])
    expect(g.nodes[0]!.params).toEqual({ color: '#123456' })
    expect(g.edges).toEqual([{ from: 'base-color.color', to: 'output.color' }])
    const clay = graphFromPreset({ id: 'main', preset: 'clay', params: {} })
    expect(clay.nodes[0]!.params).toEqual({ color: '#c9b7a5' })
  })
})
