import { readFile } from 'node:fs/promises'
import { NodeIO } from '@gltf-transform/core'
import { test, expect } from 'vitest'

test('cube.glb fixture is a valid GLB with one mesh of 24 vertices', async () => {
  const io = new NodeIO()
  const doc = await io.readBinary(new Uint8Array(await readFile(new URL('./fixtures/cube.glb', import.meta.url))))
  const meshes = doc.getRoot().listMeshes()
  expect(meshes).toHaveLength(1)
  expect(meshes[0].listPrimitives()[0].getAttribute('POSITION')?.getCount()).toBe(24)
})

test('checker.glb fixture is a UV-mapped cube with an embedded checker base colour map', async () => {
  const io = new NodeIO()
  const doc = await io.readBinary(new Uint8Array(await readFile(new URL('./fixtures/checker.glb', import.meta.url))))
  const prim = doc.getRoot().listMeshes()[0]!.listPrimitives()[0]!
  expect(prim.getAttribute('TEXCOORD_0')?.getCount()).toBe(24)
  const tex = prim.getMaterial()?.getBaseColorTexture()
  expect(tex?.getMimeType()).toBe('image/png')
  expect(tex?.getSize()).toEqual([64, 64])
})
