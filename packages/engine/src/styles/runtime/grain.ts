// `grain`: grainy gradient poster (image 5). Smooth two-tone gradient shading (lit side tinted by the key, shade darker,
// more saturated and pushed toward the warm bounce) whose terminator is dithered with screen-space noise, self shadows
// and a long hard cast shadow from a low key (shadow map, caught on the ground), a radial background with a big disc,
// and a post stage that adds grain weighted to the shade, stipple, colour grain, lifted blacks and a vignette. The
// grain is a pure function of the frame index (`grainSeed`), so viewport, renders and every export frame agree.
import { Color, Group } from 'three'
import {
  clamp,
  dot,
  float,
  floor,
  fwidth,
  length,
  max,
  mix,
  normalWorld,
  positionWorld,
  pow,
  screenCoordinate,
  screenSize,
  screenUV,
  select,
  smoothstep,
  step,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl'
import { grainSeed } from '../catalog/grain.js'
import { hexToLinear } from '../../lighting/illustration.js'
import type { StyleParamValues } from '../params.js'
import { KeyShadowLight, keyLitMaterial } from './illustration/keyLit.js'
import { GroundShadow } from './shared/groundShadow.js'
import { sourceColorNode, StyleMaterialCache } from './shared/material.js'
import { hash12 } from './shared/noise.js'
import { StyleUniforms } from './shared/uniforms.js'
import { registerStyle } from './registry.js'
import type { AnyNode, StyleEnv, StyleFactory } from './types.js'

type N = AnyNode
type V3 = [number, number, number]

const LUMA = vec3(0.2126, 0.7152, 0.0722)

/** Grain cell of the current fragment: `size` output px wide (device px × pixel scale), offset per seed. */
function grainCell(size: N, pixelScale: N, seed: N, salt: number): N {
  return floor(screenCoordinate.xy.div(max(size.mul(pixelScale), 1))).add(vec2(seed.mul(37.13).add(salt * 11.7), seed.mul(-19.71).add(salt * 5.3)))
}

/** Linear colour of the flat (opaque) cast shadow: the background pulled toward the shadow colour by the strength. */
export function grainFlatShadow(background: string, shadow: string, strength: number): V3 {
  const b = hexToLinear(background)
  const s = hexToLinear(shadow)
  const t = Math.min(1, Math.max(0, strength))
  return [0, 1, 2].map((i) => b[i]! + (s[i]! - b[i]!) * t) as V3
}

export const createGrainStyle: StyleFactory = (ctx) => {
  const u = new StyleUniforms(ctx.def.params, ctx.params)
  const f = (id: string): N => u.float(id)
  const c = (id: string): N => vec3(u.color(id) as N)
  const seed = uniform(0)
  const minY = uniform(0)
  const spanY = uniform(1)
  let params = ctx.params

  const root = new Group()
  root.name = '__zee_style_grain'
  root.userData.zeeHelper = true
  const key = new KeyShadowLight(ctx.quality, root)
  const ground = new GroundShadow()
  root.add(ground.object)

  // --- material -----------------------------------------------------------------------------
  const materials = new StyleMaterialCache((src) => {
    const base = sourceColorNode(src)
    const m = keyLitMaterial(base, () => key.light, (shadow: N) => {
      const n = normalWorld.normalize()
      const ndl = dot(n, ctx.uniforms.lightDir)
      const noise = hash12(grainCell(f('post:grain.size'), ctx.frame.pixelScale, seed, 1)).sub(0.5)
      const soft = f('material.softness')
      const d = ndl.add(noise.mul(f('material.dither')).mul(soft)).sub(f('material.bias'))
      const w = max(soft.mul(0.5), fwidth(ndl))
      const lit = smoothstep(w.negate(), w, d).mul(mix(float(1), shadow, f('light:key.shadow')))
      // Lit side: the base tinted by the key colour (normalised so the brightest channel stays 1).
      const keyC = c('light:key.color')
      const keyTint = keyC.div(max(max(keyC.x, keyC.y), max(keyC.z, 1e-4)))
      const litCol = base.mul(keyTint)
      // Shade: darker, toward the bounce hue, more saturated.
      const bounce = c('light:ambient.color')
      const bounceHue = bounce.div(max(max(bounce.x, bounce.y), max(bounce.z, 1e-4)))
      const shadeRaw = base.mul(f('material.shade')).mul(mix(vec3(1, 1, 1), bounceHue, f('light:ambient.intensity')))
      const grey = vec3(dot(shadeRaw, LUMA))
      const shadeCol = max(mix(grey, shadeRaw, f('material.saturation').add(1)), vec3(0, 0, 0))
      // Vertical gradient: the lower part of the content a little darker.
      const h = clamp(positionWorld.y.sub(minY).div(spanY), 0, 1)
      const height = mix(float(1).sub(f('material.height')), float(1), smoothstep(0, 0.6, h))
      return mix(shadeCol, litCol, lit).mul(height)
    })
    m.userData.zeePreset = 'grain'
    return m
  })

  // --- background ---------------------------------------------------------------------------
  const backgroundNode: N = (() => {
    const aspect = screenSize.x.div(screenSize.y)
    const uv = screenUV
    const radial = clamp(length(uv.sub(0.5).mul(vec2(aspect, 1))).div(0.75), 0, 1)
    const t = select(f('background.kind').greaterThan(0.5), radial, float(0))
    const bg = mix(c('background.color'), c('background.color2'), t)
    const centre = vec2(f('background.circleX'), f('background.circleY'))
    const p = uv.sub(centre).mul(vec2(aspect, 1))
    const r = f('background.circleSize').mul(0.5)
    const dist = length(p)
    const aa = max(fwidth(dist), 1e-4)
    const inside = float(1).sub(smoothstep(r.sub(aa), r.add(aa), dist)).mul(f('background.circle'))
    // Disc gradient: darker toward its lower left (screenUV y grows downward).
    const g = clamp(dot(p.div(max(r, 1e-4)), vec2(-0.7071, 0.7071)).mul(0.5).add(0.5), 0, 1)
    const disc = c('background.circleColor').mul(float(1).sub(f('background.circleShade').mul(g)))
    return mix(bg, disc, inside)
  })()

  const apply = (next: StyleParamValues, env: StyleEnv) => {
    params = next
    u.write(next)
    key.set(next['light:key.shadow'] !== false || env.effective.shadow === 'soft', Number(next['light:key.softness'] ?? 0.1))
    ground.setMode(env.effective.shadow)
    const shadowColor = String(next['shadow.color'] ?? '#4A0610')
    const bg = String(next['background.color'] ?? env.background.color)
    ground.setTones(grainFlatShadow(bg, shadowColor, env.effective.shadowStrength), hexToLinear(shadowColor) as V3, env.effective.shadowStrength)
    seed.value = grainSeed(ctxTime, Number(next['post:grain.fps'] ?? 12), next['post:grain.animated'] === true)
  }
  let ctxTime = 0
  apply(ctx.params, ctx.env)

  return {
    materialFor: (src) => materials.get(src),
    lights: [key.light],
    ground: root,
    backgroundNode,
    post: ({ color, frame }) => {
      const rgb: N = color.rgb
      const a: N = color.a
      const amount = f('post:grain.amount')
      const luma = pow(clamp(dot(rgb, LUMA), 0, 1), float(1 / 2.2))
      const mask = pow(float(1).sub(luma), float(1.5))
      const weight = mix(float(1), mask, f('post:grain.shadowBias'))
      const size = f('post:grain.size')
      const n0 = hash12(grainCell(size, frame.pixelScale, seed, 2))
      const n1 = hash12(grainCell(size, frame.pixelScale, seed, 3))
      const n2 = hash12(grainCell(size, frame.pixelScale, seed, 4))
      const mono = vec3(n0, n0, n0)
      const chroma = mix(mono, vec3(n0, n1, n2), f('post:grain.chroma'))
      let out: N = mix(rgb, rgb.mul(chroma.mul(0.7).add(0.65)), amount.mul(weight))
      // Stipple: sparse dark specks, denser in the shade.
      const speck = step(float(1).sub(f('post:grain.stipple').mul(mask).mul(0.25)), hash12(grainCell(size, frame.pixelScale, seed, 5)))
      out = out.mul(float(1).sub(speck.mul(0.45).mul(amount)))
      // Grade: lifted blacks toward the lift colour, then a vignette.
      const lift = f('post:grade.lift')
      out = out.mul(float(1).sub(lift)).add(c('post:grade.liftColor').mul(lift).add(lift.mul(0.02)))
      const v = length(screenUV.sub(0.5).mul(1.414))
      out = out.mul(float(1).sub(f('post:grade.vignette').mul(smoothstep(0.35, 1.0, v))))
      // Transparent renders: effects only where there is content.
      const keep = mix(float(1), a, frame.transparent)
      return vec4(mix(rgb, out, keep), a)
    },
    update: (next, _look, env) => apply(next, env),
    setTime: (t) => {
      ctxTime = t
      seed.value = grainSeed(t, Number(params['post:grain.fps'] ?? 12), params['post:grain.animated'] === true)
    },
    setQuality: (q) => key.setQuality(q),
    attach: (content) => {
      ground.setContent(content)
      key.fit(content)
      if (!content.bounds.isEmpty()) {
        minY.value = content.bounds.min.y
        spanY.value = Math.max(content.bounds.max.y - content.bounds.min.y, 1e-3)
      }
    },
    frame: (fr) => {
      if (fr.time !== ctxTime) {
        ctxTime = fr.time
        seed.value = grainSeed(fr.time, Number(params['post:grain.fps'] ?? 12), params['post:grain.animated'] === true)
      }
      key.aim(fr.keyDirection)
      ground.setLight(fr.keyDirection)
      ground.update()
    },
    dispose: () => {
      materials.clear()
      ground.dispose()
      key.dispose()
      root.removeFromParent()
    },
  }
}

registerStyle('grain', createGrainStyle)
