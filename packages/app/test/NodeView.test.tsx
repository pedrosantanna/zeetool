// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useRef, useState } from 'react'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ShaderGraph } from '@zee-tool/engine'
import { NodeView, type NodeViewProps } from '../src/nodes/NodeView'

const GRAPH: ShaderGraph = {
  nodes: [
    { id: 'tint', type: 'color', params: { color: '#ff0000' }, position: [0, 0] },
    { id: 'num', type: 'float', params: { value: 0.3 }, position: [0, 140] },
    { id: 'output', type: 'output', params: {}, position: [400, 0] },
  ],
  edges: [{ from: 'tint.color', to: 'output.color' }],
  output: 'output',
}

interface Commit {
  graph: ShaderGraph
  label: string | undefined
}

function setup(overrides: Partial<NodeViewProps> = {}, graph: ShaderGraph = GRAPH) {
  const commits: Commit[] = []
  const live = vi.fn<(g: ShaderGraph) => void>()
  const onClose = vi.fn()
  function Harness() {
    const [committed, setCommitted] = useState(graph)
    const [pending, setPending] = useState<ShaderGraph | null>(null)
    const latest = useRef<ShaderGraph | null>(null)
    const committedRef = useRef(committed)
    committedRef.current = committed
    return (
      <NodeView
        materialId="main"
        graph={pending ?? committed}
        current={() => latest.current ?? committedRef.current}
        onLive={(g) => {
          latest.current = g
          live(g)
          setPending(g)
        }}
        onEnd={(mode, label) => {
          const g = latest.current
          latest.current = null
          setPending(null)
          if (!g) return
          if (mode === 'commit') {
            commits.push({ graph: g, label })
            setCommitted(g)
          }
        }}
        error={null}
        errorNodeId={null}
        warnings={[]}
        onClose={onClose}
        {...overrides}
      />
    )
  }
  const utils = render(<Harness />)
  return { ...utils, commits, live, onClose }
}

const port = (node: string, key: string) => screen.getByTestId(`port-${node}-${key}`)

afterEach(cleanup)

describe('NodeView', () => {
  it('renders every node with its title, typed ports and the edges', () => {
    setup()
    expect(screen.getByTestId('node-view')).toBeTruthy()
    expect(screen.getByTestId('node-header-tint').textContent).toBe('Colortint')
    expect(within(screen.getByTestId('node-header-output')).getByText('Material output')).toBeTruthy()
    expect(port('tint', 'color').dataset.portType).toBe('color')
    expect(port('num', 'value').dataset.portType).toBe('float')
    expect(port('output', 'roughness').dataset.port).toBe('in')
    expect(screen.getByTestId('edge-tint.color-output.color')).toBeTruthy()
  })

  it('a connected input hides its value field; an unconnected one shows it', () => {
    setup()
    const out = screen.getByTestId('node-output')
    expect(within(out).queryByTestId('param-color')).toBeNull()
    expect((within(out).getByTestId('param-roughness') as HTMLInputElement).value).toBe('0.5')
  })

  it('palette search filters the node list and a click adds the node (one commit)', async () => {
    const user = userEvent.setup()
    const { commits } = setup()
    await user.type(screen.getByTestId('node-palette-search'), 'noi')
    expect(screen.getByTestId('palette-noise')).toBeTruthy()
    expect(screen.queryByTestId('palette-mix')).toBeNull()
    await user.click(screen.getByTestId('palette-noise'))
    expect(commits).toHaveLength(1)
    expect(commits[0]!.label).toBe('Graph: Add node')
    expect(commits[0]!.graph.nodes.at(-1)).toMatchObject({ id: 'noise-1', type: 'noise' })
    expect(screen.getByTestId('node-noise-1')).toBeTruthy()
  })

  it('Enter in the palette search adds the first match; the output node is never offered', async () => {
    const user = userEvent.setup()
    const { commits } = setup()
    expect(screen.queryByTestId('palette-output')).toBeNull()
    await user.type(screen.getByTestId('node-palette-search'), 'smooth{Enter}')
    expect(commits.at(-1)!.graph.nodes.at(-1)!.type).toBe('smoothstep')
  })

  it('dragging from an output port to an input port connects them (one commit)', () => {
    const { commits } = setup()
    fireEvent.pointerDown(port('num', 'value'), { button: 0, pointerId: 1, clientX: 10, clientY: 10 })
    fireEvent.pointerMove(screen.getByTestId('node-canvas'), { pointerId: 1, clientX: 200, clientY: 40 })
    expect(screen.getByTestId('edge-preview')).toBeTruthy()
    fireEvent.pointerOver(port('output', 'roughness'), { pointerId: 1 })
    expect(screen.getByTestId('edge-preview').dataset.invalid).toBeUndefined()
    fireEvent.pointerUp(port('output', 'roughness'), { pointerId: 1 })
    expect(commits).toHaveLength(1)
    expect(commits[0]!.label).toBe('Graph: Connect')
    expect(commits[0]!.graph.edges).toContainEqual({ from: 'num.value', to: 'output.roughness' })
    expect(screen.getByTestId('edge-num.value-output.roughness')).toBeTruthy()
    expect(screen.queryByTestId('edge-preview')).toBeNull()
  })

  it('an incompatible target shows a red dashed preview and is refused', () => {
    const { commits } = setup()
    fireEvent.pointerDown(port('tint', 'color'), { button: 0, pointerId: 1, clientX: 10, clientY: 10 })
    fireEvent.pointerOver(port('output', 'roughness'), { pointerId: 1 })
    const preview = screen.getByTestId('edge-preview')
    expect(preview.dataset.invalid).toBe('true')
    expect(preview.getAttribute('stroke-dasharray')).toBeTruthy()
    expect(screen.getByTestId('connect-problem').textContent).toContain('input roughness expects float, got color')
    fireEvent.pointerUp(port('output', 'roughness'), { pointerId: 1 })
    expect(commits).toHaveLength(0)
    expect(screen.queryByTestId('edge-tint.color-output.roughness')).toBeNull()
  })

  it('releasing over empty canvas cancels the connection', () => {
    const { commits } = setup()
    fireEvent.pointerDown(port('num', 'value'), { button: 0, pointerId: 1 })
    fireEvent.pointerUp(screen.getByTestId('node-canvas'), { pointerId: 1 })
    expect(commits).toHaveLength(0)
    expect(screen.queryByTestId('edge-preview')).toBeNull()
  })

  it('clicking an edge selects it and Backspace disconnects it', () => {
    const { commits } = setup()
    const edge = screen.getByTestId('edge-tint.color-output.color')
    fireEvent.pointerDown(edge, { button: 0, pointerId: 1 })
    expect(edge.dataset.selected).toBe('true')
    fireEvent.keyDown(document.body, { key: 'Backspace' })
    expect(commits).toHaveLength(1)
    expect(commits[0]!.label).toBe('Graph: Disconnect')
    expect(commits[0]!.graph.edges).toEqual([])
  })

  it('selecting a node and pressing Backspace deletes it with its edges', () => {
    const { commits } = setup()
    const header = within(screen.getByTestId('node-tint')).getByTestId('node-header-tint')
    fireEvent.pointerDown(header, { button: 0, pointerId: 1, clientX: 0, clientY: 0 })
    fireEvent.pointerUp(header, { pointerId: 1, clientX: 0, clientY: 0 })
    expect(screen.getByTestId('node-tint').dataset.selected).toBe('true')
    fireEvent.keyDown(document.body, { key: 'Backspace' })
    expect(commits).toHaveLength(1)
    expect(commits[0]!.label).toBe('Graph: Delete node')
    expect(commits[0]!.graph.nodes.map((n) => n.id)).toEqual(['num', 'output'])
    expect(commits[0]!.graph.edges).toEqual([])
  })

  it('the output node cannot be deleted', () => {
    const { commits } = setup()
    const header = screen.getByTestId('node-header-output')
    fireEvent.pointerDown(header, { button: 0, pointerId: 1 })
    fireEvent.pointerUp(header, { pointerId: 1 })
    fireEvent.keyDown(document.body, { key: 'Delete' })
    expect(commits).toHaveLength(0)
  })

  it('dragging a node header moves it live and commits once at pointer-up', () => {
    const { commits, live } = setup()
    const header = screen.getByTestId('node-header-num')
    fireEvent.pointerDown(header, { button: 0, pointerId: 1, clientX: 0, clientY: 0 })
    fireEvent.pointerMove(header, { pointerId: 1, clientX: 30, clientY: 10 })
    fireEvent.pointerMove(header, { pointerId: 1, clientX: 60, clientY: 20 })
    expect(live).toHaveBeenCalledTimes(2)
    expect(commits).toHaveLength(0)
    fireEvent.pointerUp(header, { pointerId: 1, clientX: 60, clientY: 20 })
    expect(commits).toHaveLength(1)
    expect(commits[0]!.label).toBe('Graph: Move node')
    expect(commits[0]!.graph.nodes[1]!.position).toEqual([60, 160])
  })

  it('a param edit is live per keystroke and commits once on Enter', async () => {
    const user = userEvent.setup()
    const { commits, live } = setup()
    const field = within(screen.getByTestId('node-num')).getByTestId('param-value') as HTMLInputElement
    await user.clear(field)
    await user.type(field, '0.8{Enter}')
    expect(live).toHaveBeenCalled()
    expect(commits).toHaveLength(1)
    expect(commits[0]!.label).toBe('Graph: Set param')
    expect(commits[0]!.graph.nodes[1]!.params).toEqual({ value: 0.8 })
  })

  it('the material report error marks its node with a red outline and the message under the title', () => {
    setup({ error: 'Graph failed: node num: input x expects vec3, got color', errorNodeId: 'num' })
    expect(screen.getByTestId('node-num').dataset.error).toBe('true')
    expect(screen.getByTestId('node-error-num').textContent).toBe('input x expects vec3, got color')
    expect(screen.queryByTestId('node-error-tint')).toBeNull()
  })

  it('a cycle error names the node it starts at', () => {
    setup({ error: 'Graph failed: cycle through nodes tint → num → tint', errorNodeId: 'tint' })
    expect(screen.getByTestId('node-error-tint').textContent).toBe('cycle through nodes tint → num → tint')
  })

  it('a graph-wide report error shows in the banner', () => {
    setup({ error: 'Graph failed: something broke', errorNodeId: null })
    expect(screen.getByTestId('node-view-error').textContent).toContain('something broke')
  })

  it('structural problems show on the node before the graph is saved', () => {
    const bad: ShaderGraph = { ...GRAPH, edges: [...GRAPH.edges, { from: 'num.value', to: 'output.nope' }] }
    setup({}, bad)
    expect(screen.getByTestId('node-error-output').textContent).toBe('no input nope')
  })

  it('Escape and the close button close the view', async () => {
    const user = userEvent.setup()
    const { onClose } = setup()
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
    await user.click(screen.getByTestId('node-view-close'))
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('wheel zooms the canvas around the cursor', () => {
    setup()
    const canvas = screen.getByTestId('node-canvas')
    const world = screen.getByTestId('node-world')
    const before = world.style.transform
    fireEvent.wheel(canvas, { deltaY: -100, clientX: 100, clientY: 100 })
    expect(world.style.transform).not.toBe(before)
    expect(world.style.transform).toMatch(/scale\(1\.\d+\)/)
  })
})
