// `dither`: PC-98 style anime pixel art. Unlit cel materials (shade / mid / lit bands from the look's key light, the
// band edges dithered in low-res pixel space, a hard white highlight shape), then a post stage on the low-res grid:
// point-sample each cell, draw a one-cell outline on the near side of silhouettes, creases and depth jumps, push the
// colour by an ordered dither (2×2 checker or 4×4 Bayer, indexed by low-res cell) and snap it to the nearest of 16
// palette colours (sRGB, weighted distance). The background gradient goes through the same dither and palette.
import { Color, Sphere, Vector3 } from 'three'
import {
  abs,
  cameraPosition,
  clamp,
  cos,
  dot,
  float,
  floor,
  Fn,
  max,
  mix,
  mod,
  normalWorld,
  positionWorld,
  select,
  sRGBTransferEOTF,
  sRGBTransferOETF,
  step,
  uniform,
  vec3,
  vec4,
} from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import { DITHER_DISTANCES, DITHER_PALETTES, DITHER_PALETTE_SIZE, hexToRgb01 } from '../catalog/dither.js'
import type { StyleParamValues } from '../params.js'
import { registerStyle } from './registry.js'
import { GroundShadow } from './shared/groundShadow.js'
import { sourceAlphaNode, sourceColorNode, StyleMaterialCache } from './shared/material.js'
import { StyleBackground } from './shared/background.js'
import { bayer4 } from './shared/noise.js'
import { StyleUniforms } from './shared/uniforms.js'
import { PixelGrid, viewDistance } from './pixel/grid.js'
import type { AnyNode, StyleEnv, StyleFactory } from './types.js'

type N = AnyNode

/** 2×2 checker threshold (0 2 / 3 1, centred in 0..1) for an integer cell. */
export const checker2 = (cell: N): N => {
  const x = mod(cell.x, 2)
  const y = mod(cell.y, 2)
  return x.mul(2).add(y.mul(3)).sub(x.mul(y).mul(4)).add(0.5).div(4)
}

/** Ordered-dither threshold 0..1 of a cell for pattern 0 none (0.5), 1 checker 2×2, 2 Bayer 4×4. */
export const ditherThreshold = (cell: N, pattern: N): N => select(pattern.lessThan(0.5), float(0.5), select(pattern.lessThan(1.5), checker2(cell), bayer4(cell)))

/** The 16 sRGB colours of the palette selected in `values` (the custom slots for `custom`). */
export function paletteColors(values: StyleParamValues): string[] {
  const id = values['post:palette.palette']
  const builtIn = DITHER_PALETTES.find((p) => p.id === id)
  if (builtIn) return [...builtIn.colors]
  const fallback = DITHER_PALETTES[0]!.colors
  return Array.from({ length: DITHER_PALETTE_SIZE }, (_, i) => {
    const v = values[`post:palette.c${i}`]
    return typeof v === 'string' ? v : fallback[i]!
  })
}

/** Palette as uniforms (sRGB 0..1) and the nearest-colour search over them (unrolled, 16 compares). */
export class PaletteUniforms {
  readonly colors = Array.from({ length: DITHER_PALETTE_SIZE }, () => uniform(new Vector3()))
  readonly weights = uniform(new Vector3(2, 4, 3))
  readonly redmean = uniform(1)

  write(values: StyleParamValues): void {
    paletteColors(values).forEach((hex, i) => (this.colors[i]!.value as Vector3).set(...hexToRgb01(hex)))
    const d = DITHER_DISTANCES[String(values['post:palette.distance'])] ?? DITHER_DISTANCES.perceptual!
    ;(this.weights.value as Vector3).set(d.weights[0], d.weights[1], d.weights[2])
    this.redmean.value = d.redmean
  }

  /** Nearest palette colour (sRGB vec3) to an sRGB colour. */
  nearest(c: N): N {
    return Fn(() => {
      const dist = (p: N): N => {
        const d = c.sub(p)
        const r = c.x.add(p.x).mul(0.5).mul(this.redmean)
        return dot(d.mul(d), this.weights.add(vec3(r, 0, r.negate())))
      }
      const best = vec3(this.colors[0]!).toVar()
      const bestD = dist(this.colors[0]!).toVar()
      for (let i = 1; i < this.colors.length; i++) {
        const p = this.colors[i]!
        const d = dist(p).toVar()
        const better = d.lessThan(bestD)
        best.assign(select(better, vec3(p), best))
        bestD.assign(select(better, d, bestD))
      }
      return best
    })()
  }
}

export const createDitherStyle: StyleFactory = (ctx) => {
  const u = new StyleUniforms(ctx.def.params, ctx.params)
  let params = ctx.params
  const ground = new GroundShadow()
  const background = new StyleBackground()
  const grid = new PixelGrid(ctx.frame)
  const palette = new PaletteUniforms()
  const pattern = u.float('post:dither.pattern')
  const creaseCos = uniform(Math.cos((50 * Math.PI) / 180))

  const materials = new StyleMaterialCache((src) => {
    const m = new MeshBasicNodeMaterial()
    const base = sourceColorNode(src)
    m.colorNode = Fn(() => {
      const n = normalWorld.normalize()
      const l = ctx.uniforms.lightDir
      const ndl = dot(n, l)
      const x = u.float('light:ambient.intensity').add(u.float('light:key.intensity').mul(max(ndl, 0)))
      const b = ditherThreshold(grid.cell(), pattern)
      const xd = x.add(b.sub(0.5).mul(u.float('material.bandDither')))
      const tint = u.color('material.shadeTint')
      const tintHue = tint.div(max(max(tint.r, tint.g), max(tint.b, 0.0001)))
      const tintAmount = u.float('material.tintAmount')
      const shade = base.mul(u.float('material.shade')).mul(mix(vec3(1), tintHue, tintAmount))
      const mid = base.mul(u.float('material.mid')).mul(mix(vec3(1), tintHue, tintAmount.mul(0.4)))
      const lit = base.mul(u.color('light:key.color'))
      const three = u.float('material.bands').greaterThan(2.5)
      const tone = select(xd.lessThan(u.float('material.threshold1')), shade, select(three.and(xd.lessThan(u.float('material.threshold2'))), mid, lit))
      // Hard highlight shape: the half vector within `size × 60°` of the normal, on the lit side only.
      const v = cameraPosition.sub(positionWorld).normalize()
      const h = l.add(v).normalize()
      const size = u.float('material.highlight')
      const hl = step(cos(size.mul(Math.PI / 3)), dot(n, h)).mul(step(0.0001, size)).mul(step(0, ndl))
      return mix(tone, u.color('material.highlightColor'), hl)
    })()
    if (src.map || src.transparent) m.opacityNode = sourceAlphaNode(src)
    return m
  })

  const apply = (next = ctx.params, env: StyleEnv = ctx.env) => {
    params = next
    u.write(next)
    palette.write(next)
    background.update(next)
    grid.size.value = Number(next['post:pixel.size'] ?? 3)
    grid.aligned = next['post:pixel.aligned'] !== false
    creaseCos.value = Math.cos((Number(next['post:outline.crease'] ?? 50) * Math.PI) / 180)
    ground.setMode(env.effective.shadow === 'soft' ? 'flat' : env.effective.shadow)
    const a = new Color(String(next['background.color'] ?? env.background.color))
    const b = new Color(String(next['background.color2'] ?? next['background.color'] ?? env.background.color))
    const sc = new Color(String(next['shadow.color'] ?? '#0b0614'))
    const tone = a.lerp(b, 0.75).lerp(sc, env.effective.shadowStrength)
    ground.setTones([tone.r, tone.g, tone.b], [sc.r, sc.g, sc.b], env.effective.shadowStrength)
  }
  apply()

  return {
    materialFor: (src) => materials.get(src),
    lights: [],
    ground: ground.object,
    backgroundNode: background.node,
    post: ({ color, ids, idsDepth, frame }) =>
      Fn(() => {
        const cell = grid.cell()
        const uv0 = grid.uvOf(cell)
        const t: N = color.sample(uv0).toVar()
        const c: N = (sRGBTransferOETF(vec4(clamp(t.rgb, 0, 1) as N, 1) as N) as N).rgb.toVar()
        // Ordered dither in low-res space, then the nearest palette colour.
        const pushed = c.add(ditherThreshold(cell, pattern).sub(0.5).mul(u.float('post:dither.spread')))
        const q: N = palette.nearest(clamp(pushed, 0, 1))
        // One-cell outline on the near side of silhouettes; creases one-sided (east/south) so they stay 1 cell.
        const a0: N = ids.sample(uv0).toVar()
        const z0: N = viewDistance(idsDepth.sample(uv0).x, frame).toVar()
        const isObj = a0.w.greaterThan(1.5)
        const n0 = a0.xyz
        const depthThr = u.float('post:outline.depth')
        const edgeTo = (dx: number, dy: number, creases: boolean): N => {
          const uvN = grid.uvOf(cell, dx, dy)
          const b: N = ids.sample(uvN)
          const zN = viewDistance(idsDepth.sample(uvN).x, frame)
          const bBg = b.w.lessThan(1.5)
          const farther = zN.greaterThan(z0)
          const differ = abs(a0.w.sub(b.w)).greaterThan(0.5).and(bBg.or(farther))
          const jump = zN.sub(z0).div(max(z0, 0.0001)).greaterThan(depthThr).and(bBg.not())
          let e: N = differ.or(jump)
          if (creases) e = e.or(bBg.not().and(abs(a0.w.sub(b.w)).lessThan(0.5)).and(dot(n0, b.xyz).lessThan(creaseCos)))
          return e
        }
        const edge = isObj.and(edgeTo(1, 0, true).or(edgeTo(0, 1, true)).or(edgeTo(-1, 0, false)).or(edgeTo(0, -1, false))).and(u.float('post:outline.on').greaterThan(0.5))
        const lineColor = mix((sRGBTransferOETF(vec4(u.color('post:outline.color'), 1) as N) as N).rgb, c.mul(0.35), u.float('post:outline.tint'))
        const line: N = palette.nearest(lineColor)
        const out: N = select(edge, line, q)
        return vec4((sRGBTransferEOTF(vec4(out, 1) as N) as N).rgb, select(edge, float(1), step(0.5, t.a)))
      })(),
    update: (next, _look, env) => apply(next, env),
    setTime: () => {},
    setQuality: () => {},
    attach: (content) => {
      ground.setContent(content)
      if (content.bounds.isEmpty()) grid.anchorPoint.set(0, 0.5, 0)
      else grid.anchorPoint.copy(content.bounds.getBoundingSphere(new Sphere()).center)
    },
    frame: (f) => {
      ground.setLight(f.keyDirection)
      ground.update()
      grid.anchor(f, Number(params['post:pixel.size'] ?? 3))
    },
    dispose: () => {
      materials.clear()
      ground.dispose()
    },
  }
}

registerStyle('dither', createDitherStyle)
