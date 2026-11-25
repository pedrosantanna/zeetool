// Runtime skeleton of the soft lit styles (`subsurface`, `vinyl`, `clay`): the catalog light rig (soft key with
// large-radius shadow sampling, scaled by quality), a shadow-catcher / contact ground in the background's dark tone,
// the gradient background, the soft post chain and the cached materials. Each style supplies its material builder.
import { Box3, Color, HemisphereLight, Vector3 } from 'three'
import { styleParamId } from '../../params.js'
import { StyleBackground } from '../shared/background.js'
import { GroundShadow } from '../shared/groundShadow.js'
import { sourceAlphaNode, StyleMaterialCache } from '../shared/material.js'
import { StyleLightRig } from '../shared/softLight.js'
import { SoftPost } from '../clay/post.js'
import { linearRgb, toneMappedOutput, TrackedUniforms, type SoftShadingMaterial } from './shading.js'
import type { StyleContext, StyleEnv, StyleRuntime, StyleSource } from '../types.js'

export interface SoftStyleOptions {
  /** Builds the material of one source (base colour, map and vertex colours kept). */
  material(src: StyleSource, u: TrackedUniforms): SoftShadingMaterial
  /** Extra cache key per source (e.g. outfit slots get the fabric weave). */
  key?(src: StyleSource): string
}

/** Test seams of a soft style runtime. */
export interface SoftStyleRuntime extends StyleRuntime {
  readonly uniforms: TrackedUniforms
  readonly rig: StyleLightRig
  readonly groundShadow: GroundShadow
  readonly postChain: SoftPost
}

export function createSoftStyle(ctx: StyleContext, opts: SoftStyleOptions): SoftStyleRuntime {
  const u = new TrackedUniforms(ctx.def.params, ctx.params)
  let params = ctx.params
  const rig = new StyleLightRig(ctx.def.lights ?? [], params, ctx.quality)
  for (const p of ctx.def.params) if (p.group.startsWith('light:') && p.key !== 'fromBackground') u.mark(styleParamId(p))
  const ground = new GroundShadow()
  const background = new StyleBackground()
  const post = new SoftPost(u, ctx.quality, () => ctx.invalidatePost())
  const materials = new StyleMaterialCache<SoftShadingMaterial>((src) => {
    const m = opts.material(src, u)
    if (u.has('post:tone.mapping')) m.outputNode = toneMappedOutput(u.float('post:tone.mapping'), u.float('post:tone.exposure'))
    if (src.transparent || src.alphaTest > 0) m.opacityNode = sourceAlphaNode(src)
    m.userData.zeePreset = ctx.id
    return m
  })

  const apply = (env: StyleEnv) => {
    u.write(params)
    rig.update(params)
    background.update(params)
    u.mark('background.kind', 'background.color', 'background.color2', 'background.angle', 'background.dark', 'shadow.type', 'shadow.strength')
    // Bounce light coloured by the background (vinyl): the hemisphere takes the gradient's two colours.
    const sky = rig.light('bounce')
    if (sky instanceof HemisphereLight && params['light:bounce.fromBackground'] === true) {
      u.mark('light:bounce.fromBackground')
      sky.color.set(params['background.color'] as string).lerp(new Color(1, 1, 1), 0.35)
      sky.groundColor.set(params['background.color2'] as string)
    } else if (u.has('light:bounce.fromBackground')) u.mark('light:bounce.fromBackground')
    const shadow = env.effective.shadow === 'flat' ? 'soft' : env.effective.shadow
    ground.setMode(shadow === 'soft' && !rig.castsShadow ? 'contact' : shadow)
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
    postChain: post,
    materialFor: (src) => materials.get(src, opts.key?.(src) ?? ''),
    lights: rig.objects,
    ground: ground.object,
    backgroundNode: background.node,
    // The rig owns the lighting: the scene's IBL environment does not light these materials.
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
      const b: Box3 = content.bounds
      if (!b.isEmpty()) post.setCenter(b.getCenter(new Vector3()))
    },
    frame: (f) => {
      rig.frame(f)
      ground.setLight(f.keyDirection)
      ground.update()
      post.frame(f)
    },
    dispose: () => {
      materials.clear()
      rig.dispose()
      ground.dispose()
      post.dispose()
    },
  }
}
