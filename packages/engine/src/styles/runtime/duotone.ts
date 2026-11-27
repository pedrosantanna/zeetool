// `duotone`: matte white clay recoloured by a gradient map (navy, teal-grey, cream). Uniform Lambert clay that mostly
// ignores albedo (a faint trace of the source luminance stays), one crisp soft-key sun, a low sky fill, GTAO, a clay base
// slab that catches the shadows, a radial navy background, the Stage's thin line in the dark colour, halation, vignette,
// chromatic aberration and fine grain. The map runs in `post` on content pixels only (outline id ≥ 2).
import { float, luminance, mix, pow, vec3 } from 'three/tsl'
import { MeshLambertNodeMaterial } from 'three/webgpu'
import { registerStyle } from './registry.js'
import { ClayBase } from './duotone/base.js'
import { DISPLAY_GAMMA } from './duotone/math.js'
import { DuotonePost } from './duotone/post.js'
import { StyleBackground } from './shared/background.js'
import { GroundShadow } from './shared/groundShadow.js'
import { sourceAlphaNode, sourceColorNode, StyleMaterialCache } from './shared/material.js'
import { StyleLightRig } from './shared/softLight.js'
import { linearRgb, TrackedUniforms } from './subsurface/shading.js'
import type { StyleContext, StyleEnv, StyleFactory, StyleRuntime } from './types.js'
import { styleParamId } from '../params.js'

/** Test seams of the duotone runtime. */
export interface DuotoneRuntime extends StyleRuntime {
  readonly uniforms: TrackedUniforms
  readonly rig: StyleLightRig
  readonly groundShadow: GroundShadow
  readonly base: ClayBase
  readonly postChain: DuotonePost
}

export const createDuotoneStyle: StyleFactory = (ctx: StyleContext): DuotoneRuntime => {
  const u = new TrackedUniforms(ctx.def.params, ctx.params)
  let params = ctx.params
  const rig = new StyleLightRig(ctx.def.lights ?? [], params, ctx.quality)
  for (const p of ctx.def.params) if (p.group.startsWith('light:')) u.mark(styleParamId(p))
  const ground = new GroundShadow()
  const background = new StyleBackground()
  const post = new DuotonePost(u, ctx.quality, () => ctx.invalidatePost())

  // Clay value from the source: albedo 0 is uniform; 1 follows the perceptual luminance of the authored colour.
  const clay = (src?: Parameters<typeof sourceColorNode>[0]) => {
    const value = u.float('material.value')
    if (!src) return value
    const perceptual = pow(luminance(sourceColorNode(src)).max(0), float(1 / DISPLAY_GAMMA))
    return value.mul(mix(float(1), perceptual, u.float('material.albedo')))
  }
  const materials = new StyleMaterialCache<MeshLambertNodeMaterial>((src) => {
    const m = new MeshLambertNodeMaterial()
    const k = clay(src)
    m.colorNode = vec3(k)
    if (src.transparent || src.alphaTest > 0) m.opacityNode = sourceAlphaNode(src)
    m.userData.zeePreset = ctx.id
    return m
  })
  const baseMaterial = new MeshLambertNodeMaterial()
  baseMaterial.colorNode = vec3(clay())
  const base = new ClayBase(baseMaterial)

  const apply = (env: StyleEnv) => {
    u.write(params)
    rig.update(params)
    background.update(params)
    u.mark('background.kind', 'background.color', 'background.color2', 'background.angle', 'background.dark', 'shadow.type', 'shadow.strength', 'background.base', 'background.baseMargin', 'background.baseThickness')
    const baseOn = params['background.base'] === true
    base.set({ on: baseOn, margin: Number(params['background.baseMargin']), thickness: Number(params['background.baseThickness']) })
    // The slab catches the shadows itself; the catcher only serves content standing on the bare field.
    const shadow = env.effective.shadow === 'flat' ? 'soft' : env.effective.shadow
    ground.setMode(baseOn ? 'none' : shadow === 'soft' && !rig.castsShadow ? 'contact' : shadow)
    const dark = typeof params['background.dark'] === 'string' ? (params['background.dark'] as string) : env.background.dark
    const tone = linearRgb(dark)
    ground.setTones(tone, tone, env.effective.shadowStrength)
    post.update(params)
  }
  apply(ctx.env)

  return {
    uniforms: u,
    rig,
    groundShadow: ground,
    base,
    postChain: post,
    materialFor: (src) => materials.get(src),
    lights: rig.objects,
    ground: ground.object,
    backgroundNode: background.node,
    extras: [base.object],
    environment: () => null,
    post: (input) => post.build(input, params),
    update: (next, _look, env) => {
      params = next
      apply(env)
    },
    setTime: () => {},
    setQuality: (q) => {
      rig.setQuality(q)
      post.setQuality(q, params)
    },
    attach: (content) => {
      rig.fit(content)
      ground.setContent(content)
      base.setContent(content)
    },
    frame: (f) => {
      rig.frame(f)
      ground.setLight(f.keyDirection)
      ground.update()
    },
    dispose: () => {
      materials.clear()
      baseMaterial.dispose()
      rig.dispose()
      ground.dispose()
      base.dispose()
      post.dispose()
    },
  }
}

registerStyle('duotone', createDuotoneStyle)
