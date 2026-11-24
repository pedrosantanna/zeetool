import { PRESET_PARAMS, resolveParams, type GraphNode, type MaterialSpec, type ShaderGraph } from '@zee-tool/engine'
import { GRAPH_NODES } from './defs'
import { nodeParamValue } from './graphReducer'

type PresetSpec = Extract<MaterialSpec, { preset: unknown }>

function node(id: string, type: GraphNode['type'], position: [number, number], values: Record<string, string | number> = {}): GraphNode {
  const params: GraphNode['params'] = {}
  for (const def of GRAPH_NODES[type].params) {
    const v = values[def.key]
    if (v === undefined) continue
    const kept = nodeParamValue(def, v)
    if (kept !== undefined) params[def.key] = kept
  }
  return { id, type, params, position }
}

/**
 * An equivalent graph for a preset material. PBR maps every param onto the output node through
 * constants (emissive × intensity, as the preset does); the other presets have shading a graph cannot
 * express, so they start from their base color wired into the output.
 */
export function graphFromPreset(spec: PresetSpec): ShaderGraph {
  const v = resolveParams(PRESET_PARAMS[spec.preset], spec.params).values
  const color = String(v.color ?? '#ffffff').toLowerCase()
  if (spec.preset !== 'pbr') {
    return {
      nodes: [node('base-color', 'color', [0, 0], { color }), node('output', 'output', [320, 0])],
      edges: [{ from: 'base-color.color', to: 'output.color' }],
      output: 'output',
    }
  }
  return {
    nodes: [
      node('base-color', 'color', [0, 0], { color }),
      node('roughness', 'float', [0, 110], { value: Number(v.roughness) }),
      node('metalness', 'float', [0, 210], { value: Number(v.metalness) }),
      node('emissive', 'color', [0, 310], { color: String(v.emissive).toLowerCase() }),
      node('emissive-intensity', 'float', [0, 420], { value: Number(v.emissiveIntensity) }),
      node('emissive-scale', 'multiply', [300, 330]),
      node('output', 'output', [600, 60]),
    ],
    edges: [
      { from: 'base-color.color', to: 'output.color' },
      { from: 'roughness.value', to: 'output.roughness' },
      { from: 'metalness.value', to: 'output.metalness' },
      { from: 'emissive.color', to: 'emissive-scale.a' },
      { from: 'emissive-intensity.value', to: 'emissive-scale.b' },
      { from: 'emissive-scale.result', to: 'output.emissive' },
    ],
    output: 'output',
  }
}
