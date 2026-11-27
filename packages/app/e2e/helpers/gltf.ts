import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import path from 'node:path'

// glTF-Transform and meshoptimizer are engine dependencies, not app ones: resolve them from the engine
// package so the app keeps its own dependency list (the e2e only reads and writes GLBs in Node).
const ENGINE_PKG = path.resolve(import.meta.dirname, '../../../engine/package.json')
const requireFromEngine = createRequire(ENGINE_PKG)

async function importFromEngine<T>(id: string): Promise<T> {
  return (await import(pathToFileURL(requireFromEngine.resolve(id)).href)) as T
}

type Core = typeof import('../../../engine/node_modules/@gltf-transform/core')
type Extensions = typeof import('../../../engine/node_modules/@gltf-transform/extensions')

async function core(): Promise<Core> {
  return importFromEngine<Core>('@gltf-transform/core')
}

/** NodeIO with every extension and the meshopt decoder, so optimized (`max`) exports read too. */
async function nodeIO() {
  const { NodeIO } = await core()
  const { ALL_EXTENSIONS } = await importFromEngine<Extensions>('@gltf-transform/extensions')
  const meshopt = await importFromEngine<{ MeshoptDecoder: { ready: Promise<void> } }>('meshoptimizer')
  await meshopt.MeshoptDecoder.ready
  return new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': meshopt.MeshoptDecoder })
}

export interface GlbStats {
  meshes: number
  primitives: number
  triangles: number
  skins: number
  /** joints per skin */
  joints: number[]
  animations: number
  animationNames: string[]
  extensionsUsed: string[]
}

/** Re-reads a GLB in Node (RF1): mesh, triangle, skin and animation counts. */
export async function glbStats(bytes: Uint8Array): Promise<GlbStats> {
  const io = await nodeIO()
  const doc = await io.readBinary(bytes)
  const root = doc.getRoot()
  let primitives = 0
  let triangles = 0
  for (const mesh of root.listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      primitives++
      if (prim.getMode() !== 4) continue // TRIANGLES only
      const indices = prim.getIndices()
      const count = indices ? indices.getCount() : (prim.getAttribute('POSITION')?.getCount() ?? 0)
      triangles += count / 3
    }
  }
  return {
    meshes: root.listMeshes().length,
    primitives,
    triangles,
    skins: root.listSkins().length,
    joints: root.listSkins().map((s) => s.listJoints().length),
    animations: root.listAnimations().length,
    animationNames: root.listAnimations().map((a) => a.getName()),
    extensionsUsed: root.listExtensionsUsed().map((e) => e.extensionName),
  }
}

/**
 * A skinned GLB (a 1×2×1 box split in two halves) whose two joints have names no humanoid map knows:
 * `boneA` (root) and its child `boneB`. Built with glTF-Transform, so it needs no browser.
 */
export async function unrecognizedBonesGlb(): Promise<Uint8Array> {
  const { Document } = await core()
  const doc = new Document()
  const buffer = doc.createBuffer()

  // An 8-corner box from y = 0 to 2: bottom four vertices follow boneA, top four boneB.
  const p: number[] = []
  for (const y of [0, 2]) for (const z of [-0.5, 0.5]) for (const x of [-0.5, 0.5]) p.push(x, y, z)
  // prettier-ignore
  const idx = [
    0, 2, 1, 1, 2, 3, // bottom
    4, 5, 6, 5, 7, 6, // top
    0, 1, 4, 1, 5, 4, // front (z-)
    2, 6, 3, 3, 6, 7, // back (z+)
    0, 4, 2, 2, 4, 6, // left
    1, 3, 5, 3, 7, 5, // right
  ]
  const joints: number[] = []
  const weights: number[] = []
  for (let v = 0; v < 8; v++) {
    joints.push(v < 4 ? 0 : 1, 0, 0, 0)
    weights.push(1, 0, 0, 0)
  }
  const position = doc.createAccessor().setType('VEC3').setArray(new Float32Array(p)).setBuffer(buffer)
  const indices = doc.createAccessor().setType('SCALAR').setArray(new Uint16Array(idx)).setBuffer(buffer)
  const joint = doc.createAccessor().setType('VEC4').setArray(new Uint16Array(joints)).setBuffer(buffer)
  const weight = doc.createAccessor().setType('VEC4').setArray(new Float32Array(weights)).setBuffer(buffer)
  const prim = doc
    .createPrimitive()
    .setAttribute('POSITION', position)
    .setAttribute('JOINTS_0', joint)
    .setAttribute('WEIGHTS_0', weight)
    .setIndices(indices)
    .setMaterial(doc.createMaterial('body').setBaseColorFactor([0.8, 0.5, 0.3, 1]))
  const mesh = doc.createMesh('body').addPrimitive(prim)

  const boneA = doc.createNode('boneA').setTranslation([0, 0, 0])
  const boneB = doc.createNode('boneB').setTranslation([0, 1, 0])
  boneA.addChild(boneB)
  // Inverse bind matrices (column-major): identity for boneA, translate(0, -1, 0) for boneB.
  // prettier-ignore
  const ibm = new Float32Array([
    1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1,
    1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, -1, 0, 1,
  ])
  const skin = doc
    .createSkin('skin')
    .addJoint(boneA)
    .addJoint(boneB)
    .setSkeleton(boneA)
    .setInverseBindMatrices(doc.createAccessor().setType('MAT4').setArray(ibm).setBuffer(buffer))
  const body = doc.createNode('body').setMesh(mesh).setSkin(skin)
  doc.createScene('scene').addChild(boneA).addChild(body)

  const io = await nodeIO()
  return io.writeBinary(doc)
}

/** A GLB of `count` unit boxes as separate top-level nodes stacked along Y, `gap` apart: an object whose parts an exploded view can spread. */
export async function stackedBoxesGlb(count: number, gap: number): Promise<Uint8Array> {
  const { Document } = await core()
  const doc = new Document()
  const buffer = doc.createBuffer()
  const p: number[] = []
  for (const y of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) for (const x of [-0.5, 0.5]) p.push(x, y, z)
  // prettier-ignore
  const idx = [0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0, 4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5]
  const position = doc.createAccessor().setType('VEC3').setArray(new Float32Array(p)).setBuffer(buffer)
  const indices = doc.createAccessor().setType('SCALAR').setArray(new Uint16Array(idx)).setBuffer(buffer)
  const material = doc.createMaterial('box').setBaseColorFactor([0.8, 0.5, 0.3, 1])
  const mesh = doc.createMesh('box').addPrimitive(doc.createPrimitive().setAttribute('POSITION', position).setIndices(indices).setMaterial(material))
  const scene = doc.createScene('scene')
  for (let i = 0; i < count; i++) scene.addChild(doc.createNode(`part${i}`).setMesh(mesh).setTranslation([0, i * (1 + gap), 0]))
  return (await nodeIO()).writeBinary(doc)
}
