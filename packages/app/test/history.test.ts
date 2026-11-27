import { describe, expect, it, vi } from 'vitest'
import { History, type HistoryIO } from '../src/state/history'

function memoryIO(initial: Record<string, string | null>) {
  const files = new Map(Object.entries(initial))
  const io: HistoryIO = {
    read: async (p) => files.get(p) ?? null,
    write: async (p, t) => void files.set(p, t),
  }
  return { io, files }
}
const e = (before: string, after: string, label = 'Edit') => ({ path: 'a.object.json', label, before, after })

describe('History', () => {
  it('undoes twice and redoes once', async () => {
    const { io, files } = memoryIO({ 'a.object.json': 'd' })
    const h = new History(io)
    h.push(e('a', 'b'))
    h.push(e('b', 'c'))
    h.push(e('c', 'd'))
    expect((await h.undo()).status).toBe('applied')
    expect((await h.undo()).status).toBe('applied')
    expect(files.get('a.object.json')).toBe('b')
    expect((await h.redo()).status).toBe('applied')
    expect(files.get('a.object.json')).toBe('c')
    expect(h.canUndo).toBe(true)
    expect(h.canRedo).toBe(true)
  })

  it('ignores entries with before === after', () => {
    const h = new History(memoryIO({}).io)
    h.push(e('a', 'a'))
    expect(h.canUndo).toBe(false)
  })

  it('clears redo on push', async () => {
    const { io } = memoryIO({ 'a.object.json': 'b' })
    const h = new History(io)
    h.push(e('a', 'b'))
    await h.undo()
    expect(h.canRedo).toBe(true)
    h.push(e('a', 'z'))
    expect(h.canRedo).toBe(false)
  })

  it('skips undo when the file changed on disk', async () => {
    const { io, files } = memoryIO({ 'a.object.json': 'agent edit' })
    const h = new History(io)
    h.push(e('a', 'b'))
    const result = await h.undo()
    expect(result).toMatchObject({ status: 'skipped', reason: 'changed-on-disk' })
    expect(files.get('a.object.json')).toBe('agent edit')
    expect(h.canUndo).toBe(false)
    expect(h.canRedo).toBe(false)
  })

  it('skips redo when the file changed on disk', async () => {
    const { io, files } = memoryIO({ 'a.object.json': 'b' })
    const h = new History(io)
    h.push(e('a', 'b'))
    await h.undo()
    files.set('a.object.json', 'other')
    expect(await h.redo()).toMatchObject({ status: 'skipped', reason: 'changed-on-disk' })
    expect(h.canRedo).toBe(false)
  })

  it('reports missing when the file is gone', async () => {
    const { io } = memoryIO({})
    const h = new History(io)
    h.push(e('a', 'b'))
    expect(await h.undo()).toMatchObject({ status: 'skipped', reason: 'missing' })
  })

  it('reports empty stacks', async () => {
    const h = new History(memoryIO({}).io)
    expect(await h.undo()).toEqual({ status: 'empty' })
    expect(await h.redo()).toEqual({ status: 'empty' })
  })

  it('drops the oldest entry past the limit', async () => {
    const { io } = memoryIO({ 'a.object.json': 'd' })
    const h = new History(io, 2)
    h.push(e('a', 'b'))
    h.push(e('b', 'c'))
    h.push(e('c', 'd'))
    await h.undo()
    await h.undo()
    expect(h.canUndo).toBe(false)
  })

  it('notifies subscribers on push, undo and redo', async () => {
    const { io } = memoryIO({ 'a.object.json': 'b' })
    const h = new History(io)
    const cb = vi.fn()
    const off = h.subscribe(cb)
    h.push(e('a', 'b'))
    await h.undo()
    await h.redo()
    expect(cb).toHaveBeenCalledTimes(3)
    off()
    h.push(e('b', 'c'))
    expect(cb).toHaveBeenCalledTimes(3)
  })

  it('a group undoes both files', async () => {
    const { io, files } = memoryIO({ 'a.object.json': 'a2', 'b.object.json': 'b2' })
    const h = new History(io)
    h.push([
      { path: 'a.object.json', label: 'Apply', before: 'a1', after: 'a2' },
      { path: 'b.object.json', label: 'Apply', before: 'b1', after: 'b2' },
    ])
    const undone = await h.undo()
    expect(undone).toMatchObject({ status: 'applied' })
    expect(undone.status === 'applied' && undone.entries).toHaveLength(2)
    expect([files.get('a.object.json'), files.get('b.object.json')]).toEqual(['a1', 'b1'])
    expect((await h.redo()).status).toBe('applied')
    expect([files.get('a.object.json'), files.get('b.object.json')]).toEqual(['a2', 'b2'])
  })

  it('a group is skipped when one file changed', async () => {
    const { io, files } = memoryIO({ 'a.object.json': 'a2', 'b.object.json': 'agent' })
    const h = new History(io)
    h.push([
      { path: 'a.object.json', label: 'Apply', before: 'a1', after: 'a2' },
      { path: 'b.object.json', label: 'Apply', before: 'b1', after: 'b2' },
    ])
    const result = await h.undo()
    expect(result).toMatchObject({ status: 'skipped', reason: 'changed-on-disk', entry: { path: 'b.object.json' } })
    expect([files.get('a.object.json'), files.get('b.object.json')]).toEqual(['a2', 'agent'])
    expect(h.canUndo).toBe(false)
  })
})
