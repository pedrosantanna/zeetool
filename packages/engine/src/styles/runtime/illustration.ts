// `illustration`: the two-tone look of the Snuffle viewer on every mesh's own colours (and maps), one virtual key
// light (the materials are unlit; scene lights only affect explicit materials), a flat cast shadow in the background's
// shade tone and the look's ink outlines (drawn by the Stage from `outline.*`).
import { MeshBasicNodeMaterial } from 'three/webgpu'
import { illustrationColor } from '../../shaders/presets/illustration.js'
import { GroundShadow } from './shared/groundShadow.js'
import { sourceColorNode, StyleMaterialCache } from './shared/material.js'
import { applyBackgroundGroundTones } from './shared/tones.js'
import { StyleUniforms } from './shared/uniforms.js'
import { registerStyle } from './registry.js'
import type { StyleEnv, StyleFactory } from './types.js'

export const createIllustrationStyle: StyleFactory = (ctx) => {
  const u = new StyleUniforms(ctx.def.params, ctx.params)
  const shade = u.float('material.shade')
  const k = u.float('material.k')
  const tint = u.float('material.tint')
  const softness = u.float('material.softness')
  const materials = new StyleMaterialCache((src) => {
    const m = new MeshBasicNodeMaterial()
    m.colorNode = illustrationColor(sourceColorNode(src), shade, k, tint, softness, ctx.uniforms)
    m.userData.zeePreset = 'illustration'
    m.userData.zeeParams = { color: `#${src.color.getHexString()}` }
    return m
  })
  const ground = new GroundShadow()
  let params = ctx.params
  const applyGround = (env: StyleEnv) => {
    ground.setMode(env.effective.shadow === 'soft' ? 'flat' : env.effective.shadow)
    applyBackgroundGroundTones(ground, env, {
      shade: params['material.shade'] as number,
      tint: params['material.tint'] as number,
      ks: env.effective.shadowStrength,
    })
  }
  applyGround(ctx.env)
  return {
    materialFor: (src) => materials.get(src),
    lights: [],
    ground: ground.object,
    update: (next, _look, env) => {
      params = next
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

registerStyle('illustration', createIllustrationStyle)
