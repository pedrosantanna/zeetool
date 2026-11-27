// `sprite`: hand-made isometric pixel art. Materials are unlit tone materials: the key direction and the surface
// normal pick one of three or four flat tones of the surface's own hue (top lightest, lit side mid = source colour,
// far side dark, deepest for faces turned away), the ramp shifting hue toward a cool shade colour. The post stage
// point-samples the scene on a grid of whole output pixels, then draws a one-pixel silhouette line, darker-hue crease
// lines, a lighter line on top front edges and (optionally) snaps the colours to N levels or a built-in palette.
import { Color, Sphere, Vector3 } from 'three'
import { abs, clamp, dot, float, floor, Fn, max, mix, normalWorld, select, sRGBTransferEOTF, sRGBTransferOETF, step, uniform, vec3, vec4 } from 'three/tsl'
import { SPRITE_PALETTES, SPRITE_PALETTE_SIZE } from '../catalog/sprite.js'
import { registerStyle } from './registry.js'
import { StyleBackground } from './shared/background.js'
import { GroundShadow } from './shared/groundShadow.js'
import { sourceAlphaNode, sourceColorNode, StyleMaterialCache } from './shared/material.js'
import { StyleLightRig } from './shared/softLight.js'
import { StyleUniforms } from './shared/uniforms.js'
import { flatNormalWorld, hardMask, hsv2rgb, hueToward, rgb2hsv, shiftedTone, toLinear, toSrgb, ToneNodeMaterial } from './lowpoly/tone.js'
import { PixelGrid, viewDistance } from './pixel/grid.js'
import type { AnyNode, StyleEnv, StyleFactory } from './types.js'

type N = AnyNode

export const createSpriteStyle: StyleFactory = (ctx) => {
  const u = new StyleUniforms(ctx.def.params, ctx.params)
  const f = (id: string): N => u.float(id)
  let params = ctx.params
  const rig = new StyleLightRig(ctx.def.lights ?? [], ctx.params, ctx.quality)
  const ground = new GroundShadow()
  const background = new StyleBackground()
  const grid = new PixelGrid(ctx.frame)
  const creaseCos = uniform(Math.cos((40 * Math.PI) / 180))
  /** World up in view space (a face is a top face when its view normal is close to it). */
  const upView = uniform(new Vector3(0, 1, 0))
  const paletteColors = Array.from({ length: SPRITE_PALETTE_SIZE }, () => uniform(new Vector3()))
  const paletteMode = uniform(0)

  const tonesOf = (base: N): [N, N, N, N] => {
    const hsv = rgb2hsv(toSrgb(base))
    const warm = hueToward(hsv.x, f('material.topTarget').div(360), f('material.topHue').div(360).mul(float(1).sub(hsv.y).mul(float(1).sub(hsv.y))))
    const top = toLinear(hsv2rgb(vec3(warm, clamp(hsv.y.mul(mix(f('material.topSaturation'), float(1), hsv.y)), 0, 1), clamp(hsv.z.mul(f('material.topValue')).mul(1), f('material.floor'), f('material.ceiling'))))).mul(u.color('light:key.color'))
    const shade = (hue: N, value: N, sat: N): N => {
      const warmHue = hsv.x.lessThan(0.17).or(hsv.x.greaterThan(0.92))
      const t = shiftedTone(base, { hueShift: hue, target: select(warmHue, f('material.shadeTarget'), f('material.coolTarget')), value, saturation: sat })
      const hs = rgb2hsv(toSrgb(t))
      const v = clamp(hs.z, f('material.floor'), f('material.ceiling'))
      const c = toLinear(hsv2rgb(vec3(hs.x, hs.y, v)))
      const tint = u.color('material.shadeColor')
      const tintHue = tint.div(max(max(tint.r, tint.g), max(tint.b, 0.0001)))
      return c.mul(mix(vec3(1), tintHue, clamp(f('material.shadeTint').add(f('material.neutralTint').mul(float(1).sub(clamp(hsv.y.mul(2), 0, 1)))), 0, 1)))
    }
    const hsvBase = clamp(hsv.z.mul(f('material.midValue')), f('material.floor'), f('material.ceiling'))
    const mid = toLinear(hsv2rgb(vec3(hsv.x, hsv.y, hsvBase)))
    return [top, mid, shade(f('material.shadeHue'), f('material.darkValue'), f('material.darkSaturation')), shade(f('material.shadeHue').mul(2), f('material.deepValue'), f('material.darkSaturation'))]
  }

  const materials = new StyleMaterialCache((src) => {
    const [top, mid, dark, deep] = tonesOf(sourceColorNode(src))
    const n = mix(normalWorld, flatNormalWorld(), f('material.facet')).normalize()
    const keyOn = f('light:key.on')
    const ndl = select(keyOn.greaterThan(0.5), dot(n, ctx.uniforms.lightDir), f('material.midThreshold').add(0.01))
    const isTop: N = step(f('material.topThreshold'), n.y).mul(keyOn)
    const toneOf = (shadow: N): N => {
      const lit = hardMask(shadow, f('light:key.softness'))
      const base = select((isTop.greaterThan(0.5) as N).or(ndl.greaterThanEqual(f('material.litThreshold'))), float(0),
        select(ndl.greaterThanEqual(f('material.midThreshold')), float(1), select(f('material.tones').greaterThan(3.5).and(ndl.lessThan(f('material.deepThreshold'))), float(3), float(2))))
      const idx = select(lit.lessThan(0.5), max(base, 2), base)
      return select(idx.lessThan(0.5), top, select(idx.lessThan(1.5), mid, select(idx.lessThan(2.5), dark, deep)))
    }
    const alpha = src.map || src.transparent ? sourceAlphaNode(src) : undefined
    const m = new ToneNodeMaterial(({ shadow }) => ({ rgb: toneOf(shadow), alpha }))
    m.colorNode = toneOf(float(1))
    if (alpha) m.opacityNode = alpha
    m.userData.zeePreset = 'sprite'
    return m
  })

  const apply = (next = ctx.params, env: StyleEnv = ctx.env) => {
    params = next
    u.write(next)
    rig.update(next)
    background.update(next)
    grid.size.value = Number(next['post:pixel.size'] ?? 5)
    grid.aligned = next['post:pixel.aligned'] !== false
    creaseCos.value = Math.cos((Number(next['post:crease.angle'] ?? 40) * Math.PI) / 180)
    const mode = String(next['post:palette.mode'] ?? 'off')
    paletteMode.value = mode === 'levels' ? 1 : mode in SPRITE_PALETTES ? 2 : 0
    const list = SPRITE_PALETTES[mode] ?? SPRITE_PALETTES.props!
    list.forEach((hex, i) => {
      ;(paletteColors[i]!.value as Vector3).set(...hexSrgb(hex))
    })
    ground.setMode(env.effective.shadow)
    const bg = new Color(env.background.color)
    const dark = new Color(env.background.dark)
    const flatTone = bg.clone().lerp(dark, env.effective.shadowStrength)
    ground.setTones([flatTone.r, flatTone.g, flatTone.b], [dark.r, dark.g, dark.b], env.effective.shadowStrength)
  }
  apply()

  /** Nearest palette colour (sRGB vec3) by weighted squared distance (redmean). */
  const nearest = (c: N): N =>
    Fn(() => {
      const dist = (p: N): N => {
        const d = c.sub(p)
        const r = c.x.add(p.x).mul(0.5)
        return dot(d.mul(d), vec3(r.add(2), 4, float(3).sub(r)))
      }
      const best = vec3(paletteColors[0]!).toVar()
      const bestD = dist(paletteColors[0]!).toVar()
      for (let i = 1; i < paletteColors.length; i++) {
        const p = paletteColors[i]!
        const d = dist(p).toVar()
        const better = d.lessThan(bestD)
        best.assign(select(better, vec3(p), best))
        bestD.assign(select(better, d, bestD))
      }
      return best
    })()

  return {
    materialFor: (src) => materials.get(src),
    lights: rig.objects,
    ground: ground.object,
    backgroundNode: background.node,
    post: ({ color, ids, idsDepth, frame }) =>
      Fn(() => {
        const cell = grid.cell()
        const uv0 = grid.uvOf(cell)
        const t: N = color.sample(uv0).toVar()
        const a0: N = ids.sample(uv0).toVar()
        const z0: N = viewDistance(idsDepth.sample(uv0).x, frame).toVar()
        const isObj = a0.w.greaterThan(1.5)
        const n0 = a0.xyz
        const top0 = dot(n0, upView).greaterThanEqual(f('material.topThreshold'))
        const depthThr = f('post:outline.depth')
        const info = (dx: number, dy: number) => {
          const uvN = grid.uvOf(cell, dx, dy)
          const b: N = ids.sample(uvN)
          const zN = viewDistance(idsDepth.sample(uvN).x, frame)
          const bg = b.w.lessThan(1.5)
          const sameId = abs(a0.w.sub(b.w)).lessThan(0.5)
          const differ = sameId.not().and(bg.or(zN.greaterThan(z0)))
          const jump = zN.sub(z0).div(max(z0, 0.0001)).greaterThan(depthThr).and(bg.not())
          const nTop = dot(b.xyz, upView).greaterThanEqual(f('material.topThreshold'))
          const apart = dot(n0, b.xyz).lessThan(creaseCos)
          return { silhouette: differ.or(jump), crease: bg.not().and(sameId).and(apart).and(nTop.not()), highlight: bg.not().and(sameId).and(apart).and(nTop.not()) }
        }
        const eN = info(0, -1)
        const eS = info(0, 1)
        const eE = info(1, 0)
        const eW = info(-1, 0)
        const outlineOn = f('post:outline.on').greaterThan(0.5)
        const edge = isObj.and(outlineOn).and(eN.silhouette.or(eS.silhouette).or(eE.silhouette).or(eW.silhouette))
        const creaseHit = isObj.and(f('post:crease.on').greaterThan(0.5)).and(top0.not()).and(eE.crease.or(eS.crease))
        const hlHit: N = isObj.and(top0).and(eS.highlight).and(f('post:highlight.amount').greaterThan(0.0001))

        const c: N = t.rgb
        const crease: N = shiftedTone(c, { hueShift: f('material.shadeHue').mul(0.5), target: select(rgb2hsv(toSrgb(c)).x.lessThan(0.17).or(rgb2hsv(toSrgb(c)).x.greaterThan(0.92)), f('material.shadeTarget'), f('material.coolTarget')), value: f('post:crease.darkness'), saturation: float(1.05) })
        const hl: N = mix(c, u.color('post:highlight.color'), f('post:highlight.amount'))
        const lineColor: N = mix(u.color('post:outline.color'), c.mul(0.35), f('post:outline.tint'))
        let out: N = select(edge, lineColor, select(creaseHit, crease, select(hlHit, hl, c)))

        // Optional palette: levels per channel or the nearest of 16 colours, in sRGB, on object pixels only.
        const s: N = (sRGBTransferOETF(vec4(clamp(out, 0, 1) as N, 1) as N) as N).rgb
        const k = f('post:palette.levels').sub(1)
        const lv = floor(s.mul(k).add(0.5)).div(max(k, 1))
        const q: N = select(paletteMode.lessThan(0.5), s, select(paletteMode.lessThan(1.5), lv, nearest(s)))
        out = select(isObj, (sRGBTransferEOTF(vec4(q, 1) as N) as N).rgb, out)
        return vec4(out, select(edge, float(1), t.a))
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
    frame: (fr) => {
      rig.frame(fr)
      ground.setLight(fr.keyDirection)
      ground.update()
      grid.anchor(fr, Number(params['post:pixel.size'] ?? 5))
      fr.camera.updateMatrixWorld()
      ;(upView.value as Vector3).set(0, 1, 0).transformDirection(fr.camera.matrixWorldInverse)
    },
    dispose: () => {
      materials.clear()
      rig.dispose()
      ground.dispose()
    },
  }
}

/** sRGB 0..1 triple of #rrggbb (palette uniforms live in sRGB: the search runs on display values). */
function hexSrgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

registerStyle('sprite', createSpriteStyle)
