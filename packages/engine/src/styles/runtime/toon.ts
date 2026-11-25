// `toon`: cel shading on every mesh's own colours (and maps). Unlit node materials read the key direction (the Stage's
// look light, driven by `light:key.*`) and a camera-relative rim direction from uniforms: half-Lambert diffuse cut
// into flat bands with an anti-aliased edge, a tinted shade, a hard specular spot and a rim. The key light of the
// rig only casts the shadow-map shadow for `shadow.type = soft`; the Stage draws the ink outline from `outline.*`.
import { Color, Vector3 } from 'three'
import { cameraPosition, clamp, dot, float, floor, fract, fwidth, luminance, max, mix, normalWorld, normalize, positionWorld, smoothstep, uniform, vec3, vec4 } from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import { directionFromAngles } from '../../lighting/illustration.js'
import { lightState } from '../params.js'
import { GroundShadow } from './shared/groundShadow.js'
import { sourceAlphaNode, sourceColorNode, StyleMaterialCache } from './shared/material.js'
import { StyleBackground } from './shared/background.js'
import { StyleLightRig } from './shared/softLight.js'
import { StyleUniforms } from './shared/uniforms.js'
import { registerStyle } from './registry.js'
import type { AnyNode, StyleEnv, StyleFactory } from './types.js'
import type { StyleLightSpec, StyleParamValues } from '../params.js'

type N = AnyNode

/** Saturation around the luminance (1 = unchanged). */
const saturate = (c: N, s: N): N => mix(vec3(luminance(c)), c, s).max(0)

/** Banded 0..1 level of a 0..1 value: `bands` flat tones, edges anti-aliased and widened by `softness`. */
export function toonBands(d: N, bands: N, softness: N): N {
  const steps = max(bands.sub(1), 1)
  const x = d.mul(steps)
  const h = max(softness.mul(0.5), fwidth(x).mul(0.75)).min(0.5)
  const q = floor(x).add(smoothstep(float(0.5).sub(h), float(0.5).add(h), fract(x)))
  return clamp(q.div(steps), 0, 1)
}

/** Rim light direction (world, toward the light) for the current camera azimuth. */
export function rimDirection(spec: StyleLightSpec, values: StyleParamValues, cameraAzimuth: number): [number, number, number] {
  const s = lightState(spec, values)
  const az = s.follow ? s.azimuth + (cameraAzimuth - 45) : s.azimuth
  return directionFromAngles(az, s.elevation)
}

export const createToonStyle: StyleFactory = (ctx) => {
  const u = new StyleUniforms(ctx.def.params, ctx.params)
  const f = (id: string): N => u.float(id)
  const c = (id: string): N => u.color(id)
  const rimDir: N = uniform(new Vector3(0, 0.4, -1).normalize())
  const rig = new StyleLightRig(ctx.def.lights ?? [], ctx.params, ctx.quality)
  const ground = new GroundShadow()
  const background = new StyleBackground()
  const look = ctx.uniforms
  let params = ctx.params
  let cameraAzimuth = 45
  const rimSpec = ctx.def.lights?.find((l) => l.id === 'rim') ?? { id: 'rim', label: 'Rim', kind: 'directional' as const, color: '#ffffff', intensity: 1, azimuth: -150, elevation: 25, follow: true }

  const materials = new StyleMaterialCache((src) => {
    const base: N = sourceColorNode(src)
    const n = normalize(normalWorld)
    const v = normalize(cameraPosition.sub(positionWorld))
    const l = look.lightDir
    const keyOn = f('light:key.on')
    const keyI = f('light:key.intensity')
    const wrap = f('material.wrap')
    const ndl = dot(n, l)
    const d = clamp(ndl.add(wrap).div(wrap.add(1)).sub(f('material.threshold')).add(0.5), 0, 1)
    const level = toonBands(d, f('material.bands'), f('material.softness')).mul(keyOn)
    // Shade: a multiply by the tint (not just darker), a little richer; lit: the base under the key colour.
    const shadeTone = saturate(base.mul(mix(vec3(1, 1, 1), c('material.shadeColor'), f('material.shade'))), f('material.saturation'))
    const midTone = saturate(base.mul(mix(vec3(1, 1, 1), c('material.shadeColor'), f('material.shade').mul(0.45))), mix(float(1), f('material.saturation'), 0.5))
    const litTone = base.mul(c('light:key.color')).mul(f('material.lit')).mul(keyI)
    // Three-point ramp so the middle bands keep the hue instead of a grey blend.
    const lo = mix(shadeTone, midTone, clamp(level.mul(2), 0, 1))
    const col0 = mix(lo, litTone, clamp(level.mul(2).sub(1), 0, 1))
    // Hard specular spot (Blinn half vector), anti-aliased.
    const ndh = dot(n, normalize(l.add(v)))
    const edge = float(1).sub(f('material.specSize').mul(f('material.specSize')).mul(0.08))
    const aa = max(fwidth(ndh), 1e-4)
    const spec = smoothstep(edge.sub(aa), edge.add(aa), ndh).mul(f('material.specStrength')).mul(keyOn).mul(smoothstep(0, 0.1, ndl)).mul(smoothstep(0, 0.01, f('material.specSize')))
    const col1 = mix(col0, c('material.specColor').mul(c('light:key.color')), clamp(spec, 0, 1))
    // Rim: a band at the silhouette, optionally only on the side facing the rim light.
    const fres = float(1).sub(max(dot(n, v), 0))
    const rimEdge = float(1).sub(f('material.rimWidth'))
    const rimAa = fwidth(fres).mul(0.75)
    const rimBand = smoothstep(rimEdge.sub(rimAa), rimEdge.add(f('material.rimSoftness')).add(rimAa), fres)
    const facing = mix(float(1), smoothstep(-0.15, 0.35, dot(n, rimDir)), f('material.rimLitOnly'))
    const rim = clamp(rimBand.mul(facing).mul(f('material.rimStrength')).mul(f('light:rim.on')).mul(f('light:rim.intensity')), 0, 1)
    const col = mix(col1, max(col1, c('light:rim.color').mul(mix(base, vec3(1, 1, 1), 0.55)).mul(1.15)), rim)
    const m = new MeshBasicNodeMaterial()
    m.colorNode = col
    if (src.map || src.transparent) m.opacityNode = sourceAlphaNode(src)
    m.userData.zeePreset = 'toon'
    return m
  })

  const applyRig = () => {
    rig.update(params)
    // The materials are unlit: the key's shadow map only feeds the `soft` ground.
    const key = rig.light('key')
    if (key) key.castShadow = key.castShadow && params['shadow.type'] === 'soft'
    const r = rimDirection(rimSpec, params, cameraAzimuth)
    ;(rimDir.value as Vector3).set(r[0], r[1], r[2])
  }

  const apply = (next: StyleParamValues, env: StyleEnv) => {
    params = next
    u.write(next)
    applyRig()
    background.update(next)
    ground.setMode(env.effective.shadow)
    const sc = new Color(String(next['shadow.color'] ?? '#3a3060'))
    const tone: [number, number, number] = [sc.r, sc.g, sc.b]
    ground.setTones(tone, tone, env.effective.shadowStrength)
  }
  apply(ctx.params, ctx.env)

  return {
    materialFor: (src) => materials.get(src),
    lights: rig.objects,
    ground: ground.object,
    backgroundNode: background.node,
    post: ({ color }) => {
      const on = f('post:grade.on')
      const graded = saturate(color.rgb.sub(0.18).mul(f('post:grade.contrast')).add(0.18), f('post:grade.saturation'))
      return vec4(mix(color.rgb, graded, on), color.a)
    },
    update: (next, _look, env) => apply(next, env),
    setTime: () => {},
    setQuality: (q) => rig.setQuality(q),
    attach: (content) => {
      rig.fit(content)
      applyRig()
      ground.setContent(content)
    },
    frame: (fr) => {
      if (fr.cameraAzimuth !== cameraAzimuth) {
        cameraAzimuth = fr.cameraAzimuth
        rig.frame(fr)
        applyRig()
      }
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

registerStyle('toon', createToonStyle)
