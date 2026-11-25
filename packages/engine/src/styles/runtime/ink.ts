// `ink`: two-colour technical print. Materials write plates, not colour: r = solid ink (shade side and cast shadows
// from the shadow map, below a light threshold), g = second-tone tint, b = 1 on surfaces. The flat ground shadow is the
// ink plate too. The post stage prints: paper, the ink plate offset from the outline (the Stage draws the outline in
// place afterwards), a lighter fringe plate offset the other way, scan softness, ink speckle and paper grain.
import { clamp, float, fwidth, length, max, mix, screenUV, select, smoothstep, vec2, vec3, vec4 } from 'three/tsl'
import { GroundShadow } from './shared/groundShadow.js'
import { fbm2, hash12, valueNoise2 } from './shared/noise.js'
import { StyleMaterialCache } from './shared/material.js'
import { StyleLightRig } from './shared/softLight.js'
import { StyleUniforms } from './shared/uniforms.js'
import { registerStyle } from './registry.js'
import { inkOpacity, outputPx, printMaterial } from './riso/print.js'
import type { AnyNode, StyleEnv, StyleFactory } from './types.js'
import type { StyleParamValues } from '../params.js'

type N = AnyNode

export const createInkStyle: StyleFactory = (ctx) => {
  const u = new StyleUniforms(ctx.def.params, ctx.params)
  const rig = new StyleLightRig(ctx.def.lights ?? [], ctx.params, ctx.quality)
  const ground = new GroundShadow()
  const col = (id: string): N => (u.color(id) as N).rgb
  const threshold = u.float('material.threshold')
  const softness = u.float('material.softness')
  const band = u.float('material.toneBand')
  const tone = u.float('material.tone')

  const materials = new StyleMaterialCache((src) =>
    printMaterial(
      src,
      (light, _base, alpha) => {
        const w = fwidth(light).mul(0.75).add(softness.mul(0.15)).add(1e-4)
        const lit = smoothstep(threshold.sub(w), threshold.add(w), light)
        const upper = smoothstep(threshold.add(band).sub(w), threshold.add(band).add(w), light)
        return vec4(float(1).sub(lit), lit.mul(float(1).sub(upper)).mul(tone), 1, alpha)
      },
      'ink',
    ),
  )

  const applyGround = (env: StyleEnv) => {
    ground.setMode(env.effective.shadow === 'soft' ? 'flat' : env.effective.shadow)
    const s = env.effective.shadowStrength
    ground.setTones([s, 0, 0], [1, 0, 0], s * 0.7)
  }
  const apply = (values: StyleParamValues, env: StyleEnv) => {
    u.write(values)
    rig.update(values)
    applyGround(env)
  }
  apply(ctx.params, ctx.env)

  const angleDeg = u.float('post:print.angle')
  const misreg = u.float('post:print.misregistration')
  const blur = u.float('post:print.blur')
  const fringeAmount = u.float('post:print.fringe')
  const fringeColor = col('post:print.fringeColor')
  const speckle = u.float('post:paper.speckle')
  const grainAmount = u.float('post:paper.grain')
  const vignette = u.float('post:paper.vignette')
  const density = u.float('material.density')
  const ink = col('material.ink')
  const surfacePaper = col('material.paper')
  const sheetPaper = col('background.color')

  const post = ({ color, frame }: { color: N; frame: typeof ctx.frame }): N => {
    const p = outputPx(frame)
    const texel = vec2(frame.pixelScale).div(frame.resolution)
    const transparent = frame.transparent
    const decode = (uv: N): N => {
      const s = color.sample(uv)
      return vec4(s.rgb.div(mix(float(1), max(s.a, 1e-3), transparent)), s.a)
    }
    const ang = angleDeg.mul(Math.PI / 180)
    const off = vec2(ang.cos(), ang.sin().negate()).mul(misreg)
    const centre = decode(screenUV)
    // Ink plate: offset from the line plate, softened by a 4-tap scan blur.
    const b = blur.mul(0.7)
    const taps = [vec2(1, 1), vec2(-1, 1), vec2(1, -1), vec2(-1, -1)].map((t) => decode(screenUV.add(off.add(t.mul(b)).mul(texel))))
    const plate = taps[0].add(taps[1]).add(taps[2]).add(taps[3]).mul(0.25)
    const fringePlate = decode(screenUV.sub(off.mul(texel)))
    // Solid ink, slightly uneven: a faint low-frequency density swing and rare unprinted specks.
    const swing = fbm2(p.div(6)).sub(0.5).mul(speckle).mul(0.35)
    const specks = select(hash12(p.floor()).lessThan(speckle.mul(0.005)), float(0.6), float(0))
    const k = density.mul(clamp(float(1).sub(swing.abs()).sub(specks), 0, 1))
    const inkCov = inkOpacity(clamp(plate.r, 0, 1).mul(k))
    const toneCov = inkOpacity(clamp(plate.g, 0, 1))
    const fringe = clamp(fringePlate.r.sub(plate.r), 0, 1).mul(fringeAmount)
    const paper = mix(sheetPaper, surfacePaper, clamp(centre.b, 0, 1))
    const white = vec3(1, 1, 1)
    let rgb: N = paper.mul(mix(white, ink, toneCov)).mul(mix(white, fringeColor, fringe)).mul(mix(white, ink, inkCov))
    // Scanned paper: fine grain and a faint warm yellowing toward the corners.
    const grain = fbm2(p.div(1.2)).sub(0.5).mul(2).mul(grainAmount).add(valueNoise2(p.div(40)).sub(0.5).mul(grainAmount).mul(0.35))
    const edge = smoothstep(0.35, 0.95, length(screenUV.sub(0.5)).mul(1.4)).mul(vignette).mul(float(1).sub(transparent))
    rgb = rgb.mul(float(1).sub(grain)).mul(mix(white, vec3(0.93, 0.84, 0.66), edge))
    const alpha = mix(float(1), max(centre.a, max(inkCov, fringe)), transparent)
    return vec4(max(rgb, vec3(0, 0, 0)), alpha)
  }

  return {
    materialFor: (src) => materials.get(src),
    lights: rig.objects,
    ground: ground.object,
    backgroundNode: vec3(0, 0, 0), // no plate: bare paper
    post: (input) => post(input),
    update: (next, _look, env) => apply(next, env),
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

registerStyle('ink', createInkStyle)
