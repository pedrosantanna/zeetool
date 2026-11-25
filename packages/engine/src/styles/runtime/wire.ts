// `wire`: duotone wireframe. Every mesh shows a flat, unlit ink fill (`materialFor`); a line layer under each mesh
// (same geometry de-indexed with barycentrics and per-edge kinds, see `wire/edges.ts`; a SkinnedMesh on the same
// skeleton for characters) draws the mesh edges in the paper colour at a constant width in output px. The layer is
// depth-tested against the fill, so hidden lines are removed. A post pass draws a silhouette where one part passes
// in front of another (id pass), so overlapping parts stay apart in a two-colour picture.
import { type BufferGeometry, LessEqualDepth, Mesh, type Object3D, SkinnedMesh } from 'three'
import { attribute, clamp, dot, float, fwidth, max, mix, screenUV, select, smoothstep, step, vec2, vec3, vec4 } from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import { registerStyle } from './registry.js'
import { StyleBackground } from './shared/background.js'
import { StyleMaterialCache } from './shared/material.js'
import { StyleUniforms } from './shared/uniforms.js'
import { flatNormalWorld } from './lowpoly/tone.js'
import { buildWireGeometry } from './wire/edges.js'
import type { AnyNode, StyleContent, StyleFactory } from './types.js'
import type { StyleParamValues } from '../params.js'

type N = AnyNode

export const WIRE_LAYER_NAME = '__zee_style_extra'

export const createWireStyle: StyleFactory = (ctx) => {
  const u = new StyleUniforms(ctx.def.params, ctx.params)
  const f = (id: string): N => u.float(id)
  const background = new StyleBackground()
  const lineColor: N = mix(vec3(u.color('material.lineColor') as N), vec3(u.color('background.color') as N), f('material.linked'))
  const ink: N = vec3(u.color('material.ink') as N)

  // Fill: one flat ink (optionally a faint per-face hint toward the key).
  const fill = (): N => {
    const ndl = dot(flatNormalWorld(), ctx.uniforms.lightDir).mul(0.5).add(0.5)
    return ink.add(vec3(f('material.shadeHint')).mul(ndl).mul(ink.add(0.05)))
  }
  const materials = new StyleMaterialCache((src) => {
    const m = new MeshBasicNodeMaterial()
    m.colorNode = fill()
    m.opacityNode = f('material.opacity').mul(src.opacity)
    m.transparent = true
    m.userData.zeePreset = 'wire'
    return m
  })

  // Line layer material (shared by every layer).
  const lineMaterial = new MeshBasicNodeMaterial()
  {
    const b = attribute('zeeBary', 'vec3')
    const k = attribute('zeeEdge', 'vec3')
    const mode = f('material.mode') // 0 quad, 1 full, 2 feature
    const scale = ctx.frame.pixelScale
    const edge = (d: N, kind: N): N => {
      const fw = max(fwidth(d), 1e-6)
      const px = d.div(fw)
      // Wire edges fade where the triangles get smaller on screen than `minCell` px (feature edges never fade).
      const cell = float(1).div(fw).div(scale)
      const dense = select(kind.greaterThan(1.5), float(1), smoothstep(f('material.minCell').mul(0.6), f('material.minCell'), cell))
      const enabled = select(mode.lessThan(0.5), step(0.5, kind), select(mode.lessThan(1.5), float(1), step(1.5, kind))).mul(dense)
      const w = select(kind.greaterThan(1.5), f('material.featureWidth'), f('material.width')).mul(scale)
      return clamp(w.mul(0.5).sub(px).add(0.5), 0, 1).mul(enabled)
    }
    const cov = max(edge(b.x, k.x), max(edge(b.y, k.y), edge(b.z, k.z)))
    lineMaterial.colorNode = lineColor
    lineMaterial.opacityNode = cov.mul(f('material.wireOpacity'))
  }
  lineMaterial.transparent = true
  lineMaterial.depthWrite = false
  lineMaterial.depthFunc = LessEqualDepth
  lineMaterial.polygonOffset = true
  lineMaterial.polygonOffsetFactor = -1
  lineMaterial.polygonOffsetUnits = -1
  lineMaterial.name = 'zee-wire-lines'

  const geometries = new Map<BufferGeometry, BufferGeometry>()
  let layers: Mesh[] = []
  let content: StyleContent | null = null
  let crease = Number(ctx.params['material.crease'] ?? 30)

  const clearLayers = () => {
    for (const l of layers) l.removeFromParent()
    layers = []
    for (const g of geometries.values()) g.dispose()
    geometries.clear()
  }
  const build = () => {
    clearLayers()
    if (!content) return
    const meshes: Mesh[] = []
    for (const root of content.roots) {
      root.traverse((n: Object3D) => {
        if (n instanceof Mesh && !n.name.startsWith('__zee') && n.userData.zeeHelper !== true && n.geometry.getAttribute('position')) meshes.push(n)
      })
    }
    for (const mesh of meshes) {
      let geo = geometries.get(mesh.geometry)
      if (!geo) {
        geo = buildWireGeometry(mesh.geometry, crease).geometry
        geometries.set(mesh.geometry, geo)
      }
      let layer: Mesh
      if (mesh instanceof SkinnedMesh) {
        const s = new SkinnedMesh(geo, lineMaterial)
        s.bindMode = mesh.bindMode
        s.bind(mesh.skeleton, mesh.bindMatrix)
        layer = s
      } else layer = new Mesh(geo, lineMaterial)
      if (mesh.morphTargetInfluences) {
        layer.morphTargetInfluences = mesh.morphTargetInfluences
        layer.morphTargetDictionary = mesh.morphTargetDictionary
      }
      layer.name = WIRE_LAYER_NAME
      layer.userData.zeeHelper = true
      layer.userData.noShadow = true
      layer.userData.zeeOutlineId = mesh.userData.zeeOutlineId
      layer.castShadow = false
      layer.receiveShadow = false
      layer.renderOrder = 1
      layer.frustumCulled = mesh.frustumCulled
      layer.raycast = () => {}
      mesh.add(layer)
      layers.push(layer)
    }
  }

  const apply = (params: StyleParamValues) => {
    u.write(params)
    background.update(params)
    const c = Number(params['material.crease'] ?? 30)
    if (c !== crease) {
      crease = c
      build()
    }
  }
  apply(ctx.params)

  return {
    materialFor: (src) => materials.get(src),
    lights: [],
    backgroundNode: background.node,
    post: ({ color, ids, frame }) => {
      // Silhouette between two parts (both not background), in the line colour, `post:silhouette.width` output px.
      const a = ids.sample(screenUV)
      const aBg = a.w.lessThan(1.5)
      const half = f('post:silhouette.width').mul(frame.pixelScale).mul(0.5)
      const texel: N = vec2(1, 1).div(frame.resolution as N)
      let cov: N = float(0)
      for (let r = 1; r <= 3; r++) {
        const d = Math.round(r * 0.7071)
        let k: N = float(0)
        for (const [x, y] of [[r, 0], [-r, 0], [0, r], [0, -r], [d, d], [-d, d], [d, -d], [-d, -d]] as const) {
          const b = ids.sample(screenUV.add(vec2(x, y).mul(texel)))
          const differ = a.w.sub(b.w).abs().greaterThan(0.5).and(aBg.not()).and(b.w.lessThan(1.5).not())
          k = max(k, select(differ, float(1), float(0)))
        }
        cov = max(cov, k.mul(clamp(half.sub(r).add(1), 0, 1)))
      }
      cov = cov.mul(f('post:silhouette.on'))
      return vec4(mix(color.rgb, lineColor, cov), max(color.a as N, cov) as N)
    },
    update: (params) => apply(params),
    setTime: () => {},
    setQuality: () => {},
    attach: (next) => {
      content = next
      build()
    },
    dispose: () => {
      clearLayers()
      content = null
      materials.clear()
      lineMaterial.dispose()
    },
  }
}

registerStyle('wire', createWireStyle)
