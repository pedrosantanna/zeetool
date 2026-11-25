// The modelling kit handed to code-modeled objects (`*.model.js`): `build(kit, params)`.
// Port of the Snuffle illustrations kit (kit.js + props-kit.js). Node-safe: `three` core only.
//
// Every helper returns a Mesh in one palette colour. The colour lives in two places:
// - `mesh.material`: a plain `MeshStandardMaterial({ color })`, so the object is valid three.js data
//   anywhere (Node, GLTFExporter, tests);
// - `mesh.userData.color` (`#rrggbb`): the Stage's `loadMesh` rebuilds each mesh's material as a node
//   material in this colour, so `materials: []` renders every part in its own palette colour, and the
//   illustration renderer can read the base colour without looking at the material.
//
// Options shared by the mesh helpers:
//   pos, rot (radians), scale  - placement
//   noShadow                    - casts no shadow
//   ground                      - a ground surface: receives shadows, casts none, drawn first
//   part                        - meshes with the same part name share one outline id (no line where they meet)
//   seg                         - radial segments of curved primitives (default 64), or a preset: 'lowpoly' (8) | 'smooth' (64)
//   bevel                       - radius of the rounded edges of box/block (absolute units; 0 = sharp)
//   delay                       - entry delay in seconds (`userData.entryDelay`)
//   idle                        - `(obj, t) => void`, posed by time (`userData.idle`)
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { PALETTE, type IllustrationPalette } from './palette.js'
import { getStyleFit } from '../styles/fit.js'
import type { StyleId } from '../styles/ids.js'

export type Vec3Tuple = [number, number, number]

export interface KitOptions {
  pos?: Vec3Tuple
  rot?: Vec3Tuple
  scale?: Vec3Tuple
  noShadow?: boolean
  ground?: boolean
  part?: string
  seg?: number | KitSegPreset
  /** Edge radius of `box` and `block` (absolute units); the box becomes a `roundedBox`. */
  bevel?: number
  delay?: number
  idle?: IdleFn
}

/** Poses `obj` for idle time `t` (seconds). Must depend only on `t`, so a render at a given time is deterministic. */
export type IdleFn = (obj: THREE.Object3D, t: number) => void

/** `seg` presets: radial segments of the faceted and the smooth look. */
export const KIT_SEG_PRESETS = { lowpoly: 8, smooth: 64 } as const
export type KitSegPreset = keyof typeof KIT_SEG_PRESETS

/** The kit palette: the illustration ramps as properties, and `palette(style)` for the colours that suit a style. */
export type KitPalette = Readonly<IllustrationPalette> & ((style: StyleId | string) => string[])

/** Default radial segments: silhouettes stay smooth at 4x zoom. */
export const KIT_SEGMENTS = 64
/** Scale of the street-scene minis relative to standalone props (1 unit ≈ 2.5 m instead of 1 m). */
export const MINI_SCALE = 0.4

export interface ModelKit {
  /** three.js core, for anything the helpers do not cover (Shape, TubeGeometry, Matrix4, ...). */
  THREE: typeof THREE
  /** The illustration palette (`palette.indigo[600]`, `palette.biscuit.card`, ...). */
  /** The illustration palette (`palette.indigo[600]`, ...); called with a style id it returns that style's suggested colours (`palette('felt')`). */
  palette: KitPalette
  /** Alias of `MINI_SCALE`. */
  MINI: number
  V(x: number, y: number, z: number): THREE.Vector3
  /** Wraps a geometry in a mesh of colour `hex` and applies the options. */
  mesh(geometry: THREE.BufferGeometry, hex: THREE.ColorRepresentation, o?: KitOptions): THREE.Mesh
  /** Box with rounded edges of `radius` (clamped to half the smallest side), centred on `pos`; `o.seg` sets the corner segments (default 4, `lowpoly` 1). */
  roundedBox(w: number, h: number, d: number, radius: number, hex: THREE.ColorRepresentation, pos?: Vec3Tuple, o?: KitOptions): THREE.Mesh
  /** Box centred on `pos`. */
  box(w: number, h: number, d: number, hex: THREE.ColorRepresentation, pos?: Vec3Tuple, o?: KitOptions): THREE.Mesh
  /** Box standing on `pos` (pos is the centre of the bottom face). */
  block(w: number, h: number, d: number, hex: THREE.ColorRepresentation, pos: Vec3Tuple, o?: KitOptions): THREE.Mesh
  /** Cylinder (or cone) centred on `pos`, radii top and bottom. */
  cyl(rt: number, rb: number, h: number, hex: THREE.ColorRepresentation, pos?: Vec3Tuple, o?: KitOptions): THREE.Mesh
  sphere(r: number, hex: THREE.ColorRepresentation, pos?: Vec3Tuple, o?: KitOptions): THREE.Mesh
  /** Thin cylinder whose flat face looks along `axis`. */
  disc(r: number, t: number, hex: THREE.ColorRepresentation, pos?: Vec3Tuple, axis?: 'x' | 'y' | 'z', o?: KitOptions): THREE.Mesh
  /** Capsule of radius `r` between two points. */
  capsule(a: THREE.Vector3, b: THREE.Vector3, r: number, hex: THREE.ColorRepresentation, o?: KitOptions): THREE.Mesh
  /** Solid of revolution from `[radius, y]` pairs, bottom to top. */
  lathe(points: [number, number][], hex: THREE.ColorRepresentation, pos?: Vec3Tuple, o?: KitOptions): THREE.Mesh
  /** Extruded 2D shape (x, y), centred on its depth along z. */
  extrude(shape: THREE.Shape, depth: number, hex: THREE.ColorRepresentation, o?: KitOptions): THREE.Mesh
  /** A profile drawn in the side view (x = outwards, y = up), extruded sideways by `width` along x. */
  profile(points: [number, number][], width: number, hex: THREE.ColorRepresentation, pos?: Vec3Tuple, o?: KitOptions): THREE.Mesh
  /** A group of `children` at `pos`; accepts `delay`, `idle` and the placement options. */
  group(children?: THREE.Object3D[], pos?: Vec3Tuple, o?: KitOptions): THREE.Group
  /**
   * Adds each `[object, delay]` to `g`, tags `userData.entryDelay`, turns frustum culling off (entry and idle
   * move parts away from their bounds) and returns the parts list.
   */
  collect(g: THREE.Object3D, list: [THREE.Object3D, number][]): { object: THREE.Object3D; delay: number }[]
  /** Wraps standalone-scale children in an outer group scaled to the street scenes (`MINI_SCALE`). */
  mini(children: THREE.Object3D[]): THREE.Group
}

/** `#rrggbb` (lowercase) of any three.js colour representation. */
export function kitColor(hex: THREE.ColorRepresentation): string {
  return `#${new THREE.Color(hex).getHexString()}`
}

function place(obj: THREE.Object3D, o: KitOptions): void {
  if (o.pos) obj.position.set(...o.pos)
  if (o.rot) obj.rotation.set(...o.rot)
  if (o.scale) obj.scale.set(...o.scale)
  if (o.delay !== undefined) obj.userData.entryDelay = o.delay
  if (o.idle) obj.userData.idle = o.idle
}

/** Creates the kit passed to `build(kit, params)`. Stateless; one per build is fine. */
export function createKit(): ModelKit {
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
  const palette = Object.assign((style: string) => [...(getStyleFit(style).palette.suggested[0] ?? [])], PALETTE) as KitPalette
  const segs = (o: KitOptions) => Math.max(3, Math.round(typeof o.seg === 'string' ? KIT_SEG_PRESETS[o.seg] : (o.seg ?? KIT_SEGMENTS)))

  function mesh(geometry: THREE.BufferGeometry, hex: THREE.ColorRepresentation, o: KitOptions = {}): THREE.Mesh {
    const color = kitColor(hex)
    const m = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0 }))
    m.userData.color = color
    place(m, o)
    if (o.noShadow) m.userData.noShadow = true
    if (o.ground) {
      m.userData.ground = true
      m.userData.noShadow = true
    }
    if (o.part) m.userData.part = o.part
    m.castShadow = !m.userData.noShadow
    m.receiveShadow = true
    return m
  }

  const roundedBox: ModelKit['roundedBox'] = (w, h, d, radius, hex, pos, o = {}) => {
    const r = Math.max(0, Math.min(radius, Math.min(w, h, d) / 2 - 1e-6))
    const corner = o.seg === 'lowpoly' ? 1 : typeof o.seg === 'number' ? Math.max(1, Math.round(o.seg)) : 4
    return mesh(r > 0 ? new RoundedBoxGeometry(w, h, d, corner, r) : new THREE.BoxGeometry(w, h, d), hex, { ...o, pos: pos ?? o.pos })
  }
  const box: ModelKit['box'] = (w, h, d, hex, pos, o = {}) =>
    o.bevel && o.bevel > 0 ? roundedBox(w, h, d, o.bevel, hex, pos, { ...o, seg: o.seg === 'smooth' ? 4 : o.seg }) : mesh(new THREE.BoxGeometry(w, h, d), hex, { ...o, pos: pos ?? o.pos })
  const block: ModelKit['block'] = (w, h, d, hex, [x, y, z], o = {}) => box(w, h, d, hex, [x, y + h / 2, z], o)
  const cyl: ModelKit['cyl'] = (rt, rb, h, hex, pos, o = {}) =>
    mesh(new THREE.CylinderGeometry(rt, rb, h, segs(o)), hex, { ...o, pos: pos ?? o.pos })
  const sphere: ModelKit['sphere'] = (r, hex, pos, o = {}) => {
    const s = segs(o)
    return mesh(new THREE.SphereGeometry(r, s, Math.max(2, Math.round(s / 2))), hex, { ...o, pos: pos ?? o.pos })
  }
  const disc: ModelKit['disc'] = (r, t, hex, pos, axis = 'z', o = {}) => {
    const rot: Vec3Tuple = axis === 'z' ? [Math.PI / 2, 0, 0] : axis === 'x' ? [0, 0, Math.PI / 2] : [0, 0, 0]
    return mesh(new THREE.CylinderGeometry(r, r, t, segs(o)), hex, { rot, ...o, pos: pos ?? o.pos })
  }
  const capsule: ModelKit['capsule'] = (a, b, r, hex, o = {}) => {
    const dir = new THREE.Vector3().subVectors(b, a)
    const len = dir.length()
    const m = mesh(new THREE.CapsuleGeometry(r, Math.max(len, 0.001), 16, 48), hex, o)
    m.position.copy(a).add(b).multiplyScalar(0.5)
    if (len > 0) m.quaternion.setFromUnitVectors(V(0, 1, 0), dir.normalize())
    return m
  }
  const lathe: ModelKit['lathe'] = (points, hex, pos, o = {}) =>
    mesh(new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segs(o)), hex, { ...o, pos: pos ?? o.pos })
  const extrude: ModelKit['extrude'] = (shape, depth, hex, o = {}) => {
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 32 })
    g.translate(0, 0, -depth / 2)
    return mesh(g, hex, o)
  }
  const profile: ModelKit['profile'] = (points, width, hex, pos, o = {}) => {
    const s = new THREE.Shape()
    points.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)))
    const m = extrude(s, width, hex, o)
    m.geometry.rotateY(-Math.PI / 2)
    if (pos) m.position.set(...pos)
    return m
  }
  const group: ModelKit['group'] = (children = [], pos, o = {}) => {
    const g = new THREE.Group()
    children.forEach((c) => g.add(c))
    place(g, { ...o, pos: pos ?? o.pos })
    return g
  }
  const collect: ModelKit['collect'] = (g, list) => {
    g.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.frustumCulled = false
    })
    return list.map(([object, delay]) => {
      if (object.parent !== g) g.add(object)
      object.userData.entryDelay = delay
      object.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) o.frustumCulled = false
      })
      return { object, delay }
    })
  }
  const mini: ModelKit['mini'] = (children) => {
    const outer = new THREE.Group()
    const inner = new THREE.Group()
    children.forEach((c) => inner.add(c))
    inner.scale.setScalar(MINI_SCALE)
    outer.add(inner)
    return outer
  }

  return {
    THREE,
    palette,
    roundedBox,
    MINI: MINI_SCALE,
    V,
    mesh,
    box,
    block,
    cyl,
    sphere,
    disc,
    capsule,
    lathe,
    extrude,
    profile,
    group,
    collect,
    mini,
  }
}
