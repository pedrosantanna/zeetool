// `sketch`: one-ink construction sketch (S07; S12 through the `layout` preset). Four layers of one ink on paper:
// 1. paper (the background node, also the lit tone);
// 2. tint fills picked by face orientation to the key light (keyLitMaterial: score = N·L − sky × up-facing, two
//    thresholds give paper / light tint / mid tint, a dark source sits `albedo` steps darker, a texture adds a
//    continuous tint), mixed in sRGB like a marker wash and handed to the shader as linear uniforms;
// 3. flat cast shadows in the shadow tint: on the ground (GroundShadow flat) and on the objects (the key's shadow map);
// 4. the line in the ink: a heavy silhouette and thinner inner lines in `post` (sketch/lines.ts, wobbly, the fills
//    misregistered under them) and hairline construction lines that overshoot their corners, built in `attach` from
//    each mesh's straight feature edges as ribbons under the mesh that follow skinning (sketch/layer.ts).
import { Color, Group, Vector2 } from 'three'
import { clamp, dot, float, fwidth, max, min, mix, normalWorld, smoothstep, sqrt, step, uniform, vec3 } from 'three/tsl'
import type { StyleParamValues } from '../params.js'
import { KeyShadowLight, keyLitMaterial } from './illustration/keyLit.js'
import { registerStyle } from './registry.js'
import { StyleBackground } from './shared/background.js'
import { StyleFloor } from './shared/floor.js'
import { GroundShadow } from './shared/groundShadow.js'
import { sourceColorNode, StyleMaterialCache } from './shared/material.js'
import { StyleUniforms } from './shared/uniforms.js'
import { ConstructionLayers, constructionMaterial } from './sketch/layer.js'
import { createSketchLineUniforms, sketchLineRadius, sketchLines } from './sketch/lines.js'
import { sketchTones } from './sketch/tones.js'
import type { AnyNode, StyleContent, StyleEnv, StyleFactory, StyleSource } from './types.js'

type N = AnyNode

export const createSketchStyle: StyleFactory = (ctx) => {
  const u = new StyleUniforms(ctx.def.params, ctx.params)
  const f = (id: string): N => u.float(id)
  const ladder = [0, 1, 2, 3].map(() => uniform(new Color(1, 1, 1)))
  const shadowTone = uniform(new Color(0.5, 0.5, 0.5))

  const root = new Group()
  root.name = '__zee_style_sketch'
  root.userData.zeeHelper = true
  const key = new KeyShadowLight(ctx.quality, root)
  const ground = new GroundShadow()
  root.add(ground.object)
  const background = new StyleBackground()
  const floor = new StyleFloor(background.node)
  root.add(floor.object)

  // Tint fills.
  const compose = (src: StyleSource) => (shadow: N): N => {
    const n = normalWorld.normalize()
    const ndl = dot(n, ctx.uniforms.lightDir)
    const score = ndl.sub(f('material.sky').mul(max(n.y, 0)))
    const w = max(fwidth(score).mul(0.75), 1e-4)
    let idx: N = smoothstep(w.negate(), w, f('material.lit').sub(score)).add(smoothstep(w.negate(), w, f('material.shade').sub(score)))
    const base = sourceColorNode(src)
    const lightness = sqrt(max(dot(base, vec3(0.2126, 0.7152, 0.0722)), 0))
    const wa = max(fwidth(lightness), 0.01)
    const dark = float(1).sub(smoothstep(f('material.albedoThreshold').sub(wa), f('material.albedoThreshold').add(wa), lightness))
    idx = clamp(idx.add(dark.mul(f('material.albedo'))).add(float(1).sub(clamp(lightness, 0, 1)).mul(f('material.texture'))), 0, 3)
    const t0 = vec3(ladder[0] as N)
    const tone = mix(mix(mix(t0, vec3(ladder[1] as N), clamp(idx, 0, 1)), vec3(ladder[2] as N), clamp(idx.sub(1), 0, 1)), vec3(ladder[3] as N), clamp(idx.sub(2), 0, 1))
    // Self shadows: faces toward the light that the key's shadow map darkens take the shadow tint (never lighter).
    const cast = float(1).sub(shadow).mul(step(0.05, ndl)).mul(f('light:key.shadow'))
    return mix(tone, min(tone, vec3(shadowTone as N)), cast)
  }
  const materials = new StyleMaterialCache((src) => {
    const m = keyLitMaterial(sourceColorNode(src), () => key.light, compose(src))
    m.userData.zeePreset = 'sketch'
    return m
  })

  // Construction lines.
  const layerMaterial = constructionMaterial(
    {
      ink: u.color('material.ink'),
      amount: f('post:construction.amount'),
      overshoot: f('post:construction.overshoot'),
      width: f('post:construction.width'),
      opacity: f('post:construction.opacity'),
      guides: f('post:construction.guides'),
      centres: f('post:construction.centres'),
      guideLength: f('post:construction.guideLength'),
      guideOpacity: f('post:construction.guideOpacity'),
      jitter: f('post:construction.jitter'),
      taper: f('post:construction.taper'),
      seed: f('post:construction.seed'),
    },
    ctx.frame,
  )
  const layers = new ConstructionLayers(layerMaterial)
  let content: StyleContent | null = null

  // Screen-space lines.
  const lu = createSketchLineUniforms()
  let silPx = 5
  let innerPx = 2.2

  const apply = (params: StyleParamValues, env: StyleEnv) => {
    u.write(params)
    const tones = sketchTones(params, env.background.color)
    tones.ladder.forEach((c, i) => (ladder[i]!.value as Color).setRGB(...c))
    ;(shadowTone.value as Color).setRGB(...tones.shadow)
    ;(lu.ink.value as Color).setRGB(...tones.ink)
    background.set({ kind: 'solid', color: env.background.color, color2: env.background.color })
    floor.update(params)
    key.set(params['light:key.shadow'] !== false, Number(params['light:key.softness'] ?? 0))
    ground.setMode(env.effective.shadow === 'none' ? 'none' : 'flat')
    ground.setTones(tones.shadow, tones.shadow, 1)
    silPx = Number(params['post:line.silhouette'] ?? 5)
    innerPx = Number(params['post:line.inner'] ?? 2.2)
    lu.creaseCos.value = Math.cos((Number(params['post:line.crease'] ?? 35) * Math.PI) / 180)
    lu.depth.value = params['post:line.depth'] === false ? 0 : 1
    lu.pressure.value = Number(params['post:line.pressure'] ?? 0.3)
    lu.wobble.value = Number(params['post:line.wobble'] ?? 0.9)
    lu.wobbleScale.value = Number(params['post:line.wobbleScale'] ?? 70)
    const off = Number(params['post:print.offset'] ?? 1.5)
    const ang = (Number(params['post:print.angle'] ?? -35) * Math.PI) / 180
    ;(lu.offset.value as Vector2).set(Math.cos(ang) * off, Math.sin(ang) * off)
    lu.drift.value = Number(params['post:print.drift'] ?? 1.5)
    lu.restroke.value = Number(params['post:line.restroke'] ?? 0.4)
    lu.restrokeOffset.value = Number(params['post:line.restrokeOffset'] ?? 2.5)
    if (layers.setGeometry(Number(params['post:construction.crease'] ?? 50), Number(params['post:construction.minLength'] ?? 0.1))) layers.build(content)
  }
  apply(ctx.params, ctx.env)

  return {
    materialFor: (src) => materials.get(src),
    lights: [key.light],
    ground: root,
    backgroundNode: background.node,
    environment: () => null,
    post: (input) => sketchLines(input, lu),
    update: (next, _look, env) => apply(next, env),
    setTime: () => {},
    setQuality: (q) => key.setQuality(q),
    attach: (next) => {
      content = next
      ground.setContent(next)
      floor.setContent(next)
      key.fit(next)
      layers.build(next)
    },
    frame: (fr) => {
      const r = sketchLineRadius(silPx, innerPx, fr.pixelScale)
      lu.silHalf.value = r.sil
      lu.innerHalf.value = r.inner
      lu.radius.value = r.radius
      key.aim(fr.keyDirection)
      ground.setLight(fr.keyDirection)
      ground.update()
    },
    dispose: () => {
      layers.clear()
      content = null
      materials.clear()
      layerMaterial.dispose()
      ground.dispose()
      floor.dispose()
      key.dispose()
      root.removeFromParent()
    },
  }
}

registerStyle('sketch', createSketchStyle)
