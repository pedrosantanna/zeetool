import { BufferGeometry, Euler, ExtrudeGeometry, Float32BufferAttribute, Matrix4, Quaternion, Shape, Vector3 } from 'three'
// Deep import: the package has no `exports` map, so the bare name loads its UMD build (CJS require of three,
// a second three instance and a deprecation warning in Node); `src/` is the ESM source.
import { ADDITION, Brush, Evaluator, INTERSECTION, SUBTRACTION } from 'three-bvh-csg/src/index.js'
import type { MeshOp } from '../schema/meshOps.js'
import { primitiveGeometry } from './primitives.js'

export interface ProceduralResult {
  geometry: BufferGeometry
  warnings: string[]
}

const ATTRIBUTES = ['position', 'normal', 'uv']

/** Non-indexed geometry that carries exactly position, normal and uv (uv zero-filled when absent). */
function normalizeLeaf(source: BufferGeometry): BufferGeometry {
  const geometry = source.index ? source.toNonIndexed() : source
  if (source.index) source.dispose()
  for (const name of Object.keys(geometry.attributes)) {
    if (!ATTRIBUTES.includes(name)) geometry.deleteAttribute(name)
  }
  if (!geometry.getAttribute('normal')) geometry.computeVertexNormals()
  if (!geometry.getAttribute('uv')) {
    geometry.setAttribute('uv', new Float32BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 2), 2))
  }
  return geometry
}

function extrude(op: Extract<MeshOp, { op: 'extrude' }>): BufferGeometry {
  const bevel = op.bevel ?? 0
  const shape = new Shape(op.profile.map(([x, y]) => ({ x, y })) as never)
  const geometry = new ExtrudeGeometry(shape, {
    depth: op.depth,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 2,
    curveSegments: 1,
  })
  geometry.translate(0, 0, -op.depth / 2)
  return geometry
}

function evaluate(op: MeshOp, evaluator: Evaluator): BufferGeometry {
  switch (op.op) {
    case 'primitive':
      return normalizeLeaf(primitiveGeometry(op))
    case 'extrude':
      return normalizeLeaf(extrude(op))
    case 'transform': {
      const geometry = evaluate(op.of, evaluator)
      const [px, py, pz] = op.position ?? [0, 0, 0]
      const [rx, ry, rz] = op.rotation ?? [0, 0, 0]
      const [sx, sy, sz] = op.scale ?? [1, 1, 1]
      const rad = Math.PI / 180
      const quaternion = new Quaternion().setFromEuler(new Euler(rx * rad, ry * rad, rz * rad, 'XYZ'))
      geometry.applyMatrix4(new Matrix4().compose(new Vector3(px, py, pz), quaternion, new Vector3(sx, sy, sz)))
      return geometry
    }
    case 'union':
    case 'subtract':
    case 'intersect': {
      const a = new Brush(evaluate(op.a, evaluator))
      const b = new Brush(evaluate(op.b, evaluator))
      a.updateMatrixWorld()
      b.updateMatrixWorld()
      const operation = op.op === 'union' ? ADDITION : op.op === 'subtract' ? SUBTRACTION : INTERSECTION
      const result = evaluator.evaluate(a, b, operation)
      const geometry = result.geometry
      a.geometry.dispose()
      b.geometry.dispose()
      return geometry
    }
  }
}

/** Evaluates a `MeshOp` tree into one non-indexed geometry (position, normal, uv). */
export function buildProcedural(root: MeshOp): ProceduralResult {
  const evaluator = new Evaluator()
  evaluator.attributes = [...ATTRIBUTES]
  evaluator.useGroups = false
  const geometry = evaluate(root, evaluator)
  const warnings: string[] = []
  const position = geometry.getAttribute('position')
  const triangles = (geometry.index ? geometry.index.count : (position?.count ?? 0)) / 3
  if (triangles === 0) warnings.push('procedural mesh is empty')
  return { geometry, warnings }
}
