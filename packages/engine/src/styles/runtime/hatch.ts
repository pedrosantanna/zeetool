// `hatch`: engraved comic. Materials (lit by the rig: key with shadow map + ambient) print flat two-tone fills tinted by
// the paper and draw the shade as hatch layers (single, cross, third) whose weight grows with darkness, plus optional
// halftone dots in the mid-tones. A transparent ground plane reads the key's shadow map and hatches the cast shadow
// with the same lines. The Stage draws the bold outline; the post stage adds paper grain and a vignette.
import { Color, Mesh, PlaneGeometry, Sphere } from 'three'
import { clamp, float, fwidth, length, luminance, max, mix, output, screenUV, smoothstep, vec3, vec4 } from 'three/tsl'
import { ShadowNodeMaterial } from 'three/webgpu'
import { GroundShadow } from './shared/groundShadow.js'
import { fbm2, valueNoise2 } from './shared/noise.js'
import { StyleMaterialCache } from './shared/material.js'
import { StyleLightRig } from './shared/softLight.js'
import { StyleUniforms } from './shared/uniforms.js'
import { registerStyle } from './registry.js'
import { outputPx, printMaterial, spot } from './riso/print.js'
import { hatchLayer, type HatchInputs } from './hatch/lines.js'
import type { AnyNode, StyleEnv, StyleFactory } from './types.js'
import type { StyleParamValues } from '../params.js'

type N = AnyNode

export const createHatchStyle: StyleFactory = (ctx) => {
  const u = new StyleUniforms(ctx.def.params, ctx.params)
  const rig = new StyleLightRig(ctx.def.lights ?? [], ctx.params, ctx.quality)
  const ground = new GroundShadow()
  const f = ctx.frame
  const col = (id: string): N => (u.color(id) as N).rgb
  const ink = col('material.ink')
  const start = u.float('material.start')
  const cross = u.float('material.cross')
  const third = u.float('material.third')

  const hatchIn: HatchInputs = {
    p: outputPx(f),
    pixelScale: f.pixelScale,
    surface: float(1).sub(u.float('material.direction')), // option 0 = surface, 1 = screen
    angle: u.float('material.angle').mul(-Math.PI / 180),
    spacing: u.float('material.spacing'),
    weight: u.float('material.weight'),
    variation: u.float('material.variation'),
  }
  const halftone = u.float('material.halftone')
  const dotSize = u.float('material.dotSize')
  const fillThreshold = u.float('material.fillThreshold')
  const fillShade = u.float('material.fillShade')
  const saturation = u.float('material.saturation')
  const paperTint = u.float('material.paperTint')
  const paperColor = col('background.color')
  const shadowStrength = u.float('shadow.strength')
  /** Hatch + halftone ink coverage for a darkness. */
  const inkCoverage = (dark: N): N => {
    const h = hatchIn
    const hatch = max(max(hatchLayer(h, 0, dark, start), hatchLayer(h, 1, dark, cross)), hatchLayer(h, 2, dark, third))
    const c = halftone.mul(smoothstep(start.sub(0.15), start.add(0.05), dark))
    const sp = spot(h.p, dotSize, float(Math.PI / 4))
    const aa = fwidth(sp).mul(0.6).add(0.01)
    const t = float(1).sub(sp)
    const dots = smoothstep(t.sub(aa), t.add(aa), c.mul(1.12).sub(0.06))
    return max(hatch, dots)
  }

  const materials = new StyleMaterialCache((src) =>
    printMaterial(
      src,
      (light, base, alpha) => {
        const dark = clamp(float(1).sub(light), 0, 1)
        const ft = fillThreshold
        const w = fwidth(dark).mul(0.75).add(1e-4)
        const shaded = smoothstep(ft.sub(w), ft.add(w), dark)
        const vivid = max(mix(vec3(luminance(base)), base, saturation), vec3(0, 0, 0))
        const fill = mix(vivid, vivid.mul(fillShade), shaded).mul(mix(vec3(1, 1, 1), paperColor, paperTint))
        return vec4(mix(fill, ink, inkCoverage(dark)), alpha)
      },
      'hatch',
    ),
  )

  // Hatched cast shadow: a transparent catcher plane reading the shadow map (output.a = shadow darkness).
  const shadowMaterial = new ShadowNodeMaterial({ color: new Color(0x000000), opacity: 1 })
  const shadowDark = output.a.mul(shadowStrength)
  shadowMaterial.outputNode = vec4(ink, inkCoverage(shadowDark).mul(smoothstep(0.02, 0.1, shadowDark)))
  const plane = new Mesh(new PlaneGeometry(1, 1), shadowMaterial)
  plane.name = '__zee_hatch_shadow'
  plane.rotation.x = -Math.PI / 2
  plane.receiveShadow = true
  plane.castShadow = false
  plane.userData.zeeHelper = true
  plane.userData.noShadow = true
  plane.raycast = () => {}
  ground.object.add(plane)

  let params = ctx.params
  const applyGround = (env: StyleEnv) => {
    const mode = env.effective.shadow
    ground.setMode(mode === 'soft' ? 'none' : mode)
    plane.visible = mode === 'soft'
    const c = new Color(String(params['material.ink'] ?? '#111111'))
    ground.setTones([c.r, c.g, c.b], [c.r, c.g, c.b], env.effective.shadowStrength)
  }
  const apply = (values: StyleParamValues, env: StyleEnv) => {
    u.write(values)
    rig.update(values)
    params = values
    applyGround(env)
  }
  apply(ctx.params, ctx.env)

  const paperOn = u.float('post:paper.on')
  const grainAmount = u.float('post:paper.grain')
  const vignette = u.float('post:paper.vignette')
  const post = ({ color, frame }: { color: N; frame: typeof f }): N => {
    const p = outputPx(frame)
    const c = color.sample(screenUV)
    const grain = fbm2(p.div(1.3)).sub(0.5).mul(2).mul(grainAmount).add(valueNoise2(p.div(45)).sub(0.5).mul(grainAmount).mul(0.4))
    const vig = smoothstep(0.3, 0.95, length(screenUV.sub(0.5)).mul(1.4)).mul(vignette).mul(float(1).sub(frame.transparent))
    return vec4(c.rgb.mul(float(1).sub(grain.add(vig).mul(paperOn))), c.a)
  }

  return {
    materialFor: (src) => materials.get(src),
    lights: rig.objects,
    ground: ground.object,
    backgroundNode: col('background.color'),
    post: (input) => post(input),
    update: (next, _look, env) => apply(next, env),
    setTime: () => {},
    setQuality: (q) => rig.setQuality(q),
    attach: (content) => {
      rig.fit(content)
      ground.setContent(content)
      const sphere = content.bounds.isEmpty() ? new Sphere() : content.bounds.getBoundingSphere(new Sphere())
      const size = Math.max(sphere.radius, 0.5) * 8
      plane.scale.set(size, size, 1)
      plane.position.set(sphere.center.x, content.groundY + 0.002, sphere.center.z)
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
      plane.geometry.dispose()
      shadowMaterial.dispose()
    },
  }
}

registerStyle('hatch', createHatchStyle)
