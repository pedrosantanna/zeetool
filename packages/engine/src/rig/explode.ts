// Exploded view (`look.explode`): the parts of a loaded object (or the instances of a scene) spread along an axis
// in sorted order about the content centre. Node-safe (three core only). Deterministic: the shifts are a pure function
// of the part centres, the extent and `amount`, so renders and exports at a given time are identical.
import { Bone, Box3, Matrix4, type Object3D, Vector3 } from 'three'

export interface ExplodeSpec {
  amount: number
  axis: 'x' | 'y' | 'z'
}

const AXES = ['x', 'y', 'z'] as const

/**
 * Shift of each part along the axis. `centers` are the part centres along it, `extent` the size of the whole content
 * along it. Each part moves by `amount` × (its distance from the content centre + its rank spread about the middle by
 * `extent / (2n)`), so stacked parts move apart proportionally and parts sharing a centre still separate, in stable
 * (index) order. `amount` 0 is the identity; fewer than two parts do not move.
 */
export function explodeShifts(centers: readonly number[], extent: number, amount: number): number[] {
  const n = centers.length
  if (n < 2 || !(amount > 0)) return centers.map(() => 0)
  const mid = (Math.min(...centers) + Math.max(...centers)) / 2
  const gap = (Math.max(extent, 0) / Math.max(n, 2)) * 0.5
  const order = centers.map((c, i) => i).sort((a, b) => centers[a]! - centers[b]! || a - b)
  const rank = new Array<number>(n)
  order.forEach((i, r) => (rank[i] = r))
  return centers.map((c, i) => amount * (c - mid + (rank[i]! - (n - 1) / 2) * gap))
}

/** The node whose children are the parts: descends through single-child wrappers that hold no mesh themselves. */
export function explodeRoot(root: Object3D): Object3D {
  let node = root
  while (node.children.length === 1 && !(node as { isMesh?: boolean }).isMesh && !((node.children[0] as { isBone?: boolean }).isBone)) {
    node = node.children[0]!
  }
  return node
}

interface Part {
  nodes: Object3D[]
  /** Centre in the parent's space. */
  center: Vector3
  size: Vector3
}

/** Parts of `root` (see `explodeRoot`): direct children, children with the same `userData.part` as one part; ground surfaces and bones stay. */
export function explodeParts(root: Object3D): Part[] {
  const base = explodeRoot(root)
  base.updateMatrixWorld(true)
  const inv = new Matrix4().copy(base.matrixWorld).invert()
  const groups = new Map<string, Object3D[]>()
  const list: Object3D[][] = []
  for (const child of base.children) {
    if (child instanceof Bone || child.userData.ground === true) continue
    const key: unknown = child.userData.part
    if (typeof key === 'string' && key !== '') {
      const g = groups.get(key)
      if (g) g.push(child)
      else {
        const created = [child]
        groups.set(key, created)
        list.push(created)
      }
    } else list.push([child])
  }
  const parts: Part[] = []
  for (const nodes of list) {
    const box = new Box3()
    for (const n of nodes) box.union(new Box3().setFromObject(n))
    if (box.isEmpty()) continue
    box.applyMatrix4(inv)
    parts.push({ nodes, center: box.getCenter(new Vector3()), size: box.getSize(new Vector3()) })
  }
  return parts
}

/** Applies an exploded view to one loaded object's parts; cooperates with `PartMotion` (see its `explode` field). */
export class PartExplode {
  readonly parts: Part[]
  readonly extent: Vector3
  private spec: ExplodeSpec | null = null
  private applied = new Map<Object3D, number>()

  /** Capture the parts while the object is at rest (the Stage builds it inside `atRest`). */
  constructor(root: Object3D) {
    this.parts = explodeParts(root)
    const box = new Box3()
    for (const p of this.parts) box.union(new Box3(p.center.clone().sub(p.size.clone().multiplyScalar(0.5)), p.center.clone().add(p.size.clone().multiplyScalar(0.5))))
    this.extent = box.isEmpty() ? new Vector3() : box.getSize(new Vector3())
  }

  get partCount(): number {
    return this.parts.length
  }

  /** Shift of every part (in part order) for `spec`. */
  shifts(spec: ExplodeSpec): number[] {
    return explodeShifts(this.parts.map((p) => p.center[spec.axis]), this.extent[spec.axis], spec.amount)
  }

  setSpec(spec: ExplodeSpec | null): void {
    this.spec = spec && spec.amount > 0 ? { ...spec } : null
  }

  /** Moves the parts to the current spec, relative to what is applied now. */
  apply(): void {
    const target = new Map<Object3D, number>()
    const axis = this.spec?.axis ?? 'x'
    if (this.spec) {
      const s = this.shifts(this.spec)
      this.parts.forEach((p, i) => p.nodes.forEach((n) => target.set(n, s[i]!)))
    }
    const keys = new Set<Object3D>([...this.applied.keys(), ...target.keys()])
    const prevAxis = this.appliedAxis ?? axis
    for (const n of keys) {
      const was = this.applied.get(n) ?? 0
      const now = target.get(n) ?? 0
      if (prevAxis === axis) n.position[axis] += now - was
      else {
        n.position[prevAxis] -= was
        n.position[axis] += now
      }
    }
    this.applied = new Map([...target].filter(([, v]) => v !== 0))
    this.appliedAxis = this.spec ? axis : null
    for (const n of keys) n.updateMatrix()
  }

  private appliedAxis: (typeof AXES)[number] | null = null

  /** Puts the parts back where they were assembled, keeping the spec (the next `apply` explodes again). */
  suspend(): void {
    const spec = this.spec
    this.spec = null
    this.apply()
    this.spec = spec
  }

  /** The nodes were reset to their rest pose by someone else: forget what is applied. */
  reset(): void {
    this.applied.clear()
    this.appliedAxis = null
  }
}
