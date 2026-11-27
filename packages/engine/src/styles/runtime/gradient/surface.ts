// The shared surface of `gradient` and `nocturne`: a ramp along the up axis, and the colour maths on it.
//
// The ramp coordinate `t` (0 at the bottom, 1 at the top) is either the height inside the OBJECT'S OWN BOUNDS (per mesh:
// the pre-skinning geometry position projected on the world up axis, so a part keeps its ramp when it is posed or
// rotated and a skinned character keeps it while it walks) or the WORLD HEIGHT above the ground over a span. Per-object
// bounds travel through object-update uniforms, so one cached material serves every mesh.
//
// On the ramp, `rampShiftNode` rotates the hue in OKLab toward a warm hue at the top and a cool hue at the bottom, lifts
// the top and darkens the bottom, keeping chroma (no greying). `nocturne` uses the coordinate and `colorRampNode`.
import { Matrix4, type Mesh, type Object3D, SkinnedMesh, Vector2, Vector3 } from 'three'
import { atan, clamp, cos, float, length, max, min, mix, normalWorld, positionGeometry, positionWorld, pow, select, sign, sin, smoothstep, uniform, vec2, vec3 } from 'three/tsl'
import type { StyleUniforms } from '../shared/uniforms.js'
import type { AnyNode, StyleContent } from '../types.js'

type N = AnyNode

// --- OKLab ---------------------------------------------------------------------------------------

const cbrt = (x: N): N => sign(x).mul(pow(x.abs().max(1e-9), float(1 / 3)))

/** Linear sRGB (vec3) to OKLab (vec3: L, a, b); same matrices as `color.ts`. */
export function linearToOklabNode(c: N): N {
  const l = cbrt(c.x.mul(0.4122214708).add(c.y.mul(0.5363325363)).add(c.z.mul(0.0514459929)))
  const m = cbrt(c.x.mul(0.2119034982).add(c.y.mul(0.6806995451)).add(c.z.mul(0.1073969566)))
  const s = cbrt(c.x.mul(0.0883024619).add(c.y.mul(0.2817188376)).add(c.z.mul(0.6299787005)))
  return vec3(
    l.mul(0.2104542553).add(m.mul(0.793617785)).sub(s.mul(0.0040720468)),
    l.mul(1.9779984951).sub(m.mul(2.428592205)).add(s.mul(0.4505937099)),
    l.mul(0.0259040371).add(m.mul(0.7827717662)).sub(s.mul(0.808675766)),
  )
}

/** OKLab (vec3) to linear sRGB (vec3), not clamped. */
export function oklabToLinearNode(lab: N): N {
  const l_ = lab.x.add(lab.y.mul(0.3963377774)).add(lab.z.mul(0.2158037573))
  const m_ = lab.x.sub(lab.y.mul(0.1055613458)).sub(lab.z.mul(0.0638541728))
  const s_ = lab.x.sub(lab.y.mul(0.0894841775)).sub(lab.z.mul(1.291485548))
  const l = l_.mul(l_).mul(l_)
  const m = m_.mul(m_).mul(m_)
  const s = s_.mul(s_).mul(s_)
  return vec3(
    l.mul(4.0767416621).sub(m.mul(3.3077115913)).add(s.mul(0.2309699292)),
    l.mul(-1.2684380046).add(m.mul(2.6097574011)).sub(s.mul(0.3413193965)),
    l.mul(-0.0041960863).sub(m.mul(0.7034186147)).add(s.mul(1.707614701)),
  )
}

/** Signed hue step toward `target` (radians), see `hueStep` in `color.ts`. */
function hueStepNode(h: N, target: N, amount: N): N {
  const d = target.sub(h)
  const delta = atan(sin(d), cos(d))
  const lim = delta.abs()
  const taper = float(1).sub(smoothstep(0.85 * Math.PI, Math.PI, lim))
  return sign(delta).mul(min(amount, lim)).mul(taper)
}

const smooth01 = (x: N): N => smoothstep(float(0), float(1), x)

// --- Ramp coordinate -----------------------------------------------------------------------------

/** Per-object projection of the mesh's own bounds on the world up axis (see `objectRampOf`). */
export interface ObjectRampData {
  /** Local-space gradient of the world height: `worldY(p) = dot(axis, p) + const`. */
  axis: Vector3
  /** Lowest projection over the bounds and 1 / extent. */
  min: number
  inv: number
}

const corner = new Vector3()
const matrix = new Matrix4()

function unitRamp(out: ObjectRampData): ObjectRampData {
  out.axis.set(0, 1, 0)
  out.min = 0
  out.inv = 1
  return out
}

/**
 * The ramp of one mesh: the geometry bounds (pre-skinning) projected on the world up axis. A static mesh uses its
 * matrix' y row so a rotated part still ramps along world up; a skinned mesh (its bones carry the pose) uses local y.
 */
export function objectRampOf(object: Object3D, out: ObjectRampData): ObjectRampData {
  const mesh = object as Mesh
  const geometry = mesh.geometry
  if (!geometry) return unitRamp(out)
  if (!geometry.boundingBox) geometry.computeBoundingBox()
  const box = geometry.boundingBox
  if (!box || box.isEmpty()) return unitRamp(out)
  if (mesh instanceof SkinnedMesh) out.axis.set(0, 1, 0)
  else {
    const e = matrix.copy(mesh.matrixWorld).elements
    out.axis.set(e[1]!, e[5]!, e[9]!)
    if (out.axis.lengthSq() < 1e-12) out.axis.set(0, 1, 0)
  }
  let lo = Infinity
  let hi = -Infinity
  for (let i = 0; i < 8; i++) {
    corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z)
    const d = out.axis.dot(corner)
    if (d < lo) lo = d
    if (d > hi) hi = d
  }
  out.min = lo
  out.inv = 1 / Math.max(hi - lo, 1e-5)
  return out
}

/**
 * The ramp coordinate node. `u` supplies `material.rampSpace`, `material.rampSpan` and `material.rampCurve`; `setContent`
 * (from `attach`) gives the world ground height and the content height for the world mode.
 */
export class RampCoordinate {
  /** 0 (bottom) .. 1 (top), shaped by the curve. */
  readonly node: N
  /** World-space 0..1 height only (no curve), for effects that always read the world. */
  readonly world: N
  /** World height above the ground (for contact bands). */
  readonly aboveGround: N
  /** Height of the content (world units). */
  readonly contentHeight: N
  private readonly ground: N = uniform(0)
  private readonly height: N = uniform(1)

  constructor(u: StyleUniforms) {
    const data: ObjectRampData = { axis: new Vector3(0, 1, 0), min: 0, inv: 1 }
    const axis: N = (uniform(new Vector3(0, 1, 0)) as N).onObjectUpdate(({ object }: { object: Object3D }, self: { value: Vector3 }) => {
      objectRampOf(object, data)
      return self.value.copy(data.axis)
    })
    const range: N = (uniform(new Vector2(0, 1)) as N).onObjectUpdate(({ object }: { object: Object3D }, self: { value: Vector2 }) => {
      objectRampOf(object, data)
      return self.value.set(data.min, data.inv)
    })
    const tObject = clamp(positionGeometry.dot(axis).sub(range.x).mul(range.y), 0, 1)
    const span = select(u.float('material.rampSpan').greaterThan(0.0001), u.float('material.rampSpan'), this.height)
    const tWorld = clamp(positionWorld.y.sub(this.ground).div(max(span, 1e-4)), 0, 1)
    this.world = tWorld
    this.contentHeight = this.height
    let t: N = select(u.float('material.rampSpace').greaterThan(0.5), tWorld, tObject)
    // Form: blend in the normal's up component (up-facing 1, sideways 0.5, down-facing 0) so the ramp follows the surface.
    if (u.has('material.rampNormal')) t = mix(t, normalWorld.normalize().y.mul(0.5).add(0.5), u.float('material.rampNormal'))
    this.node = pow(t as N, max(u.float('material.rampCurve') as N, 0.001))
    this.aboveGround = positionWorld.y.sub(this.ground)
  }

  /** World ground height and content height (world mode with an automatic span). */
  setContent(content: Pick<StyleContent, 'bounds' | 'groundY'>): void {
    this.ground.value = content.groundY
    this.height.value = content.bounds.isEmpty() ? 1 : Math.max(content.bounds.max.y - content.groundY, 1e-3)
  }
}

// --- Colour maths on the ramp --------------------------------------------------------------------

/** Weights `{ top, bottom }` of the two ends of the ramp around `midpoint` (see `rampWeights` in `color.ts`). */
export function rampWeightsNode(t: N, midpoint: N): { top: N; bottom: N } {
  const m = clamp(midpoint, 0.05, 0.95)
  return { top: smooth01(t.sub(m).div(float(1).sub(m))), bottom: smooth01(m.sub(t).div(m)) }
}

const DEG = Math.PI / 180

/**
 * The hue-shifted ramp of a linear albedo: hue toward `warmHue` (top) and `coolHue` (bottom) by the end shifts,
 * lightness lifted at the top and lowered at the bottom, chroma scaled per end (see `rampShift` in `color.ts`).
 */
export function rampShiftNode(rgb: N, t: N, u: StyleUniforms): N {
  const f = (id: string): N => u.float(`material.${id}`)
  const lab = linearToOklabNode(rgb)
  const chroma = length(vec2(lab.y, lab.z))
  const hue = atan(lab.z, lab.y)
  const w = rampWeightsNode(t, f('rampMidpoint'))
  const up = hueStepNode(hue, f('warmHue').mul(DEG), f('topShift').mul(DEG).mul(w.top))
  const down = hueStepNode(hue, f('coolHue').mul(DEG), f('bottomShift').mul(DEG).mul(w.bottom))
  const h2 = hue.add(up).add(down)
  const L2 = lab.x.add(f('topLight').mul(w.top)).sub(f('bottomLight').mul(w.bottom))
  const C2 = chroma.mul(mix(float(1), f('topChroma'), w.top)).mul(mix(float(1), f('bottomChroma'), w.bottom))
  return max(oklabToLinearNode(vec3(L2, C2.mul(cos(h2)), C2.mul(sin(h2)))), vec3(0, 0, 0))
}

/** A two-colour ramp (linear colours): `bottom` at t = 0, `top` at t = 1, mixed in OKLab so the middle keeps its chroma. */
export function colorRampNode(t: N, bottom: N, top: N): N {
  const a = linearToOklabNode(bottom)
  const b = linearToOklabNode(top)
  return max(oklabToLinearNode(mix(a, b, t)), vec3(0, 0, 0))
}
