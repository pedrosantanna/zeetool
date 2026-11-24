// `felt`: until Task 7.6 builds shell-textured wool, the plush shading of 6.8 on every mesh's own colours (and maps):
// half-Lambert light from the look key cut into soft low-contrast bands, shade pulled toward the background dark tone,
// and a fuzzy rim broken up by object-space noise. Unlit, like plush; the ground follows the background tones.
import { clamp, dot, float, floor, fract, max, mix, mx_noise_float, normalView, normalWorld, positionLocal, positionViewDirection, smoothstep, vec3 } from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import { GroundShadow } from './shared/groundShadow.js'
import { sourceColorNode, StyleMaterialCache } from './shared/material.js'
import { applyBackgroundGroundTones } from './shared/tones.js'
import { StyleUniforms } from './shared/uniforms.js'
import { registerStyle } from './registry.js'
import type { AnyNode, StyleEnv, StyleFactory } from './types.js'

export const createFeltStyle: StyleFactory = (ctx) => {
  const u = new StyleUniforms(ctx.def.params, ctx.params)
  const bands = u.float('material.bands')
  const contrast = u.float('material.contrast')
  const softness = u.float('material.softness')
  const rim = u.float('material.rim')
  const fuzz = u.float('material.fuzz')
  const k = u.float('material.k')
  const look = ctx.uniforms
  const materials = new StyleMaterialCache((src) => {
    const base: AnyNode = sourceColorNode(src)
    const ndl = dot(normalWorld.normalize(), look.lightDir).mul(0.5).add(0.5)
    const x = ndl.mul(bands)
    const half = max(softness.mul(0.5), 1e-3)
    const stepped = clamp(floor(x).add(smoothstep(float(0.5).sub(half), float(0.5).add(half), fract(x))).div(bands), 0, 1)
    const light = mix(float(1).sub(contrast), float(1), stepped)
    const ambient = mix(vec3(1, 1, 1), look.hue, 0.5)
    const shaded = mix(base.mul(light).mul(mix(ambient, vec3(1, 1, 1), stepped)), look.dark, k.mul(float(1).sub(stepped)))
    const fresnel = clamp(float(1).sub(dot(normalView, positionViewDirection)), 0, 1)
    const noise = mx_noise_float(positionLocal.mul(48))
    const rimAmount = smoothstep(0.45, 1, fresnel.add(noise.mul(fuzz).mul(0.25))).mul(rim)
    const m = new MeshBasicNodeMaterial()
    m.colorNode = mix(shaded, mix(base, vec3(1, 1, 1), 0.45), rimAmount)
    m.userData.zeePreset = 'felt'
    return m
  })
  const ground = new GroundShadow()
  const applyGround = (env: StyleEnv) => {
    ground.setMode(env.effective.shadow === 'soft' ? 'contact' : env.effective.shadow)
    applyBackgroundGroundTones(ground, env, { ks: env.effective.shadowStrength })
  }
  applyGround(ctx.env)
  return {
    materialFor: (src) => materials.get(src),
    lights: [],
    ground: ground.object,
    update: (next, _look, env) => {
      u.write(next)
      applyGround(env)
    },
    setTime: () => {},
    setQuality: () => {},
    attach: (content) => ground.setContent(content),
    frame: (f) => {
      ground.setLight(f.keyDirection)
      ground.update()
    },
    dispose: () => {
      materials.clear()
      ground.dispose()
    },
  }
}

registerStyle('felt', createFeltStyle)
