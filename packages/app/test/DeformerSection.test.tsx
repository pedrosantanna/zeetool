// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { defaultObjectFile, type DeformerSpec, type ObjectFile } from '@zee-tool/engine'
import { DeformerSection } from '../src/components/DeformerSection'
import type { ObjectSectionProps } from '../src/components/objectSections'

const BEND: DeformerSpec = { kind: 'bend', axis: 'y', angle: 45, center: 0, extent: 1 }
const TWIST: DeformerSpec = { kind: 'twist', axis: 'y', angle: 90, extent: 1 }

function setup(deformers: DeformerSpec[] = []) {
  const file: ObjectFile = { ...defaultObjectFile('box', 'Box', { kind: 'primitive', primitive: 'box' }), deformers }
  const onCommit = vi.fn<ObjectSectionProps['onCommit']>()
  const onLive = vi.fn<ObjectSectionProps['onLive']>()
  render(<DeformerSection file={file} externalChange={0} onCommit={onCommit} onReload={vi.fn()} onLive={onLive} />)
  return { file, onCommit, onLive }
}

const committed = (fn: { mock: { calls: [ObjectFile, string][] } }, i = 0) => fn.mock.calls[i]![0].deformers
const label = (fn: { mock: { calls: [ObjectFile, string][] } }, i = 0) => fn.mock.calls[i]![1]
const input = (id: string) => screen.getByTestId(id) as HTMLInputElement

afterEach(cleanup)

describe('DeformerSection', () => {
  it('adds each kind with defaults', () => {
    const { onCommit } = setup()
    const add = screen.getByTestId('deformer-add')
    for (const kind of ['bend', 'twist', 'taper', 'lattice']) fireEvent.change(add, { target: { value: kind } })
    expect(label(onCommit)).toBe('Add deformer')
    expect(committed(onCommit, 0)).toEqual([BEND])
    expect(committed(onCommit, 1)).toEqual([TWIST])
    expect(committed(onCommit, 2)).toEqual([{ kind: 'taper', axis: 'y', amount: 0.5, extent: 1 }])
    const lattice = committed(onCommit, 3)[0]!
    expect(lattice).toEqual({ kind: 'lattice', resolution: [2, 2, 2], offsets: Array.from({ length: 8 }, () => [0, 0, 0]) })
  })

  it('edits a field live and commits once', () => {
    const { onCommit, onLive } = setup([BEND])
    fireEvent.change(input('deformer-0-angle'), { target: { value: '90' } })
    expect((onLive.mock.lastCall![0].deformers[0] as Extract<DeformerSpec, { kind: 'bend' }>).angle).toBe(90)
    fireEvent.keyDown(input('deformer-0-angle'), { key: 'Enter' })
    expect(onCommit).toHaveBeenCalledTimes(1)
    expect(committed(onCommit)).toEqual([{ ...BEND, angle: 90 }])
    expect(label(onCommit)).toBe('Deformer')
  })

  it('extent stays positive, taper amount within -1..1', () => {
    const { onCommit } = setup([{ kind: 'taper', axis: 'x', amount: 0, extent: 1 }])
    fireEvent.change(input('deformer-0-extent'), { target: { value: '-3' } })
    fireEvent.keyDown(input('deformer-0-extent'), { key: 'Enter' })
    fireEvent.change(input('deformer-0-amount'), { target: { value: '7' } })
    fireEvent.keyDown(input('deformer-0-amount'), { key: 'Enter' })
    expect((committed(onCommit, 0)[0] as { extent: number }).extent).toBeGreaterThan(0)
    expect((committed(onCommit, 1)[0] as { amount: number }).amount).toBe(1)
  })

  it('axis pick commits', () => {
    const { onCommit } = setup([BEND])
    fireEvent.change(screen.getByTestId('deformer-0-axis'), { target: { value: 'z' } })
    expect(committed(onCommit)).toEqual([{ ...BEND, axis: 'z' }])
  })

  it('reorders and removes', () => {
    const { onCommit } = setup([BEND, TWIST])
    const rows = screen.getAllByTestId('deformer-row')
    expect(rows.map((r) => r.dataset.kind)).toEqual(['bend', 'twist'])
    fireEvent.click(within(rows[0]!).getByTestId('deformer-down'))
    expect(committed(onCommit)).toEqual([TWIST, BEND])
    expect(label(onCommit)).toBe('Reorder deformers')
    expect((within(rows[0]!).getByTestId('deformer-up') as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(within(rows[1]!).getByTestId('deformer-remove'))
    expect(committed(onCommit, 1)).toEqual([BEND])
    expect(label(onCommit, 1)).toBe('Remove deformer')
  })

  it('edits 2x2x2 lattice offsets per point', () => {
    const offsets = Array.from({ length: 8 }, (): [number, number, number] => [0, 0, 0])
    const { onCommit } = setup([{ kind: 'lattice', resolution: [2, 2, 2], offsets }])
    expect(screen.getAllByTestId(/^deformer-0-offset-\d-[xyz]$/)).toHaveLength(24)
    fireEvent.change(input('deformer-0-offset-7-y'), { target: { value: '0.25' } })
    fireEvent.keyDown(input('deformer-0-offset-7-y'), { key: 'Enter' })
    const lat = committed(onCommit)[0] as Extract<DeformerSpec, { kind: 'lattice' }>
    expect(lat.offsets[7]).toEqual([0, 0.25, 0])
    expect(lat.offsets.slice(0, 7).every((o) => o.every((v) => v === 0))).toBe(true)
  })

  it('larger lattices are edited in the file', () => {
    const offsets = Array.from({ length: 27 }, (): [number, number, number] => [0, 0, 0])
    setup([{ kind: 'lattice', resolution: [3, 3, 3], offsets }])
    expect(screen.getByText(/edit in file/i)).toBeTruthy()
    expect(screen.queryAllByTestId(/^deformer-0-offset-/)).toHaveLength(0)
  })
})
