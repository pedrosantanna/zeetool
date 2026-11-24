// Generates the GLB fixtures. Run with `pnpm fixtures`.
import { mkdir, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Document, NodeIO } from '@gltf-transform/core'

const root = fileURLToPath(new URL('..', import.meta.url))

const { PNG } = createRequire(fileURLToPath(new URL('../packages/engine/package.json', import.meta.url)))('pngjs')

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
const uvs = new Float32Array(24 * 2)
const indices = new Uint16Array(36)
faces.forEach((f, fi) => {
  corners.forEach(([cu, cv], ci) => {
    const o = (fi * 4 + ci) * 3
    for (let k = 0; k < 3; k++) {
      positions[o + k] = 0.5 * (f.n[k] + cu * f.u[k] + cv * f.v[k])
      normals[o + k] = f.n[k]
    }
    uvs[(fi * 4 + ci) * 2] = (cu + 1) / 2
    uvs[(fi * 4 + ci) * 2 + 1] = (1 - cv) / 2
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

// checker.glb: the same cube with UVs and a generated 64x64 checker (8x8 squares, orange and blue) as its base
// colour map, for "a style keeps the texture" tests and the style sheets. CC0, generated here, nothing downloaded.
export const CHECKER_COLORS = [
  [232, 93, 58],
  [47, 111, 223],
]
const SIZE = 64
const png = new PNG({ width: SIZE, height: SIZE })
for (let y = 0; y < SIZE; y++) {
  for (let x = 0; x < SIZE; x++) {
    const c = CHECKER_COLORS[((x >> 3) + (y >> 3)) & 1]
    const i = (y * SIZE + x) * 4
    png.data[i] = c[0]
    png.data[i + 1] = c[1]
    png.data[i + 2] = c[2]
    png.data[i + 3] = 255
  }
}
const checkerDoc = new Document()
const cbuf = checkerDoc.createBuffer()
const texture = checkerDoc.createTexture('checker').setImage(new Uint8Array(PNG.sync.write(png))).setMimeType('image/png')
const material = checkerDoc.createMaterial('checker').setBaseColorTexture(texture).setRoughnessFactor(0.8).setMetallicFactor(0)
const cprim = checkerDoc
  .createPrimitive()
  .setAttribute('POSITION', checkerDoc.createAccessor('POSITION').setType('VEC3').setArray(positions).setBuffer(cbuf))
  .setAttribute('NORMAL', checkerDoc.createAccessor('NORMAL').setType('VEC3').setArray(normals).setBuffer(cbuf))
  .setAttribute('TEXCOORD_0', checkerDoc.createAccessor('TEXCOORD_0').setType('VEC2').setArray(uvs).setBuffer(cbuf))
  .setIndices(checkerDoc.createAccessor('indices').setType('SCALAR').setArray(indices).setBuffer(cbuf))
  .setMaterial(material)
const cnode = checkerDoc.createNode('checker').setMesh(checkerDoc.createMesh('checker').addPrimitive(cprim))
checkerDoc.createScene('scene').addChild(cnode)
const checkerGlb = await new NodeIO().writeBinary(checkerDoc)
{
  const rel = 'packages/engine/test/fixtures/checker.glb'
  await writeFile(root + rel, checkerGlb)
  console.log(`wrote ${rel} (${checkerGlb.byteLength} bytes)`)
}
