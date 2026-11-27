import { describe, expect, it } from 'vitest'
import { serializeSceneFile, type SceneFile } from '@zee-tool/engine'
import { defineToolcraft } from '@/toolcraft/runtime'
import { applyToolcraftEdit, documentToToolcraft } from '../../src/zee/bridge'
import { catalog, sceneDoc, scenes } from './fixtures'

const showcase = scenes.find((s) => s.name === 'showcase.scene.json')!.file

describe('scene document', () => {
  it('defineToolcraft accepts every fixture scene with and without a selection', () => {
    expect(scenes.length).toBeGreaterThanOrEqual(2)
    for (const { file } of scenes) {
      for (const selection of [null, ...file.instances.map((i) => i.id), 'missing']) {
        const td = documentToToolcraft(sceneDoc(file), catalog, { selection })
        expect(() => defineToolcraft(td.definition)).not.toThrow()
      }
    }
  })

  it('a camera fov edit changes only camera.fov', () => {
    const doc = sceneDoc(showcase)
    const td = documentToToolcraft(doc, catalog, { selection: null })
    const out = applyToolcraftEdit(doc, td, { 'camera.fov': 70 }) as SceneFile
    expect(out.camera.fov).toBe(70)
    const before = JSON.parse(serializeSceneFile(showcase))
    const after = JSON.parse(serializeSceneFile(out))
    after.camera.fov = before.camera.fov
    expect(after).toEqual(before)
    expect(applyToolcraftEdit(doc, td, {})).toBe(showcase)
  })

  it('an instance edit goes through the selected index', () => {
    const doc = sceneDoc(showcase)
    const id = showcase.instances[1]!.id
    const td = documentToToolcraft(doc, catalog, { selection: id })
    const out = applyToolcraftEdit(doc, td, { 'instances.1.transform.position': [9, 8, 7], 'instances.1.visible': false }) as SceneFile
    expect(out.instances[1]!.transform.position).toEqual([9, 8, 7])
    expect(out.instances[1]!.visible).toBe(false)
    expect(out.instances[0]).toBe(showcase.instances[0])
  })

  it('the schema key changes with the selection kind only', () => {
    const none = documentToToolcraft(sceneDoc(showcase), catalog, { selection: null })
    const a = documentToToolcraft(sceneDoc(showcase), catalog, { selection: showcase.instances[0]!.id })
    const b = documentToToolcraft(sceneDoc(showcase), catalog, { selection: showcase.instances[1]!.id })
    const missing = documentToToolcraft(sceneDoc(showcase), catalog, { selection: 'missing' })
    expect(a.schemaKey).not.toBe(none.schemaKey)
    expect(b.schemaKey).toBe(a.schemaKey)
    expect(missing.schemaKey).toBe(none.schemaKey)
    expect(Object.keys(a.sectionTab)).toContain('instance')
    expect(Object.keys(none.sectionTab)).not.toContain('instance')
    expect(a.sectionTab['instance-material']).toBe('visual')
  })
})
