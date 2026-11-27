import { describe, expect, it } from 'vitest'
import type { WorkspaceIndex } from '@zee-tool/engine'
import { buildLibraryTree, filterLibraryTree } from '@/zee/library/tree'

const obj = (path: string, name: string | null = null, error: string | null = null) => ({ path, id: name, name, error, meshKind: null }) as WorkspaceIndex['objects'][number]
const scn = (path: string, name: string | null = null) => ({ path, id: name, name, error: null, instances: 0 }) as WorkspaceIndex['scenes'][number]

describe('library tree', () => {
  it('mirrors nested folders', () => {
    const t = buildLibraryTree({ objects: [obj('objects/chars/hero.object.json', 'Hero')], scenes: [scn('scenes/s.scene.json', 'S')] })
    expect(t.folders.map((f) => f.path)).toEqual(['objects', 'scenes'])
    const chars = t.folders[0]!.folders[0]!
    expect(chars).toMatchObject({ id: 'objects/chars', name: 'chars' })
    expect(chars.leaves[0]).toMatchObject({ kind: 'object', name: 'Hero' })
  })
  it('sorts folders before files', () => {
    const t = buildLibraryTree({ objects: [obj('b.object.json', 'B'), obj('z/a.object.json', 'A'), obj('a.object.json', 'a')], scenes: [] })
    expect(t.folders.map((f) => f.name)).toEqual(['z'])
    expect(t.leaves.map((l) => l.name)).toEqual(['a', 'B'])
  })
  it('keeps errored entries', () => {
    const t = buildLibraryTree({ objects: [obj('objects/bad.object.json', null, 'bad json')], scenes: [] })
    expect(t.folders[0]!.leaves[0]).toMatchObject({ name: 'bad.object.json', error: 'bad json' })
  })
  it('filter keeps the ancestors of a match', () => {
    const t = buildLibraryTree({ objects: [obj('objects/chars/hero.object.json', 'Hero'), obj('objects/props/box.object.json', 'Box')], scenes: [] })
    const f = filterLibraryTree(t, 'HERO')
    expect(f.folders).toHaveLength(1)
    expect(f.folders[0]!.folders.map((x) => x.name)).toEqual(['chars'])
    expect(filterLibraryTree(t, 'props').folders[0]!.folders[0]!.leaves[0]!.name).toBe('Box')
    expect(filterLibraryTree(t, 'zzz').folders).toHaveLength(0)
    expect(filterLibraryTree(t, '  ')).toBe(t)
  })
  it('no folder named after a mesh kind is invented', () => {
    const t = buildLibraryTree({ objects: [obj('a.object.json', 'A')], scenes: [] })
    expect(t.folders).toHaveLength(0)
    expect(t.leaves).toHaveLength(1)
  })
  it('extra leaves join the tree', () => {
    const t = buildLibraryTree({ objects: [], scenes: [] }, [{ kind: 'look', path: 'looks/x.look.json', name: 'X', error: null }])
    expect(t.folders[0]!.leaves[0]!.kind).toBe('look')
  })
})
