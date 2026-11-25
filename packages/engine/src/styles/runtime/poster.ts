// `poster`: hard-edge painting. Faceted normals pick one of three flat tones per surface (top / light side / dark
// side); the tones come from a built-in palette (nearest hue to the source colour) or from the source colour by a
// hue-shift rule. Hard cast shadows (key `shadow` on) force the dark tone. The post stage paints the picture onto a
// procedural canvas: weave, brush streaks, grain, a slight wobble of every edge and a little paint bleed, all in
// output px (same in the viewport and supersampled renders) and static (no time dependence).
import { Color } from 'three'
import { clamp, cos, dot, float, floor, length, max, min, mix, normalWorld, screenCoordinate, screenUV, select, sin, step, uniform, vec2, vec3, vec4 } from 'three/tsl'
import { POSTER_PALETTE_SIZE, posterPaletteSlots } from '../catalog/poster.js'
import { registerStyle } from './registry.js'
import { StyleBackground } from './shared/background.js'
import { GroundShadow } from './shared/groundShadow.js'
import { sourceColorNode, StyleMaterialCache } from './shared/material.js'
import { hash12, valueNoise2 } from './shared/noise.js'
import { StyleLightRig } from './shared/softLight.js'
import { StyleUniforms } from './shared/uniforms.js'
import { flatNormalWorld, hardMask, hsv2rgb, rgb2hsv, shiftedTone, toLinear, toSrgb, ToneNodeMaterial } from './lowpoly/tone.js'
import type { AnyNode, StyleEnv, StyleFactory } from './types.js'
import type { StyleParamValues } from '../params.js'

type N = AnyNode

export const createPosterStyle: StyleFactory = (ctx) => {
  const u = new StyleUniforms(ctx.def.params, ctx.params)
  const f = (id: string): N => u.float(id)
  const rig = new StyleLightRig(ctx.def.lights ?? [], ctx.params, ctx.quality)
  const background = new StyleBackground()
  const ground = new GroundShadow()
  // Palette swatches: POSTER_PALETTE_SIZE hues × (top, light, dark), linear.
  const swatches = Array.from({ length: POSTER_PALETTE_SIZE }, () => [uniform(new Color()), uniform(new Color()), uniform(new Color())] as N[])
  const writePalette = (id: string) => {
    if (id === 'own') return
    posterPaletteSlots(id).forEach((hue, i) => hue.forEach((hex, j) => (swatches[i]![j]!.value as Color).set(hex)))
  }

  /** [top, light, dark] tones of a linear base colour. */
  const tonesOf = (base: N): [N, N, N] => {
    // Own colours by rule.
    const hsv = rgb2hsv(toSrgb(base))
    const warm = vec3(hsv.x.add(0), hsv.y.mul(0.92), clamp(hsv.z.mul(f('material.topLift')), 0, 1))
    const topOwn = shiftedTone(toLinear(hsv2rgb(warm)), { hueShift: f('material.topWarm'), target: float(55), value: float(1), saturation: float(1) })
    const darkOwn = shiftedTone(base, { hueShift: f('material.shadeHue'), target: f('material.shadeTarget'), value: f('material.shadeValue'), saturation: f('material.shadeSaturation') })
    // Nearest palette hue to the light-side swatch: hue first (weighted by both saturations), then value and
    // saturation, so a pale peach goes to the orange family and a grey to charcoal.
    const hs = rgb2hsv(toSrgb(base))
    let best: N = float(1e9)
    let top: N = swatches[0]![0]
    let light: N = swatches[0]![1]
    let dark: N = swatches[0]![2]
    for (const [t, l, d] of swatches as N[][]) {
      const hp = rgb2hsv(toSrgb(l))
      const hd0 = hs.x.sub(hp.x).abs()
      const hd = min(hd0, float(1).sub(hd0))
      const w = min(hs.y.mul(4), 1).mul(min(hp.y.mul(4), 1))
      const dist = length(vec3(hd.mul(3).mul(w), hs.y.sub(hp.y).mul(0.3), hs.z.sub(hp.z).mul(0.4)))
      const closer = dist.lessThan(best)
      best = select(closer, dist, best)
      top = select(closer, vec3(t), top)
      light = select(closer, vec3(l), light)
      dark = select(closer, vec3(d), dark)
    }
    const own = f('material.palette').lessThan(0.5)
    const key = vec3(u.color('light:key.color') as N).mul(f('light:key.intensity'))
    return [select(own, topOwn, top).mul(key), select(own, base, light).mul(key), select(own, darkOwn, dark)]
  }

  const materials = new StyleMaterialCache((src) => {
    const [top, light, dark] = tonesOf(sourceColorNode(src))
    const n = mix(normalWorld, flatNormalWorld(), f('material.facet')).normalize()
    const ndl = dot(n, ctx.uniforms.lightDir)
    const isTop = step(f('material.topThreshold'), n.y).mul(step(2.5, f('material.tones')))
    const isLight = step(f('material.sideThreshold'), ndl).mul(f('light:key.on'))
    const toneOf = (shadow: N): N => {
      const lit = hardMask(shadow, f('light:key.softness'))
      return mix(dark, mix(light, top, isTop), max(isTop, isLight).mul(lit))
    }
    const m = new ToneNodeMaterial(({ shadow }) => ({ rgb: toneOf(shadow) }))
    m.colorNode = toneOf(float(1))
    m.userData.zeePreset = 'poster'
    return m
  })

  const apply = (params: StyleParamValues, env: StyleEnv) => {
    u.write(params)
    writePalette(String(params['material.palette'] ?? 'gig'))
    rig.update(params)
    background.update(params)
    ground.setMode(env.effective.shadow === 'flat' ? 'flat' : 'none')
    const bg = new Color(String(params['background.color'] ?? '#0a0a0c'))
    const dk = new Color(String(params['background.dark'] ?? '#05050a'))
    const t = bg.lerp(dk, env.effective.shadowStrength)
    ground.setTones([t.r, t.g, t.b], [t.r, t.g, t.b], env.effective.shadowStrength)
  }
  apply(ctx.params, ctx.env)

  return {
    materialFor: (src) => materials.get(src),
    lights: rig.objects,
    ground: ground.object,
    backgroundNode: background.node,
    post: ({ color, depth, frame }) => {
      const scale = frame.pixelScale
      const px = screenCoordinate.xy.div(scale) // output px
      const texel = vec2(1, 1).div(frame.resolution as N)
      // Edge wobble: resample the picture through a smooth 1–2 px displacement field.
      const wob = vec2(valueNoise2(px.div(7)), valueNoise2(px.div(7).add(31.7))).sub(0.5).mul(2).mul(f('post:canvas.wobble')).mul(scale)
      const uv = screenUV.add(wob.mul(texel))
      let c: N = color.sample(uv)
      // Paint bleed: a little of four neighbours at `bleed` px.
      const r = f('post:canvas.bleed').mul(scale)
      const nb = color.sample(uv.add(vec2(r, 0).mul(texel))).add(color.sample(uv.sub(vec2(r, 0).mul(texel)))).add(color.sample(uv.add(vec2(0, r).mul(texel)))).add(color.sample(uv.sub(vec2(0, r).mul(texel))))
      c = mix(c, nb.mul(0.25), clamp(f('post:canvas.bleed'), 0, 1).mul(0.35))
      // Canvas: a plain weave of `spacing` px threads with irregular thread thickness.
      const sp = f('post:canvas.spacing')
      const cell = floor(px.div(sp))
      const tx = sin(px.x.div(sp).mul(Math.PI * 2))
      const ty = sin(px.y.div(sp).mul(Math.PI * 2))
      const over = cell.x.add(cell.y).mod(2) // checkerboard: warp over weft, then weft over warp
      const weave = mix(tx.abs(), ty.abs(), over).sub(0.6).add(hash12(cell).sub(0.5).mul(0.4))
      // Brush: long streaks at 30° (anisotropic value noise).
      const a = 0.52
      const rot = vec2(px.x.mul(cos(float(a))).add(px.y.mul(sin(float(a)))), px.y.mul(cos(float(a))).sub(px.x.mul(sin(float(a)))))
      const bs = f('post:canvas.brushScale')
      const brush = valueNoise2(vec2(rot.x.div(bs.mul(4)), rot.y.div(bs.mul(0.15)))).sub(0.5).mul(2)
      const grain = hash12(floor(px)).sub(0.5).mul(2)
      const tex = weave.mul(f('post:canvas.weave')).add(brush.mul(f('post:canvas.brush'))).add(grain.mul(f('post:canvas.grain')))
      const isBg = step(0.99999, depth.sample(screenUV).x)
      const amount = mix(float(1), f('post:canvas.background'), isBg).mul(float(1).sub(isBg.mul(frame.transparent)))
      // Multiplicative on paint, plus a faint additive lift so the weave shows on a black ground.
      const rgb = c.rgb.mul(tex.mul(amount).add(1)).add(tex.mul(amount).mul(0.035))
      return vec4(max(rgb, vec3(0)), c.a)
    },
    update: (params, _look, env) => apply(params, env),
    setTime: () => {},
    setQuality: (q) => rig.setQuality(q),
    attach: (content) => {
      rig.fit(content)
      ground.setContent(content)
    },
    frame: (fr) => {
      rig.frame(fr)
      ground.setLight(fr.keyDirection)
      ground.update()
    },
    dispose: () => {
      materials.clear()
      rig.dispose()
      ground.dispose()
    },
  }
}

registerStyle('poster', createPosterStyle)
