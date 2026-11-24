// Generates the GLB fixtures. Run with `pnpm fixtures`.
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Document, NodeIO } from '@gltf-transform/core'

const root = fileURLToPath(new URL('..', import.meta.url))

// 1x1x1 cube centered at origin: 4 vertices per face (24), 2 triangles per face (36 indices).
const faces = [
  { n: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0] },
  { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
  { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1] },
  { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
  { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },
  { n: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0] },
]
const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]]

const positions = new Float32Array(24 * 3)
const normals = new Float32Array(24 * 3)
const indices = new Uint16Array(36)
faces.forEach((f, fi) => {
  corners.forEach(([cu, cv], ci) => {
    const o = (fi * 4 + ci) * 3
    for (let k = 0; k < 3; k++) {
      positions[o + k] = 0.5 * (f.n[k] + cu * f.u[k] + cv * f.v[k])
      normals[o + k] = f.n[k]
    }
  })
  const b = fi * 4
  indices.set([b, b + 1, b + 2, b, b + 2, b + 3], fi * 6)
})

const doc = new Document()
const buffer = doc.createBuffer()
const position = doc.createAccessor('POSITION').setType('VEC3').setArray(positions).setBuffer(buffer)
const normal = doc.createAccessor('NORMAL').setType('VEC3').setArray(normals).setBuffer(buffer)
const index = doc.createAccessor('indices').setType('SCALAR').setArray(indices).setBuffer(buffer)
const prim = doc
  .createPrimitive()
  .setAttribute('POSITION', position)
  .setAttribute('NORMAL', normal)
  .setIndices(index)
const mesh = doc.createMesh('box').addPrimitive(prim)
const node = doc.createNode('box').setMesh(mesh)
doc.createScene('scene').addChild(node)

const glb = await new NodeIO().writeBinary(doc)
for (const rel of ['packages/engine/test/fixtures/cube.glb', 'assets/base/primitives/cube.glb']) {
  const path = root + rel
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, glb)
  console.log(`wrote ${rel} (${glb.byteLength} bytes)`)
}
