// `gradient`: hand-painted ramps (reference S11, a tree set on a brown floor). Every mesh carries its own top-to-bottom
// ramp with a hue shift (`gradient/surface.ts`), under a soft wrapped top light with a faint warm bounce on surfaces
// turned down, no specular. Shadows are soft dark ellipses under each root (`gradient/blobs.ts`, one per instance), or the
// soft catcher of a very soft top light. The floor and the background share one warm brown, so no horizon shows.
import { Group } from 'three'
import { clamp, dot, float, max, mix, normalWorld, smoothstep, vec3 } from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import type { StyleParamValues } from '../params.js'
import { hexToLinear } from '../../lighting/illustration.js'
import { ContactBlobs } from './gradient/blobs.js'
import { RampCoordinate, rampShiftNode } from './gradient/surface.js'
import { StyleBackground } from './shared/background.js'
import { StyleFloor } from './shared/floor.js'
import { GroundShadow } from './shared/groundShadow.js'
import { sourceAlphaNode, sourceColorNode, StyleMaterialCache } from './shared/material.js'
import { StyleLightRig } from './shared/softLight.js'
import { StyleUniforms } from './shared/uniforms.js'
import { registerStyle } from './registry.js'
import type { AnyNode, StyleEnv, StyleFactory } from './types.js'

type N = AnyNode

export const createGradientStyle: StyleFactory = (ctx) => {
  const u = new StyleUniforms(ctx.def.params, ctx.params)
  const f = (id: string): N => u.float(id)
  const c = (id: string): N => vec3(u.color(id) as N)
  const ramp = new RampCoordinate(u)
  const background = new StyleBackground()
  const floor = new StyleFloor(background.node)
  const blobs = new ContactBlobs()
  const ground = new GroundShadow()
  const rig = new StyleLightRig(ctx.def.lights ?? [], ctx.params, ctx.quality, { shadowScale: 2.4 })
  const root = new Group()
  root.name = '__zee_style_gradient'
  root.userData.zeeHelper = true
  root.add(blobs.object, ground.object)
  let rigValues: StyleParamValues = ctx.params

  const materials = new StyleMaterialCache((src) => {
    const m = new MeshBasicNodeMaterial()
    const base = sourceColorNode(src)
    const painted = rampShiftNode(base, ramp.node, u)
    // Soft top light: a wrapped Lambert (broad, smooth, low contrast), tinted by the light's colour.
    const n = normalWorld.normalize()
    const wrap = f('material.wrap')
    const ndl = dot(n, ctx.uniforms.lightDir)
    const lambert = clamp(ndl.add(wrap).div(wrap.add(1)), 0, 1)
    const soft = smoothstep(0, 1, lambert)
    const light = mix(float(1).sub(f('material.shade')), float(1), soft)
    const tint = c('light:key.color').mul(f('light:key.on')).mul(f('light:key.intensity'))
    // Faint warm bounce from the floor onto downward-facing surfaces: adds the floor colour's glow under overhangs.
    const down = clamp(n.y.negate(), 0, 1)
    const bounce = c('material.bounceColor').mul(f('material.bounce')).mul(smoothstep(0, 0.9, down))
    // Contact: a narrow darker band where the object meets the floor.
    const band = max(ramp.contentHeight.mul(f('material.contactWidth')), 1e-4)
    const contact = mix(float(1).sub(f('material.contact')), float(1), smoothstep(0, 1, ramp.aboveGround.div(band)))
    const lit = painted.mul(light.mul(tint).add(bounce)).mul(contact)
    m.colorNode = lit
    m.opacityNode = src.map || src.transparent ? sourceAlphaNode(src) : float(1)
    m.userData.zeePreset = 'gradient'
    return m
  })

  const apply = (params: StyleParamValues, env: StyleEnv) => {
    u.write(params)
    const soft = env.effective.shadow === 'soft'
    // The rig's only light casts a shadow-map shadow only in `soft` mode (the catcher needs it).
    rigValues = { ...params, 'light:key.shadow': soft && params['light:key.shadow'] !== false }
    rig.update(rigValues)
    background.update(params)
    floor.update(params)
    const shadowColor = String(params['shadow.color'] ?? '#3a1e14')
    const strength = env.effective.shadowStrength
    blobs.set({
      color: shadowColor,
      strength,
      softness: Number(params['shadow.softness'] ?? 0.55),
      size: Number(params['shadow.size'] ?? 1.3),
      visible: env.effective.shadow === 'contact',
    })
    ground.setMode(soft ? 'soft' : 'none')
    const tone = hexToLinear(shadowColor) as [number, number, number]
    ground.setTones(tone, tone, strength)
  }
  apply(ctx.params, ctx.env)

  return {
    materialFor: (src) => materials.get(src),
    lights: rig.objects,
    ground: root,
    extras: [floor.object],
    backgroundNode: background.node,
    environment: () => null,
    update: (next, _look, env) => apply(next, env),
    setTime: () => {},
    setQuality: (q) => rig.setQuality(q),
    attach: (content) => {
      rig.fit(content)
      ramp.setContent(content)
      floor.setContent(content)
      blobs.setContent(content)
      ground.setContent(content)
    },
    frame: (fr) => {
      rig.frame(fr)
      blobs.update()
      ground.setLight(fr.keyDirection)
      ground.update()
    },
    dispose: () => {
      materials.clear()
      rig.dispose()
      floor.dispose()
      blobs.dispose()
      ground.dispose()
      root.removeFromParent()
    },
  }
}

registerStyle('gradient', createGradientStyle)
