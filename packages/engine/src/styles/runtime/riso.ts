// `riso`: risograph print. Materials snap each surface (per texel for maps) to the nearest printable swatch of the
// ink set and add the shade as coverage of the shade ink; they write ink coverage, not colour: r, g, b = inks A, B, C
// and alpha = 1 − ink D (opaque frames). The post stage prints it: per ink a registration offset, a halftone/stipple
// screen anchored to the paper (output px), dot gain, roughness and dropouts; inks multiply on grainy paper with an
// unprinted border. Background and ground shadow are coverage too, so they print with the same screen.
import { Color, Vector3, Vector4 } from 'three'
import { clamp, dot, float, Fn, fwidth, max, min, mix, pow, screenUV, select, smoothstep, uniform, vec2, vec3, vec4 } from 'three/tsl'
import { GroundShadow } from './shared/groundShadow.js'
import { fbm2, hash12, valueNoise2 } from './shared/noise.js'
import { StyleMaterialCache } from './shared/material.js'
import { StyleLightRig } from './shared/softLight.js'
import { StyleUniforms } from './shared/uniforms.js'
import { registerStyle } from './registry.js'
import { inkOpacity, outputPx, printMaterial, spot } from './riso/print.js'
import { risoPalette, SWATCH_COUNT, SWATCH_COVERAGE, type RisoPalette } from './riso/palette.js'
import type { AnyNode, StyleEnv, StyleFactory } from './types.js'
import type { StyleParamValues } from '../params.js'

type N = AnyNode

const ONE_HOT = (i: number) => new Vector4(...[0, 1, 2, 3].map((k) => (k === i ? 1 : 0)) as [number, number, number, number])
/** Per-ink registration directions (unit-ish), so every drum drifts its own way. */
const REG_DIRS: [number, number][] = [[-0.55, 0.35], [0.7, -0.45], [0.25, 0.8], [-0.45, -0.7]]
const SLOTS = ['A', 'B', 'C']

/** Linear sRGB → OKLab in TSL (same constants as `oklab` in palette.ts). */
const oklabNode = (c: N): N => {
  const l = pow(max(dot(c, vec3(0.4122214708, 0.5363325363, 0.0514459929)), 0), 1 / 3)
  const m = pow(max(dot(c, vec3(0.2119034982, 0.6806995451, 0.1073969566)), 0), 1 / 3)
  const s = pow(max(dot(c, vec3(0.0883024619, 0.2817188376, 0.6299787005)), 0), 1 / 3)
  const lms = vec3(l, m, s)
  return vec3(dot(lms, vec3(0.2104542553, 0.793617785, -0.0040720468)), dot(lms, vec3(1.9779984951, -2.428592205, 0.4505937099)), dot(lms, vec3(0.0259040371, 0.7827717662, -0.808675766)))
}

export const createRisoStyle: StyleFactory = (ctx) => {
  const u = new StyleUniforms(ctx.def.params, ctx.params)
  const rig = new StyleLightRig(ctx.def.lights ?? [], ctx.params, ctx.quality)
  const ground = new GroundShadow()
  const f = ctx.frame

  // CPU-derived uniforms (palette): swatch OKLab points, inks, paper, shade inks, background flood coverage.
  const swatchLab = Array.from({ length: SWATCH_COUNT }, () => uniform(new Vector3()))
  const inkColors = [0, 1, 2, 3].map(() => uniform(new Color()))
  const inkOn = [0, 1, 2, 3].map(() => uniform(0))
  const paper = uniform(new Color())
  const shadeVec = uniform(new Vector4())
  const altVec = uniform(new Vector4())
  const flood = uniform(new Vector3())
  let palette: RisoPalette = risoPalette(ctx.params)

  const writePalette = (values: StyleParamValues) => {
    palette = risoPalette(values)
    palette.swatches.forEach((s, i) => swatchLab[i]!.value.fromArray(s.enabled ? s.lab : [1e3, 1e3, 1e3]))
    palette.inks.forEach((c, i) => {
      ;(inkColors[i]!.value as Color).setRGB(c[0], c[1], c[2])
      inkOn[i]!.value = i < palette.count ? 1 : 0
    })
    ;(paper.value as Color).setRGB(...palette.paper)
    shadeVec.value.copy(ONE_HOT(palette.shade))
    altVec.value.copy(ONE_HOT(palette.shadeAlt))
    const fl = SLOTS.indexOf(String(values['background.flood']))
    const density = Number(values['background.floodDensity'])
    flood.value.set(0, 0, 0)
    if (fl >= 0 && fl < palette.count) flood.value.setComponent(fl, density)
  }

  const lightness = u.float('material.lightness')
  const paperBias = u.float('material.paperBias')
  const shadeStart = u.float('material.shadeStart')
  const shadeEnd = u.float('material.shadeEnd')
  const shadeDensity = u.float('material.shadeDensity')

  /** Coverage of inks A–D of the swatch nearest to `base` in OKLab (lightness weighted, paper penalised). */
  const nearestFill = Fn(([base]: [N]) => {
    const lab = oklabNode(base)
    const best = float(1e9).toVar()
    const fill = vec4(0, 0, 0, 0).toVar()
    for (let i = 0; i < SWATCH_COUNT; i++) {
      const d = lab.sub(swatchLab[i]!).mul(vec3(lightness, 1, 1))
      const d2 = i === 0 ? dot(d, d).mul(paperBias) : dot(d, d)
      const closer = d2.lessThan(best)
      best.assign(select(closer, d2, best))
      fill.assign(select(closer, vec4(...SWATCH_COVERAGE[i]!), fill))
    }
    return fill
  }) as unknown as (base: N) => N

  const materials = new StyleMaterialCache((src) =>
    printMaterial(
      src,
      (light, base, alpha) => {
        const transparent = f.transparent
        const fill = nearestFill(base)
        // Shade: darkness → coverage of the shade ink (or the alternate ink where the fill already is the shade ink).
        const dark = clamp(float(1).sub(light), 0, 1)
        const shade = smoothstep(shadeStart, max(shadeEnd, shadeStart.add(0.01)), dark).mul(shadeDensity)
        const target = select(dot(fill, shadeVec).greaterThan(0.75), altVec, shadeVec)
        const cov: N = clamp(fill.add(target.mul(shade)), 0, 1)
        // Opaque frames: alpha carries ink D; transparent frames: alpha is the object's alpha (ink D dropped).
        return vec4(cov.xyz, mix(float(1).sub(cov.w), alpha, transparent))
      },
      'riso',
    ),
  )

  const applyGround = (values: StyleParamValues, env: StyleEnv) => {
    ground.setMode(env.effective.shadow === 'soft' ? 'flat' : env.effective.shadow)
    const k = SLOTS.indexOf(String(values['shadow.ink']))
    const s = env.effective.shadowStrength
    const tone: [number, number, number] = [flood.value.x, flood.value.y, flood.value.z]
    if (k >= 0) tone[k] = Math.min(1, tone[k]! + s)
    const contact: [number, number, number] = [0, 0, 0]
    if (k >= 0) contact[k] = 1
    ground.setTones(tone, contact, s * 0.7)
  }
  const apply = (values: StyleParamValues, env: StyleEnv) => {
    u.write(values)
    rig.update(values)
    writePalette(values)
    applyGround(values, env)
  }
  apply(ctx.params, ctx.env)

  const misreg = u.float('post:print.misregistration')
  const wobble = u.float('post:print.wobble')
  const rough = u.float('post:print.roughness')
  const dropout = u.float('post:print.dropout')
  const pattern = u.float('post:screen.pattern')
  const grainMix = u.float('post:screen.grain')
  const cell = u.float('post:screen.dotSize')
  const screenAngle = u.float('post:screen.angle')
  const gain = u.float('post:screen.dotGain')
  const grainSize = u.float('post:screen.grainSize')
  const opacity = u.float('material.opacity')
  const border = u.float('background.border')
  const deckleAmount = u.float('background.deckle')
  const fibreAmount = u.float('background.fibre')
  const mottleAmount = u.float('background.mottle')

  const post = ({ color, frame }: { color: N; frame: typeof f }): N => {
    const p = outputPx(frame)
    const res = frame.resolution.div(frame.pixelScale)
    const texel = vec2(frame.pixelScale).div(frame.resolution)
    const transparent = frame.transparent
    const centre = color.sample(screenUV)
    const grain = select(pattern.lessThan(0.5), float(0), select(pattern.lessThan(1.5), float(1), grainMix))
    const baseAngle = screenAngle.mul(Math.PI / 180)
    // Unprinted border with a deckled edge (opaque frames only).
    const margin = border.mul(0.01).mul(min(res.x, res.y))
    const edge = min(min(p.x, p.y), min(res.x.sub(p.x), res.y.sub(p.y)))
    const deckle = valueNoise2(p.div(7)).sub(0.5).mul(deckleAmount).mul(min(margin, 40)).mul(0.5)
    const inside = mix(smoothstep(margin.add(deckle).sub(0.5), margin.add(deckle).add(0.5), edge), float(1), transparent)
    const mottle = fbm2(p.div(90)).sub(0.5).mul(2)

    let rgb: N = (paper as N).rgb
    let union: N = float(1)
    for (let i = 0; i < 4; i++) {
      const [dx, dy] = REG_DIRS[i]!
      const w = vec2(valueNoise2(p.div(260).add(i * 7.3)), valueNoise2(p.div(260).add(i * 7.3 + 3.1))).sub(0.5).mul(2).mul(wobble)
      const off = vec2(dx, dy).mul(misreg).add(w)
      const s = color.sample(screenUV.add(off.mul(texel)))
      const a = max(s.a, 1e-3)
      const enc = s.rgb.div(mix(float(1), a, transparent))
      const raw = i < 3 ? enc.element(i) : float(1).sub(s.a).mul(float(1).sub(transparent))
      const covIn = clamp(raw, 0, 1)
      // Dot gain and ink roughness (only inside tones, so paper stays clean and solids stay solid).
      const mid = covIn.mul(float(1).sub(covIn))
      const n = valueNoise2(p.div(2.5).add(i * 19.7)).sub(0.5)
      const cov = covIn.add(gain.mul(mid)).add(n.mul(rough).mul(mid).mul(1.6)).mul(1.12).sub(0.06)
      // Screen: rotated cosine dots, broken up by stipple grain; ink where coverage exceeds the threshold.
      const sp = spot(p, cell, baseAngle.add((i * 30 * Math.PI) / 180))
      const h = hash12(p.div(grainSize).floor().add(i * 41.0))
      const t = mix(float(1).sub(sp), h, grain)
      const aa = min(fwidth(sp).mul(float(1).sub(grain)).mul(0.6).add(0.015), 0.05)
      const drop = smoothstep(dropout.mul(0.9), dropout, hash12(p.div(1.5).floor().add(i * 13.0 + 101)))
      const ink = smoothstep(t.sub(aa), t.add(aa), cov).mul(drop).mul(inside).mul(inkOn[i]!)
      const k = inkOpacity(ink.mul(opacity).mul(float(1).sub(mottle.mul(0.12).mul(rough))))
      rgb = rgb.mul(mix(vec3(1, 1, 1), (inkColors[i] as N).rgb, k))
      union = union.mul(float(1).sub(ink))
    }
    // Paper: fibre grain and large mottling multiply everything (ink sits in the paper).
    const fibre = fbm2(p.div(1.3)).sub(0.5).mul(2).mul(fibreAmount)
    const blotch = mottle.mul(mottleAmount)
    rgb = rgb.mul(float(1).sub(fibre).sub(blotch))
    const alpha = mix(float(1), max(centre.a, float(1).sub(union)), transparent)
    return vec4(max(rgb, vec3(0, 0, 0)), alpha)
  }

  return {
    materialFor: (src) => materials.get(src),
    lights: rig.objects,
    ground: ground.object,
    // The background prints too: it is the flood ink's coverage (zero = bare paper).
    backgroundNode: vec3(flood),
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

registerStyle('riso', createRisoStyle)
