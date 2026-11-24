import { BoxGeometry, Color, Group, Mesh, MeshBasicMaterial, Texture } from 'three'
import { MeshStandardNodeMaterial } from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import {
  GRAPH_NODE_TYPES,
  type GraphNode,
  type GraphNodeType,
  graphMaterialSchema,
  isGraphMaterial,
  isModuleMaterial,
  type MaterialSpec,
  materialSpecSchema,
  MAX_GRAPH_NODES,
  type ParamValue,
  type ShaderGraph,
} from '../src/schema/material.js'
import { objectFileSchema } from '../src/schema/object.js'
import { createMaterial, createMaterialContext, type MaterialContext, materialKey } from '../src/shaders/createMaterial.js'
import { compileGraph, GraphError, graphTopologyHash } from '../src/shaders/graph/compile.js'
import { GRAPH_NODES, nodeParamDefs } from '../src/shaders/graph/nodes.js'
import { MaterialBinder } from '../src/stage/materialBinding.js'

function ctx(overrides: Partial<MaterialContext> = {}): MaterialContext {
  return {
    ...createMaterialContext({
      objectBaseUrl: 'http://x/objects/',
      builtinBaseUrl: 'http://x/builtin/',
      loadTexture: async () => new Texture(),
    }),
    ...overrides,
  }
}

const node = (id: string, type: GraphNodeType, params: Record<string, ParamValue> = {}): GraphNode => ({
  id,
  type,
  params,
  position: [0, 0],
})

function graph(nodes: GraphNode[], edges: [string, string][], output = 'out'): ShaderGraph {
  return { nodes, edges: edges.map(([from, to]) => ({ from, to })), output }
}

/** colorA/colorB mixed by noise into the output color, fresnel into emissive. */
function sampleGraph(): ShaderGraph {
  return graph(
    [
      node('color-a', 'color', { color: '#ff0000' }),
      node('color-b', 'color', { color: '#0000ff' }),
      node('noise', 'noise', { scale: 4 }),
      node('blend', 'mix'),
      node('rim', 'fresnel', { power: 3 }),
      node('out', 'output', { roughness: 0.3 }),
    ],
    [
      ['color-a.color', 'blend.a'],
      ['color-b.color', 'blend.b'],
      ['noise.value', 'blend.t'],
      ['blend.result', 'out.color'],
      ['rim.value', 'out.emissive'],
    ],
  )
}

const graphSpec = (g: ShaderGraph): MaterialSpec => ({ id: 'g', graph: g })

async function rejection(p: Promise<unknown>): Promise<unknown> {
  return p.then(
    () => null,
    (e: unknown) => e,
  )
}

describe('graph material schema', () => {
  it('accepts a graph material and keeps preset/module materials parsing', () => {
    const spec = graphSpec(sampleGraph())
    expect(materialSpecSchema.parse(spec)).toEqual(spec)
    expect(graphMaterialSchema.parse(spec)).toEqual(spec)
    expect(isGraphMaterial(spec)).toBe(true)
    expect(isModuleMaterial(spec)).toBe(false)
    const pbr: MaterialSpec = { id: 'p', preset: 'pbr', params: {} }
    const mod: MaterialSpec = { id: 'm', module: './x.tsl.js', params: {} }
    expect(isGraphMaterial(pbr)).toBe(false)
    expect(isGraphMaterial(mod)).toBe(false)
    expect(materialSpecSchema.parse(pbr)).toEqual(pbr)
    expect(materialSpecSchema.parse(mod)).toEqual(mod)
  })

  it('is accepted in the object file materials array (no version bump)', () => {
    const materials = objectFileSchema.shape.materials.parse([graphSpec(sampleGraph())])
    expect(isGraphMaterial(materials[0]!)).toBe(true)
  })

  const bad: [string, (g: ShaderGraph) => unknown, RegExp][] = [
    ['non-kebab node id', (g) => ((g.nodes[0]!.id = 'Color_A'), g), /./],
    ['duplicate node ids', (g) => ((g.nodes[1]!.id = 'color-a'), g), /duplicate node id color-a/],
    ['unknown node type', (g) => ((g.nodes[0] as { type: string }).type = 'blur', g), /./],
    ['edge to an unknown node', (g) => (g.edges.push({ from: 'ghost.value', to: 'out.opacity' }), g), /unknown node ghost/],
    ['edge from an unknown output port', (g) => ((g.edges[0]!.from = 'color-a.rgb'), g), /node color-a: no output rgb/],
    ['edge to an unknown input port', (g) => ((g.edges[0]!.to = 'blend.c'), g), /node blend: no input c/],
    ['edge without a port', (g) => ((g.edges[0]!.from = 'color-a'), g), /expected <node>\.<port>/],
    ['two edges into one input', (g) => (g.edges.push({ from: 'color-a.color', to: 'out.color' }), g), /node out: input color has more than one edge/],
    ['no output node', (g) => ((g.nodes = g.nodes.filter((x) => x.type !== 'output')), g), /exactly one output node, found 0/],
    ['two output nodes', (g) => (g.nodes.push(node('out-2', 'output')), g), /exactly one output node, found 2/],
    ['output pointing at another node', (g) => ((g.output = 'blend'), g), /output "blend" is not the output node/],
    ['non-finite position', (g) => ((g.nodes[0]!.position = [Infinity, 0]), g), /./],
    [
      'too many nodes',
      (g) => {
        for (let i = 0; i < MAX_GRAPH_NODES; i++) g.nodes.push(node(`f-${i}`, 'float'))
        return g
      },
      /at most 128 nodes/,
    ],
  ]
  for (const [label, mutate, message] of bad) {
    it(`rejects ${label}`, () => {
      const r = graphMaterialSchema.safeParse(graphSpec(mutate(sampleGraph()) as ShaderGraph))
      expect(r.success).toBe(false)
      expect(r.error!.issues.map((i) => i.message).join('\n')).toMatch(message)
    })
  }

  it('rejects params on a graph material', () => {
    expect(materialSpecSchema.safeParse({ id: 'g', graph: sampleGraph(), params: {} }).success).toBe(false)
  })
})

describe('node definitions', () => {
  it('declares every node type', () => {
    expect(Object.keys(GRAPH_NODES).sort()).toEqual([...GRAPH_NODE_TYPES].sort())
    expect(GRAPH_NODES.output.outputs).toEqual([])
    expect(GRAPH_NODES.output.inputs.map((i) => i.key)).toEqual(['color', 'roughness', 'metalness', 'emissive', 'opacity'])
    expect(GRAPH_NODES.remap.inputs.map((i) => i.key)).toEqual(['value', 'inMin', 'inMax', 'outMin', 'outMax'])
  })

  it('nodeParamDefs lists params plus the value defaults of unconnected inputs', () => {
    const defs = nodeParamDefs(GRAPH_NODES.mix, new Set(['a']))
    expect(defs.map((d) => [d.key, d.type])).toEqual([
      ['b', 'number'],
      ['t', 'number'],
    ])
    expect(nodeParamDefs(GRAPH_NODES.texture, new Set()).map((d) => d.key)).toEqual(['texture'])
    expect(nodeParamDefs(GRAPH_NODES.output, new Set()).map((d) => [d.key, d.type])).toEqual([
      ['color', 'color'],
      ['roughness', 'number'],
      ['metalness', 'number'],
      ['emissive', 'color'],
      ['opacity', 'number'],
    ])
  })
})

describe('compileGraph', () => {
  it('compiles a simple graph into a MeshStandardNodeMaterial with uniforms per value', async () => {
    const out = await compileGraph(sampleGraph(), ctx())
    expect(out.material).toBeInstanceOf(MeshStandardNodeMaterial)
    expect(out.material.colorNode).not.toBeNull()
    expect(out.material.emissiveNode).not.toBeNull()
    expect(out.material.roughnessNode).not.toBeNull()
    expect(out.warnings).toEqual([])
    expect((out.uniforms['color-a.color']!.value as Color).getHexString()).toBe('ff0000')
    expect(out.uniforms['noise.scale']!.value).toBe(4)
    expect(out.uniforms['rim.power']!.value).toBe(3)
    expect(out.uniforms['out.roughness']!.value).toBe(0.3)
    expect(out.uniforms['out.metalness']!.value).toBe(0)
    // Connected inputs have no uniform.
    expect(out.uniforms['blend.a']).toBeUndefined()
    expect(out.uniforms['out.color']).toBeUndefined()
    expect(out.material.transparent).toBe(false)
    out.dispose()
  })

  it('compiles a graph that uses every node type', async () => {
    const g = graph(
      [
        node('uv', 'uv'),
        node('time', 'time', { speed: 2 }),
        node('pos', 'position'),
        node('nrm', 'normal'),
        node('col', 'color'),
        node('num', 'float', { value: 0.25 }),
        node('v3', 'vec3', { x: 1 }),
        node('tex', 'texture', { texture: 'builtin:matcaps/studio.png' }),
        node('noise', 'noise'),
        node('fres', 'fresnel'),
        node('wave', 'sin'),
        node('sum', 'add'),
        node('prod', 'multiply'),
        node('diff', 'subtract'),
        node('edge', 'step'),
        node('soft', 'smoothstep'),
        node('map', 'remap', { outMin: 0.2 }),
        node('blend', 'mix'),
        node('out', 'output'),
      ],
      [
        ['uv.uv', 'tex.uv'],
        ['pos.position', 'noise.position'],
        ['time.time', 'wave.x'],
        ['nrm.normal', 'sum.a'],
        ['v3.vec', 'sum.b'],
        ['sum.result', 'prod.a'],
        ['col.color', 'prod.b'],
        ['tex.color', 'diff.a'],
        ['num.value', 'diff.b'],
        ['noise.value', 'edge.x'],
        ['fres.value', 'soft.x'],
        ['wave.result', 'map.value'],
        ['prod.result', 'blend.a'],
        ['diff.result', 'blend.b'],
        ['map.result', 'blend.t'],
        ['blend.result', 'out.color'],
        ['edge.result', 'out.roughness'],
        ['soft.result', 'out.metalness'],
        ['tex.alpha', 'out.opacity'],
      ],
    )
    const loaded: string[] = []
    const out = await compileGraph(g, ctx({ loadTexture: async (url) => (loaded.push(url), new Texture()) }))
    expect(out.warnings).toEqual([])
    expect(loaded).toEqual(['http://x/builtin/matcaps/studio.png'])
    expect(out.material.transparent).toBe(true)
    expect(out.material.opacityNode).not.toBeNull()
    expect(out.uniforms['time.speed']!.value).toBe(2)
    expect(out.uniforms['v3.x']!.value).toBe(1)
    expect(out.uniforms['v3.y']!.value).toBe(0)
    expect(out.uniforms['map.outMin']!.value).toBe(0.2)
    out.dispose()
  })

  it('reports a cycle with the nodes on it', async () => {
    const g = graph(
      [node('out', 'output'), node('a', 'add'), node('b', 'multiply')],
      [
        ['a.result', 'b.a'],
        ['b.result', 'a.a'],
        ['a.result', 'out.roughness'],
      ],
    )
    const err = await rejection(compileGraph(g, ctx()))
    expect(err).toBeInstanceOf(GraphError)
    expect((err as GraphError).message).toBe('cycle through nodes a → b → a')
    expect((err as GraphError).nodeId).toBe('a')
    expect((err as GraphError).name).toBe('GraphError')
  })

  it('reports a self loop', async () => {
    const g = graph([node('out', 'output'), node('s', 'sin')], [['s.result', 's.x']])
    const err = (await rejection(compileGraph(g, ctx()))) as GraphError
    expect(err.message).toBe('cycle through nodes s → s')
    expect(err.nodeId).toBe('s')
  })

  it('reports a type mismatch on the input that has it', async () => {
    const g = graph([node('uv', 'uv'), node('out', 'output')], [['uv.uv', 'out.color']])
    const err = (await rejection(compileGraph(g, ctx()))) as GraphError
    expect(err).toBeInstanceOf(GraphError)
    expect(err.message).toBe('node out: input color expects color, got vec2')
    expect(err.nodeId).toBe('out')
  })

  it('reports a mismatch between the connected inputs of a generic node', async () => {
    const g = graph(
      [node('uv', 'uv'), node('pos', 'position'), node('sum', 'add'), node('out', 'output')],
      [
        ['uv.uv', 'sum.a'],
        ['pos.position', 'sum.b'],
      ],
    )
    const err = (await rejection(compileGraph(g, ctx()))) as GraphError
    expect(err.message).toBe('node sum: input b expects vec2, got vec3')
    expect(err.nodeId).toBe('sum')
  })

  it('a generic result flows its type downstream', async () => {
    const g = graph(
      [node('uv', 'uv'), node('k', 'float'), node('prod', 'multiply'), node('out', 'output')],
      [
        ['uv.uv', 'prod.a'],
        ['k.value', 'prod.b'],
        ['prod.result', 'out.roughness'],
      ],
    )
    const err = (await rejection(compileGraph(g, ctx()))) as GraphError
    expect(err.message).toBe('node out: input roughness expects float, got vec2')
  })

  it('converts float to vec types and color to vec3, and accepts vec3 into color slots', async () => {
    const g = graph(
      [
        node('k', 'float', { value: 0.5 }),
        node('col', 'color'),
        node('pos', 'position'),
        node('sum', 'add'),
        node('noise', 'noise'),
        node('out', 'output'),
      ],
      [
        ['col.color', 'sum.a'],
        ['pos.position', 'sum.b'],
        ['col.color', 'noise.position'],
        ['sum.result', 'out.color'],
        ['k.value', 'out.emissive'],
        ['noise.value', 'out.roughness'],
      ],
    )
    const out = await compileGraph(g, ctx())
    expect(out.material.colorNode).not.toBeNull()
    out.dispose()
  })

  it('warns about nodes that do not reach the output and about unknown params', async () => {
    const g = graph([node('lonely', 'float'), node('out', 'output', { shiny: 1 })], [])
    const out = await compileGraph(g, ctx())
    expect(out.warnings).toEqual(['node lonely: not connected to the output', 'node out: shiny: unknown parameter, ignored'])
    out.dispose()
  })

  it('rejects structural problems with GraphError', async () => {
    const g = sampleGraph()
    g.edges[0]!.to = 'blend.c'
    const err = (await rejection(compileGraph(g, ctx()))) as GraphError
    expect(err).toBeInstanceOf(GraphError)
    expect(err.message).toBe('node blend: no input c')
    expect(err.nodeId).toBe('blend')
  })

  it('update with the same topology only writes uniforms', async () => {
    const out = await compileGraph(sampleGraph(), ctx())
    const colorNode = out.material.colorNode
    const scale = out.uniforms['noise.scale']!
    const next = sampleGraph()
    next.nodes[2]!.params = { scale: 9 }
    next.nodes[0]!.params = { color: '#00ff00' }
    next.nodes[5]!.params = { opacity: 0.5 }
    next.nodes[5]!.position = [100, 40]
    expect(await out.update(next)).toEqual([])
    expect(out.uniforms['noise.scale']).toBe(scale)
    expect(scale.value).toBe(9)
    expect((out.uniforms['color-a.color']!.value as Color).getHexString()).toBe('00ff00')
    expect(out.uniforms['out.roughness']!.value).toBe(0.5) // back to the default
    expect(out.uniforms['out.opacity']!.value).toBe(0.5)
    expect(out.material.transparent).toBe(true)
    expect(out.material.colorNode).toBe(colorNode)

    const warn = sampleGraph()
    warn.nodes[2]!.params = { scale: 'big' }
    expect(await out.update(warn)).toEqual(['node noise: scale: expected number, using default'])
    out.dispose()
  })

  it('update with a different topology returns false', async () => {
    const out = await compileGraph(sampleGraph(), ctx())
    const rewired = sampleGraph()
    rewired.edges.pop()
    expect(await out.update(rewired)).toBe(false)
    const retyped = sampleGraph()
    retyped.nodes[1]!.type = 'float'
    retyped.nodes[1]!.params = {}
    retyped.edges[1]!.from = 'color-b.value'
    expect(await out.update(retyped)).toBe(false)
    out.dispose()
  })

  it('texture params reload through the texture slot on update', async () => {
    const textures: Texture[] = []
    const c = ctx({ loadTexture: async () => (textures.push(new Texture()), textures.at(-1)!) })
    const g = graph([node('tex', 'texture'), node('out', 'output')], [['tex.color', 'out.color']])
    const out = await compileGraph(g, c)
    expect(textures).toHaveLength(1)
    const texNode = out.uniforms['tex.texture']!
    expect(texNode.value).toBe(textures[0])
    expect(await out.update(g)).toEqual([])
    expect(textures).toHaveLength(1)
    const next = structuredClone(g)
    next.nodes[0]!.params = { texture: './wood.png' }
    expect(await out.update(next)).toEqual([])
    expect(textures).toHaveLength(2)
    expect(texNode.value).toBe(textures[1])
    out.dispose()
  })

  it('a texture that fails to load is a warning and a placeholder', async () => {
    const g = graph([node('tex', 'texture', { texture: './nope.png' }), node('out', 'output')], [['tex.color', 'out.color']])
    const out = await compileGraph(
      g,
      ctx({
        loadTexture: async () => {
          throw new Error('404')
        },
      }),
    )
    expect(out.warnings).toEqual(['node tex: texture: could not load "./nope.png" (404)'])
    expect(out.uniforms['tex.texture']!.value).toBeInstanceOf(Texture)
    out.dispose()
  })
})

describe('graph topology hash', () => {
  it('ignores params, positions and node order; changes with types, edges and output', () => {
    const base = graphTopologyHash(sampleGraph())
    const moved = sampleGraph()
    moved.nodes[0]!.position = [5, 5]
    moved.nodes[0]!.params = { color: '#123456' }
    moved.nodes.reverse()
    moved.edges.reverse()
    expect(graphTopologyHash(moved)).toBe(base)
    const rewired = sampleGraph()
    rewired.edges[0]!.to = 'blend.b'
    rewired.edges[1]!.to = 'blend.a'
    expect(graphTopologyHash(rewired)).not.toBe(base)
    const retyped = sampleGraph()
    retyped.nodes[3]!.type = 'add'
    expect(graphTopologyHash(retyped)).not.toBe(base)
  })

  it('materialKey for graphs is graph:<topology hash>', () => {
    const spec = graphSpec(sampleGraph())
    expect(materialKey(spec, ctx())).toBe(`graph:${graphTopologyHash(sampleGraph())}`)
  })
})

describe('createMaterial with graphs', () => {
  it('dispatches graph specs to the compiler', async () => {
    const build = await createMaterial(graphSpec(sampleGraph()), ctx())
    expect(build.key).toBe(`graph:${graphTopologyHash(sampleGraph())}`)
    expect(build.material).toBeInstanceOf(MeshStandardNodeMaterial)
    expect(build.shells).toEqual([])
    expect(build.params).toEqual([])
    expect(build.uniforms['noise.scale']!.value).toBe(4)
    const next = sampleGraph()
    next.nodes[2]!.params = { scale: 2 }
    expect(await build.updateGraph!(next)).toEqual([])
    expect(build.uniforms['noise.scale']!.value).toBe(2)
    build.dispose()
  })

  it('rejects with GraphError for a broken graph', async () => {
    const g = graph([node('uv', 'uv'), node('out', 'output')], [['uv.uv', 'out.color']])
    const err = await rejection(createMaterial(graphSpec(g), ctx()))
    expect(err).toBeInstanceOf(GraphError)
  })
})

describe('MaterialBinder with graphs', () => {
  function setup() {
    const root = new Group()
    const mesh = new Mesh(new BoxGeometry(), new MeshBasicMaterial())
    root.add(mesh)
    const calls: MaterialSpec[] = []
    const b = new MaterialBinder({
      builtinBaseUrl: 'http://x/builtin/',
      loadTexture: async () => new Texture(),
      create: (spec, c) => {
        calls.push(spec)
        return createMaterial(spec, c)
      },
    })
    b.attach(root, 'http://x/objects/')
    return { b, mesh, calls }
  }

  it('live param edits update in place; a topology change rebuilds', async () => {
    const { b, mesh, calls } = setup()
    expect(await b.apply([graphSpec(sampleGraph())])).toEqual({ warnings: [], error: null })
    const material = mesh.material as MeshStandardNodeMaterial
    expect(material).toBeInstanceOf(MeshStandardNodeMaterial)

    const edited = sampleGraph()
    edited.nodes[2]!.params = { scale: 7 }
    expect(await b.apply([graphSpec(edited)])).toEqual({ warnings: [], error: null })
    expect(mesh.material).toBe(material)
    expect(calls).toHaveLength(1)

    const rewired = sampleGraph()
    rewired.edges.pop()
    expect(await b.apply([graphSpec(rewired)])).toEqual({ warnings: ['node rim: not connected to the output'], error: null })
    expect(mesh.material).not.toBe(material)
    expect(calls).toHaveLength(2)
    b.dispose()
  })

  it('a broken graph reports Graph failed with the node id and shows the default material', async () => {
    const { b, mesh } = setup()
    const broken = graph([node('uv', 'uv'), node('out', 'output')], [['uv.uv', 'out.color']])
    const report = await b.apply([graphSpec(broken)])
    expect(report).toEqual({
      warnings: [],
      error: 'Graph failed: node out: input color expects color, got vec2',
      errorNodeId: 'out',
    })
    expect(mesh.material).toBeInstanceOf(MeshStandardNodeMaterial)
    // A param-only edit keeps the same topology and the same error.
    broken.nodes[1]!.params = { roughness: 0.1 }
    expect(await b.apply([graphSpec(broken)])).toEqual(report)

    const cyclic = graph(
      [node('out', 'output'), node('a', 'add'), node('b', 'multiply')],
      [
        ['a.result', 'b.a'],
        ['b.result', 'a.a'],
      ],
    )
    expect(await b.apply([graphSpec(cyclic)])).toEqual({
      warnings: [],
      error: 'Graph failed: cycle through nodes a → b → a',
      errorNodeId: 'a',
    })
    // Fixing the graph recovers.
    expect(await b.apply([graphSpec(sampleGraph())])).toEqual({ warnings: [], error: null })
    b.dispose()
  })
})
