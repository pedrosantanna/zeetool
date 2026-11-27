import { describe, expect, it } from 'vitest'
import { STYLE_IDS, serializeObjectFile, type ObjectFile } from '@zee-tool/engine'
import { defineToolcraft } from '@/toolcraft/runtime'
import { applyToolcraftEdit, documentToToolcraft } from '../../src/zee/bridge'
import { catalog, objectDoc, objects } from './fixtures'

const ctx = { selection: null }
const withStyle = (file: ObjectFile, style: (typeof STYLE_IDS)[number]): ObjectFile => ({ ...file, look: { ...(file.look ?? { background: 'auto', light: { azimuth: -30, elevation: 62, followCamera: false }, outline: { enabled: true, width: 1.25, crease: 35, color: '#1a1714' }, shadow: 'flat' }), style } as ObjectFile['look'] })
const base = objects.find((o) => o.name === 'sample-cube.object.json')!.file

describe('object document', () => {
  it('defineToolcraft accepts every fixture object', () => {
    expect(objects.length).toBeGreaterThanOrEqual(8)
    for (const { file } of objects) {
      const td = documentToToolcraft(objectDoc(file), catalog, ctx)
      expect(() => defineToolcraft(td.definition)).not.toThrow()
    }
  })

  it('defineToolcraft accepts every style', () => {
    for (const id of STYLE_IDS) {
      const td = documentToToolcraft(objectDoc(withStyle(base, id)), catalog, ctx)
      expect(() => defineToolcraft(td.definition)).not.toThrow()
      expect(td.values['look.style']).toBe(id)
    }
  })

  it('applyToolcraftEdit with no edits returns the file unchanged', () => {
    for (const { file } of objects) {
      const doc = objectDoc(file)
      const td = documentToToolcraft(doc, catalog, ctx)
      expect(applyToolcraftEdit(doc, td, {})).toBe(file)
      expect(applyToolcraftEdit(doc, td, { ...td.values })).toBe(file)
    }
  })

  it('one slider edit changes one param leaf', () => {
    const file = withStyle(base, 'felt')
    const doc = objectDoc(file)
    const td = documentToToolcraft(doc, catalog, ctx)
    const target = Object.keys(td.leaves).find((t) => td.leaves[t]![1] === 'params' && typeof td.values[t] === 'number')!
    const leaf = td.leaves[target]!
    const def = catalog.felt.params.find((p) => `${p.group}.${p.key}` === leaf[2])!
    const value = (def.max ?? 1) === td.values[target] ? (def.min ?? 0) : (def.max ?? 1)
    const out = applyToolcraftEdit(doc, td, { [target]: value }) as ObjectFile
    expect(out.look?.params?.[leaf[2] as string]).toBe(value)
    expect({ ...out, look: undefined }).toEqual({ ...file, look: undefined })
    expect(Object.keys(out.look?.params ?? {})).toEqual([leaf[2]])
    expect(out.look?.style).toBe('felt')
  })

  it('a style edit drops params and keeps transform', () => {
    const file: ObjectFile = { ...withStyle(base, 'felt'), transform: { position: [1, 2, 3], rotation: [0, 45, 0], scale: [2, 2, 2] } }
    const doc = objectDoc(file)
    const td0 = documentToToolcraft(doc, catalog, ctx)
    const target = Object.keys(td0.leaves).find((t) => td0.leaves[t]![1] === 'params' && typeof td0.values[t] === 'number')!
    const withParam = applyToolcraftEdit(doc, td0, { [target]: (td0.values[target] as number) + 0.01 }) as ObjectFile
    const doc2 = objectDoc(withParam)
    const td = documentToToolcraft(doc2, catalog, ctx)
    const out = applyToolcraftEdit(doc2, td, { 'look.style': 'clay' }) as ObjectFile
    expect(out.look?.style).toBe('clay')
    expect(out.look?.params).toBeUndefined()
    expect(out.transform).toEqual(file.transform)
    expect(serializeObjectFile(out)).toContain('"style": "clay"')
  })

  it('a transform edit writes the vector and nothing else', () => {
    const doc = objectDoc(base)
    const td = documentToToolcraft(doc, catalog, ctx)
    const out = applyToolcraftEdit(doc, td, { 'transform.position': [1, 2, 3], 'transform.scale': ['x', 1, 1] }) as ObjectFile
    expect(out.transform.position).toEqual([1, 2, 3])
    expect(out.transform.scale).toEqual(base.transform.scale)
    expect(out.look).toBeUndefined()
  })

  it('motion and explode edits create their parents completely', () => {
    const doc = objectDoc(base)
    const td = documentToToolcraft(doc, catalog, ctx)
    const m = applyToolcraftEdit(doc, td, { 'motion.entry': true }) as ObjectFile
    expect(m.motion).toEqual({ entry: true, idle: false })
    const e = applyToolcraftEdit(doc, td, { 'look.explode.amount': 1.5 }) as ObjectFile
    expect(e.look?.explode).toEqual({ amount: 1.5, axis: 'y' })
    expect(e.look?.style).toBe('source')
  })

  it('the schema key ignores animations and deformers', () => {
    const a = documentToToolcraft(objectDoc(base), catalog, ctx)
    const b = documentToToolcraft(
      objectDoc({ ...base, animations: [{ id: 'spin', source: { kind: 'motion', motion: 'spin' }, speed: 1, loop: true }], deformers: [{ kind: 'twist', axis: 'y', angle: 10, extent: 1 }], activeAnimation: 'spin' }),
      catalog,
      ctx,
    )
    expect(b.schemaKey).toBe(a.schemaKey)
    const c = documentToToolcraft(objectDoc(withStyle(base, 'felt')), catalog, ctx)
    expect(c.schemaKey).not.toBe(a.schemaKey)
  })

  it('sections carry their tab', () => {
    const td = documentToToolcraft(objectDoc(withStyle(base, 'felt')), catalog, ctx)
    const t = td.sectionTab
    for (const id of ['object-info', 'transform', 'motion', 'animations', 'deformers', 'rig']) expect(t[id]).toBe('model')
    for (const id of ['look', 'explode', 'material']) expect(t[id]).toBe('visual')
    for (const id of ['export-image', 'export-video', 'export-model']) expect(t[id]).toBe('export')
    const groups = Object.keys(t).filter((id) => id.startsWith('look.'))
    expect(groups.length).toBeGreaterThan(0)
    for (const id of groups) expect(t[id]).toBe('visual')
    const sections = (defineToolcraft(td.definition) as unknown as { panels: { controls: { sections: { id: string }[] } } }).panels.controls.sections
    expect(sections.map((s) => s.id).sort()).toEqual(Object.keys(t).sort())
  })
})
