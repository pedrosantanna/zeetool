// `lineart`: isometric line illustration (image 4). Line mode: every surface in one fill colour (white), faces turned
// from the light optionally tinted toward the ink's hue, self shadows (shadow map of the key) and the flat cast shadow
// in a pale tint of the ink, the Stage outline in the ink for every line and a heavier silhouette band drawn in `post`.
// Flat colour mode: each part keeps its colours in two flat tones (shade toward the background hue and dark tone).
import { Color, Group } from 'three'
import { dot, float, fwidth, max, mix, normalWorld, smoothstep, step, texture, uniform, vec3 } from 'three/tsl'
import { hexToLinear } from '../../lighting/illustration.js'
import { inkTint } from '../catalog/lineart.js'
import type { StyleParamValues } from '../params.js'
import { KeyShadowLight, keyLitMaterial } from './illustration/keyLit.js'
import { createSilhouetteUniforms, silhouetteComposite, silhouetteRadius } from './lineart/silhouette.js'
import { GroundShadow } from './shared/groundShadow.js'
import { sourceColorNode, StyleMaterialCache } from './shared/material.js'
import { StyleUniforms } from './shared/uniforms.js'
import { registerStyle } from './registry.js'
import type { AnyNode, StyleEnv, StyleFactory, StyleSource } from './types.js'

type N = AnyNode
type V3 = [number, number, number]

/** CPU tones of the style for one set of parameter values (all linear). */
export function lineartTones(params: StyleParamValues, background: { color: string; dark: string }) {
  const ink = hexToLinear(String(params['outline.color'] ?? '#2B50D8')) as V3
  const bg = hexToLinear(background.color) as V3
  const dark = hexToLinear(background.dark) as V3
  const mx = Math.max(bg[0], bg[1], bg[2], 1e-4)
  const tint = Number(params['material.flatTint'] ?? 0.35)
  const flatShade = Number(params['material.flatShade'] ?? 0.82)
  const ambient = [0, 1, 2].map((i) => 1 + (bg[i]! / mx - 1) * tint) as V3
  const strength = Number(params['shadow.strength'] ?? 0.35)
  const depth = Number(params['shadow.depth'] ?? 0.9)
  const t = inkTint(ink, strength)
  const lineShadow = [0, 1, 2].map((i) => bg[i]! * t[i]!) as V3
  const flatShadow = [0, 1, 2].map((i) => bg[i]! * flatShade * ambient[i]! + (dark[i]! - bg[i]! * flatShade * ambient[i]!) * depth) as V3
  return { ink, inkHue: inkTint(ink, 1), ambient, dark, shadow: params['material.flat'] === true ? flatShadow : lineShadow }
}

export const createLineartStyle: StyleFactory = (ctx) => {
  const u = new StyleUniforms(ctx.def.params, ctx.params)
  const inkHue = uniform(new Color(0, 0, 1))
  const ambient = uniform(new Color(1, 1, 1))
  const dark = uniform(new Color())
  const sil = createSilhouetteUniforms()
  let silWidth = 0

  const root = new Group()
  root.name = '__zee_style_lineart'
  root.userData.zeeHelper = true
  const key = new KeyShadowLight(ctx.quality, root)
  const ground = new GroundShadow()
  root.add(ground.object)

  const shadeFor = (src: StyleSource) => (shadow: N): N => {
    const n = normalWorld.normalize()
    const d = dot(n, ctx.uniforms.lightDir).sub(u.float('material.terminator'))
    const w = max(fwidth(d).mul(0.75), 1e-4)
    const lit = smoothstep(w.negate(), w, d)
    const faceShade = float(1).sub(lit)
    // Self shadow only on faces that face the light (the others are the shade faces already).
    const cast = float(1).sub(shadow).mul(lit).mul(u.float('light:key.shadow'))
    // Line mode: the fill (with a little of the texture), tinted toward the ink's hue in shade and shadow.
    let fill: N = vec3(u.color('material.fill') as N)
    if (src.map) fill = fill.mul(mix(vec3(1, 1, 1), texture(src.map).rgb, u.float('material.mapAmount')))
    const tintAmount = max(faceShade.mul(u.float('material.shadeFaces')), cast.mul(u.float('shadow.strength')))
    const line = fill.mul(mix(vec3(1, 1, 1), vec3(inkHue as N), tintAmount))
    // Flat colour: the part's own colour, two tones.
    const base = sourceColorNode(src)
    const shade = mix(base.mul(u.float('material.flatShade')).mul(ambient), vec3(dark as N), u.float('material.flatDark'))
    const flat = mix(base, shade, max(faceShade, cast))
    return mix(line, flat, step(0.5, u.float('material.flat')))
  }
  const materials = new StyleMaterialCache((src) => {
    const m = keyLitMaterial(sourceColorNode(src), () => key.light, shadeFor(src))
    m.userData.zeePreset = 'lineart'
    return m
  })

  const apply = (params: StyleParamValues, env: StyleEnv) => {
    u.write(params)
    const tones = lineartTones(params, env.background)
    ;(inkHue.value as Color).setRGB(...tones.inkHue)
    ;(ambient.value as Color).setRGB(...tones.ambient)
    ;(dark.value as Color).setRGB(...tones.dark)
    ;(sil.ink.value as Color).setRGB(...tones.ink)
    silWidth = params['outline.on'] === false ? 0 : Number(params['outline.silhouette'] ?? 0)
    key.set(params['light:key.shadow'] !== false, Number(params['light:key.softness'] ?? 0))
    ground.setMode(env.effective.shadow === 'none' ? 'none' : 'flat')
    ground.setTones(tones.shadow, tones.shadow, 1)
  }
  apply(ctx.params, ctx.env)

  return {
    materialFor: (src) => materials.get(src),
    lights: [key.light],
    ground: root,
    post: (input) => silhouetteComposite(input, sil),
    update: (next, _look, env) => apply(next, env),
    setTime: () => {},
    setQuality: (q) => key.setQuality(q),
    attach: (content) => {
      ground.setContent(content)
      key.fit(content)
    },
    frame: (f) => {
      const s = silhouetteRadius(silWidth, f.pixelScale)
      sil.halfWidth.value = s.half
      sil.radius.value = s.radius
      key.aim(f.keyDirection)
      ground.setLight(f.keyDirection)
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

registerStyle('lineart', createLineartStyle)
