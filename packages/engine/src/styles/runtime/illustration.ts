// `illustration`: the two-tone look of the Snuffle viewer on every mesh's own colours (and maps), one virtual key
// light (the materials are unlit; scene lights only affect explicit materials), a flat cast shadow in the background's
// shade tone, a cast shadow multiplied onto a model's own ground, and the look's ink outlines (drawn by the Stage
// from `outline.*`). `background.swatch` picks one of the reference backgrounds with its own dark tone: the shade,
// the ambient tint, the cast shadow and the painted background all follow it.
import { Color, Group } from 'three'
import { mix, uniform, vec3 } from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import { illustrationTones } from '../../lighting/illustration.js'
import { illustrationColor } from '../../shaders/presets/illustration.js'
import type { LookUniforms } from '../../shaders/lookUniforms.js'
import { illustrationGround, illustrationSurfaceTones } from '../catalog/illustration.js'
import type { StyleParamValues } from '../params.js'
import { KeyShadowLight, keyLitMaterial } from './illustration/keyLit.js'
import { GroundShadow } from './shared/groundShadow.js'
import { sourceColorNode, StyleMaterialCache } from './shared/material.js'
import { StyleUniforms } from './shared/uniforms.js'
import { registerStyle } from './registry.js'
import type { AnyNode, StyleContent, StyleEnv, StyleFactory } from './types.js'

export const createIllustrationStyle: StyleFactory = (ctx) => {
  const u = new StyleUniforms(ctx.def.params, ctx.params)
  const shade = u.float('material.shade')
  const k = u.float('material.k')
  const tint = u.float('material.tint')
  const softness = u.float('material.softness')
  // Hue and dark tone of the ground the style shades against (the swatch, else the background in effect).
  const hue = uniform(new Color(1, 1, 1))
  const dark = uniform(new Color())
  const look: LookUniforms = { ...ctx.uniforms, hue: hue as LookUniforms['hue'], dark: dark as LookUniforms['dark'] }
  const bgColor = uniform(new Color())
  const bgNode: AnyNode = vec3(bgColor as AnyNode)
  // Cast shadow on a model's own ground (meshes with `userData.ground`): multiplied, like the reference's shadowMul.
  const shadowMul = uniform(new Color(1, 1, 1))
  const groundShadowOn = uniform(1)

  // Key light used only for its shadow map, which the ground meshes read; it lives under the style's ground group.
  const root = new Group()
  root.name = '__zee_style_illustration'
  root.userData.zeeHelper = true
  const keyShadow = new KeyShadowLight(ctx.quality, root)
  const key = keyShadow.light

  const surface = (src: Parameters<typeof sourceColorNode>[0]): AnyNode => illustrationColor(sourceColorNode(src), shade, k, tint, softness, look)
  const materials = new StyleMaterialCache((src) => {
    if (src.mesh.userData.ground === true) {
      const m = keyLitMaterial(sourceColorNode(src), () => key, (s) => surface(src).mul(mix(vec3(1, 1, 1), shadowMul, s.oneMinus().mul(groundShadowOn))))
      m.userData.zeePreset = 'illustration'
      return m
    }
    const m = new MeshBasicNodeMaterial()
    m.colorNode = surface(src)
    m.userData.zeePreset = 'illustration'
    m.userData.zeeParams = { color: `#${src.color.getHexString()}` }
    return m
  })
  const ground = new GroundShadow()
  root.add(ground.object)
  let swatch = false

  const apply = (params: StyleParamValues, env: StyleEnv) => {
    u.write(params)
    const g = illustrationGround(params['background.swatch'], env.background)
    swatch = g.swatch
    const opts = { shade: params['material.shade'] as number, k: params['material.k'] as number, tint: params['material.tint'] as number, ks: env.effective.shadowStrength }
    const tones = illustrationTones(g.color, g.dark, opts)
    ;(hue.value as Color).setRGB(...tones.hue)
    ;(dark.value as Color).setRGB(...tones.dark)
    ;(bgColor.value as Color).set(g.color)
    ;(shadowMul.value as Color).setRGB(...illustrationSurfaceTones('#ffffff', g.color, g.dark, opts).shadowMul)
    const mode = env.effective.shadow === 'soft' ? 'flat' : env.effective.shadow
    groundShadowOn.value = mode === 'flat' ? 1 : 0
    ground.setMode(mode)
    ground.setTones(tones.shadow, tones.dark, 0.55)
  }
  apply(ctx.params, ctx.env)

  return {
    materialFor: (src) => materials.get(src, src.mesh.userData.ground === true ? '|ground' : ''),
    // The key light only feeds the ground meshes' shadow map (it sits under the ground group, so the scene sees one
    // object); the stage's own lights stay, since the materials are unlit. Without ground meshes no material reads
    // the shadow map and nothing renders it.
    lights: [key],
    keepSceneLights: true,
    ground: root,
    get backgroundNode() {
      return swatch ? bgNode : undefined
    },
    update: (next, _look, env) => apply(next, env),
    setTime: () => {},
    setQuality: (q) => keyShadow.setQuality(q),
    attach: (content: StyleContent) => {
      ground.setContent(content)
      keyShadow.fit(content)
    },
    frame: (f) => {
      keyShadow.aim(f.keyDirection)
      ground.setLight(f.keyDirection)
      ground.update()
    },
    dispose: () => {
      materials.clear()
      ground.dispose()
      keyShadow.dispose()
      root.removeFromParent()
    },
  }
}

registerStyle('illustration', createIllustrationStyle)
