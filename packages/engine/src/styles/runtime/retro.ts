// `retro`: PS1-era low-poly look. Materials are Lambert with faceted (or smooth) normals, a vertex stage that snaps
// clip-space positions to the low-res pixel grid and an affine texture warp (both adapted from three's
// `RetroPassNode`, MIT), and coarse facets computed in the shader: the object-space normal snapped to a latitude /
// longitude lattice, so a dense smooth mesh shades like a low-poly model, with a flat tone variation per facet. The post
// stage point-samples the scene on the grid, lifts gamma, mutes saturation, adds grain at the grid's resolution and
// reduces colour depth with a 4×4 Bayer dither (all in sRGB, where the hardware quantised).
import { Color, Sphere } from 'three'
import {
  asin,
  atan,
  cameraProjectionMatrix,
  cos,
  normalLocal,
  normalView,
  PI,
  select,
  sin,
  transformNormalToView,
  cameraViewMatrix,
  clamp,
  context,
  dot,
  float,
  floor,
  Fn,
  max,
  mix,
  pow,
  positionGeometry,
  positionWorld,
  sRGBTransferEOTF,
  sRGBTransferOETF,
  step,
  uniform,
  uv,
  varying,
  vec2,
  vec3,
  vec4,
} from 'three/tsl'
import { MeshLambertNodeMaterial } from 'three/webgpu'
import { registerStyle } from './registry.js'
import { GroundShadow } from './shared/groundShadow.js'
import { sourceAlphaNode, sourceColorNode, StyleMaterialCache } from './shared/material.js'
import { StyleBackground } from './shared/background.js'
import { StyleLightRig } from './shared/softLight.js'
import { bayer4, hash12, hash13 } from './shared/noise.js'
import { StyleUniforms } from './shared/uniforms.js'
import { PixelGrid } from './pixel/grid.js'
import type { AnyNode, StyleEnv, StyleFactory, StyleFrameUniforms } from './types.js'

type N = AnyNode

/**
 * Vertex stage that snaps the clip-space position to a grid of `size` output px (mixed by `snap`), and the
 * varyings of the affine texture warp. Adapted from three's RetroPassNode (MIT).
 */
export function retroVertex(frame: StyleFrameUniforms, size: N, snap: N) {
  const affineUv = varying(vec2(), 'v_zeeRetroAffineUv')
  const w = varying(float(), 'v_zeeRetroW')
  const vertexNode = Fn(() => {
    const p = cameraProjectionMatrix.mul(cameraViewMatrix).mul(positionWorld).toVar()
    const cells = frame.resolution.div(frame.pixelScale.mul(max(size, 1)))
    const snapped = p.xy.div(p.w.mul(2)).mul(cells).round().div(cells).mul(p.w.mul(2))
    affineUv.assign(uv().mul(p.w))
    w.assign(p.w)
    return vec4(mix(p.xy, snapped, snap), p.zw)
  })()
  return { vertexNode, affineUv, w }
}

/** Index (lat, lon) of the facet of a unit normal on a lattice of `bands` latitude bands and 2 × bands around. */
export function facetIndex(n: readonly number[], bands: number): [number, number] {
  const step = Math.PI / Math.max(2, bands)
  const lat = Math.asin(Math.min(1, Math.max(-1, n[1]!)))
  const lon = Math.atan2(n[0]!, n[2]!)
  return [Math.floor(lat / step + 0.5), Math.floor(lon / step + 0.5)]
}

/** Unit normal of a facet (mirrors `facetNormalNode`). */
export function facetNormal(n: readonly number[], bands: number): [number, number, number] {
  const step = Math.PI / Math.max(2, bands)
  const [li, lo] = facetIndex(n, bands)
  const lat = Math.min(Math.PI / 2, Math.max(-Math.PI / 2, li * step))
  const lon = lo * step
  return [Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)]
}

/** TSL facet lattice: the snapped normal (same space as `n`) and the facet index (vec2) for per-facet tone. */
export function facetNormalNode(n: N, bands: N): { normal: N; index: N } {
  const step = PI.div(max(bands, 2))
  const li = floor(asin(clamp(n.y, -1, 1)).div(step).add(0.5))
  // atan2(0, 0) is undefined in WGSL (it comes out NaN on Metal and made every axis-aligned up/down face black on
  // WebGPU); on the poles the longitude is arbitrary, so use 0 there, as Math.atan2 does.
  const onPole = n.x.abs().add(n.z.abs()).lessThan(1e-6)
  const lo = floor(select(onPole, float(0), atan(n.x, select(onPole, float(1), n.z))).div(step).add(0.5))
  const lat = clamp(li.mul(step), PI.mul(-0.5), PI.mul(0.5))
  const lon = lo.mul(step)
  return { normal: vec3(cos(lat).mul(sin(lon)), sin(lat), cos(lat).mul(cos(lon))), index: vec2(li, lo) }
}

/** Shading modes of `material.shading` (option index): coarse facets, mesh triangles, smooth. */
export const RETRO_SHADING = ['facets', 'flat', 'smooth'] as const

/** Levels per channel for a colour depth in bits. */
export const retroLevels = (bits: number): number => 2 ** Math.round(Math.min(8, Math.max(1, bits))) - 1

/** Colour reduction of one sRGB channel value with an ordered-dither offset (−0.5..0.5 × amount); mirrored in TSL. */
export function quantizeChannel(c: number, levels: number, ditherOffset: number): number {
  return Math.min(1, Math.max(0, Math.floor(c * levels + ditherOffset + 0.5) / levels))
}

export const createRetroStyle: StyleFactory = (ctx) => {
  const u = new StyleUniforms(ctx.def.params, ctx.params)
  let params = ctx.params
  const rig = new StyleLightRig(ctx.def.lights ?? [], ctx.params, ctx.quality)
  const ground = new GroundShadow()
  const background = new StyleBackground()
  const grid = new PixelGrid(ctx.frame)
  const levels = uniform(retroLevels(5))
  const shadingOf = (v: typeof params) => v['material.shading'] === 'flat'
  let flat = shadingOf(ctx.params)

  const materials = new StyleMaterialCache((src) => {
    const m = new MeshLambertNodeMaterial()
    const { vertexNode, affineUv, w } = retroVertex(ctx.frame, grid.size, u.float('material.snap'))
    m.vertexNode = vertexNode
    const affine = u.float('material.affine')
    // Textures: affine UVs and mip level 0, like the hardware (the texture node asks the context for both).
    m.contextNode = context({
      getUV: () => mix(uv(), affineUv.div(w), affine),
      getTextureLevel: () => float(0),
    })
    // Coarse facets: the local normal (skinned) snapped to the lattice, back to view space; a flat tone per facet.
    const facet = facetNormalNode(normalLocal.normalize(), u.float('material.facets'))
    const facetsOn = u.float('material.shading').lessThan(0.5)
    m.normalNode = select(facetsOn, transformNormalToView(facet.normal), normalView)
    const facetTone = hash12(facet.index.add(vec2(13.7, 3.1))).sub(0.5).mul(u.float('material.facetTone')).mul(2).mul(select(facetsOn, float(1), float(0)))
    // Optional object-space texels (bind pose: stable on skinned meshes while they animate).
    const texel = hash13(floor(positionGeometry.mul(u.float('material.texels')))).sub(0.5).mul(u.float('material.texelNoise')).mul(2)
    const base = sourceColorNode(src)
    m.colorNode = base.mul(float(1).add(facetTone).add(texel))
    if (src.map || src.transparent) m.opacityNode = sourceAlphaNode(src)
    m.flatShading = flat
    return m
  })

  const apply = (next = ctx.params, env: StyleEnv = ctx.env) => {
    params = next
    u.write(next)
    rig.update(next)
    background.update(next)
    grid.size.value = Number(next['post:retro.size'] ?? 12)
    grid.aligned = next['post:retro.aligned'] !== false
    levels.value = retroLevels(Number(next['post:retro.bits'] ?? 4))
    ground.setMode(env.effective.shadow === 'soft' ? 'contact' : env.effective.shadow)
    const bg = new Color(env.background.color)
    const dark = new Color(env.background.dark)
    const tone = bg.clone().lerp(dark, env.effective.shadowStrength)
    ground.setTones([tone.r, tone.g, tone.b], [dark.r, dark.g, dark.b], env.effective.shadowStrength)
    const nextFlat = shadingOf(next)
    if (nextFlat !== flat) {
      flat = nextFlat
      for (const m of materials.values()) {
        m.flatShading = flat
        m.needsUpdate = true
      }
    }
  }
  apply()

  return {
    materialFor: (src) => materials.get(src),
    lights: rig.objects,
    ground: ground.object,
    backgroundNode: background.node,
    post: ({ color, ids, frame }) =>
      Fn(() => {
        const cell = grid.cell()
        const t: N = color.sample(grid.uvOf(cell)).toVar()
        let c: N = (sRGBTransferOETF(vec4(max(t.rgb, vec3(0)), 1)) as N).rgb
        c = pow(c, vec3(float(1).div(u.float('post:retro.gamma'))))
        const luma = dot(c, vec3(0.299, 0.587, 0.114))
        c = mix(vec3(luma), c, u.float('post:retro.saturation'))
        // Dither and grain on the content only, unless asked (the id pass marks content with an id ≥ 2).
        const content = max(step(1.5, ids.sample(grid.uvOf(cell)).w), u.float('post:retro.ditherBackground'))
        const fps = u.float('post:retro.grainFps')
        const seed = floor(frame.time.mul(fps))
        c = c.add(hash12(cell.add(vec2(seed.mul(17.17), seed.mul(-9.31)))).sub(0.5).mul(u.float('post:retro.grain')).mul(2).mul(content))
        const d = bayer4(cell).sub(0.5).mul(u.float('post:retro.dither')).mul(content)
        const q: N = clamp(floor(c.mul(levels).add(d).add(0.5)).div(levels), 0, 1)
        const out: N = (sRGBTransferEOTF(vec4(q as N, 1) as N) as N).rgb
        return vec4(out, step(0.5, t.a))
      })(),
    update: (next, _look, env) => apply(next, env),
    setTime: () => {},
    setQuality: (q) => rig.setQuality(q),
    attach: (content) => {
      rig.fit(content)
      ground.setContent(content)
      if (content.bounds.isEmpty()) grid.anchorPoint.set(0, 0.5, 0)
      else grid.anchorPoint.copy(content.bounds.getBoundingSphere(new Sphere()).center)
    },
    frame: (f) => {
      rig.frame(f)
      ground.setLight(f.keyDirection)
      ground.update()
      grid.anchor(f, Number(params['post:retro.size'] ?? 12))
    },
    dispose: () => {
      materials.clear()
      rig.dispose()
      ground.dispose()
    },
  }
}

registerStyle('retro', createRetroStyle)
