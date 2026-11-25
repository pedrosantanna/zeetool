import { Color, type Camera, Mesh, NearestFilter, type Object3D, OrthographicCamera, PerspectiveCamera, Vector2 } from 'three'
import {
  abs,
  clamp,
  dot,
  float,
  floor,
  Fn,
  int,
  length,
  Loop,
  max,
  mrt,
  normalView,
  orthographicDepthToViewZ,
  pass,
  perspectiveDepthToViewZ,
  screenUV,
  select,
  sqrt,
  step,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl'
import type { Scene } from 'three'
import type { WebGPURenderer } from 'three/webgpu'
import { isZeeHelper, SHELL_NAME, STYLE_EXTRA_NAME } from '../stage/zeeHelper.js'
import { creaseCos, outlinePixels, outlineRadius, pixelWorldSize } from './outlineMath.js'

// TSL's generics are too strict for this float/vec math; the graph is checked at build time.
type N = any

/** Ids below this mark the background class (clear values, helpers, shadows); objects start here. */
export const FIRST_OUTLINE_ID = 2

export interface OutlineSettings {
  /** CSS px (viewport) / output px (renders). */
  width: number
  /** degrees */
  crease: number
  /** #rrggbb */
  color: string
}

/**
 * Per-object outline id, read when each object is drawn (`userData.zeeOutlineId`, set by
 * `assignOutlineIds`). Toon hulls and style extras (felt fibre shells) take their mesh's id; anything else draws as background (0).
 */
export const outlineIdNode: N = (uniform(0) as N).onObjectUpdate(({ object }: { object: Object3D }) => {
  const own = object.userData.zeeOutlineId
  if (typeof own === 'number') return own
  if ((object.name === SHELL_NAME || object.name === STYLE_EXTRA_NAME) && typeof object.parent?.userData.zeeOutlineId === 'number') return object.parent.userData.zeeOutlineId
  return 0
})

/**
 * Gives every mesh under `roots` an outline id (from `FIRST_OUTLINE_ID`). Meshes of one part share an id,
 * so no line is drawn where they meet: the part is the nearest `userData.part` string on the mesh or an
 * ancestor below its root (prefixed by the root's index, so equal part names in two roots stay apart);
 * meshes without a part get their own id. Returns the number of ids used.
 */
export function assignOutlineIds(roots: Object3D[]): number {
  let next = FIRST_OUTLINE_ID
  roots.forEach((root, r) => {
    const ids = new Map<string, number>()
    root.traverse((node) => {
      if (!(node instanceof Mesh) || isZeeHelper(node)) return
      let part: string | null = null
      for (let n: Object3D | null = node; n; n = n === root ? null : n.parent) {
        if (typeof n.userData.part === 'string' && n.userData.part !== '') {
          part = n.userData.part
          break
        }
      }
      const key = part === null ? `mesh:${node.id}` : `part:${r}:${part}`
      let id = ids.get(key)
      if (id === undefined) {
        id = next++
        ids.set(key, id)
      }
      node.userData.zeeOutlineId = id
    })
  })
  return next - FIRST_OUTLINE_ID
}

export interface OutlineUniforms {
  halfWidth: N
  radius: N
  creaseCos: N
  /** Line strength of creases (1 = as wide as silhouettes). */
  minor: N
  /** Ink in sRGB, composited after the output transform like the reference. */
  ink: N
  texel: N
  ortho: N
  near: N
  far: N
  px0: N
  pxK: N
}

export function createOutlineUniforms(): OutlineUniforms {
  return {
    halfWidth: uniform(0.625),
    radius: uniform(1, 'int'),
    creaseCos: uniform(creaseCos(35)),
    minor: uniform(1),
    ink: uniform(new Color()),
    texel: uniform(new Vector2(1, 1)),
    ortho: uniform(0),
    near: uniform(0.1),
    far: uniform(100),
    px0: uniform(0.01),
    pxK: uniform(0.001),
  }
}

/** #rrggbb → sRGB components 0..1 as is (no linearization). */
function srgbComponents(hex: string): [number, number, number] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number]
}

/** Writes the settings that change with the look (width, crease angle, ink). */
export function writeOutlineSettings(u: OutlineUniforms, s: OutlineSettings, pixelRatio: number, supersample: number): void {
  const px = outlinePixels(s.width, pixelRatio, supersample)
  u.halfWidth.value = px / 2
  u.radius.value = outlineRadius(px)
  u.creaseCos.value = creaseCos(s.crease)
  const [r, g, b] = srgbComponents(s.color)
  ;(u.ink.value as Color).setRGB(r, g, b) // stored as given: the composite runs in sRGB
}

/** Writes the per-frame values: drawing buffer texel size and the camera's depth and pixel size. */
export function writeOutlineFrame(u: OutlineUniforms, camera: Camera, bufferWidth: number, bufferHeight: number): void {
  ;(u.texel.value as Vector2).set(1 / Math.max(1, bufferWidth), 1 / Math.max(1, bufferHeight))
  if (camera instanceof OrthographicCamera) {
    u.ortho.value = 1
    u.near.value = camera.near
    u.far.value = camera.far
    u.px0.value = pixelWorldSize({ ortho: true, top: camera.top, bottom: camera.bottom, zoom: camera.zoom }, bufferHeight).px0
  } else if (camera instanceof PerspectiveCamera) {
    u.ortho.value = 0
    u.near.value = camera.near
    u.far.value = camera.far
    u.pxK.value = pixelWorldSize({ ortho: false, fov: camera.fov }, bufferHeight).pxK
  }
}

/**
 * Id/normal/depth pass for the outlines: the scene again, without MSAA, writing the view-space normal in
 * rgb and the outline id in alpha (materials keep their own vertex stage: skinning, hulls, displacement).
 */
export function createOutlineIdPass(scene: Scene, camera: Camera): N {
  const idPass: N = pass(scene, camera, { samples: 0 })
  idPass.setMRT(mrt({ output: vec4(normalView.normalize(), outlineIdNode) }))
  const tex = idPass.getTexture('output')
  tex.minFilter = NearestFilter
  tex.magFilter = NearestFilter
  return idPass
}

/**
 * Screen-space outlines over `color` (already in output/sRGB space). Each pixel is compared with 8
 * neighbours per ring out to `radius` px: a different id (another part or the background) always draws,
 * normals of one part meeting at the crease angle or more draw at `minor` strength, and a depth jump
 * larger than the slope-scaled tolerance draws where a part passes in front of itself. An edge r px away
 * covers this pixel by clamp(halfWidth − r + 1), so the line has a fractional width in device px.
 */
export function outlineComposite(color: N, idPass: N, u: OutlineUniforms): N {
  const nid: N = idPass.getTextureNode('output')
  const depth: N = idPass.getTextureNode('depth')
  return Fn(() => {
    const viewDistance = (uv: N): N => {
      const d = depth.sample(uv).x
      return select(u.ortho.greaterThan(0.5), orthographicDepthToViewZ(d, u.near, u.far), perspectiveDepthToViewZ(d, u.near, u.far)).negate()
    }
    const a = nid.sample(screenUV)
    const aBg = a.w.lessThan(1.5)
    const za = select(aBg, float(0), viewDistance(screenUV)).toVar()
    const nz = max(abs(a.z), 0.12)
    const px = select(u.ortho.greaterThan(0.5), u.px0, za.mul(u.pxK))
    const tol = px.mul(sqrt(max(float(0), float(1).sub(nz.mul(nz)))).mul(2.5).div(nz).add(6)).add(0.01).toVar()

    const edge = (o: N): N => {
      const uv = screenUV.add(o.mul(u.texel))
      const b = nid.sample(uv)
      const bBg = b.w.lessThan(1.5)
      const differ = abs(a.w.sub(b.w)).greaterThan(0.5).and(aBg.and(bBg).not())
      const crease = dot(a.xyz, b.xyz).lessThan(u.creaseCos)
      const jump = step(tol.mul(length(o)), abs(za.sub(viewDistance(uv))))
      return select(differ, float(1), select(aBg, float(0), select(crease, u.minor, jump)))
    }

    const cov = float(0).toVar()
    Loop({ start: int(1), end: u.radius, type: 'int', condition: '<=' }, ({ i }: { i: N }) => {
      const r = float(i)
      const d = floor(r.mul(0.7071).add(0.5))
      const k = float(0).toVar()
      const offsets = [
        vec2(r, 0),
        vec2(r.negate(), 0),
        vec2(0, r),
        vec2(0, r.negate()),
        vec2(d, d),
        vec2(d.negate(), d),
        vec2(d, d.negate()),
        vec2(d.negate(), d.negate()),
      ]
      for (const o of offsets) k.assign(max(k, edge(o)))
      cov.assign(max(cov, step(0.001, k).mul(clamp(u.halfWidth.mul(k).sub(r).add(1), 0, 1))))
    })

    const c = color
    const keep = float(1).sub(cov)
    const alpha = cov.add(c.a.mul(keep))
    const rgb = vec3(u.ink).mul(cov).add(c.rgb.mul(c.a).mul(keep)).div(max(alpha, 1e-4))
    return vec4(rgb, alpha)
  })()
}

/** Device pixel ratio and drawing buffer size of `renderer` for the per-frame uniforms. */
export function drawingBufferSize(renderer: WebGPURenderer): Vector2 {
  return renderer.getDrawingBufferSize(new Vector2())
}
