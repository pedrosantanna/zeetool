// `screentone`: vector realism built from stacked shapes. Every surface is a smooth muted gradient from a soft wrap
// light, multiplied down by crisp shadow shapes of a hard key (shadow map + terminator), with thresholded highlights
// and a dot screen and stipple in the transitions (output pixels), a rim away from the key, on a dark ground with a
// dark warm floor that catches the same dotted shadow. The post stage adds sand grain and faint prismatic streaks.
// Materials use the tone-material of the flat styles (it only reads the key's shadow mask), so no Lambert gradient
// reaches the picture besides the one this file draws.
import { Color, Mesh, PlaneGeometry, Sphere, Vector3 } from 'three'
import { float, uniform } from 'three/tsl'
import { directionFromAngles } from '../../lighting/illustration.js'
import type { StyleParamValues } from '../params.js'
import { ToneNodeMaterial } from './lowpoly/tone.js'
import { registerStyle } from './registry.js'
import { StyleBackground } from './shared/background.js'
import { StyleFloor } from './shared/floor.js'
import { GroundShadow } from './shared/groundShadow.js'
import { sourceColorNode, StyleMaterialCache } from './shared/material.js'
import { StyleLightRig } from './shared/softLight.js'
import { StyleUniforms } from './shared/uniforms.js'
import { screentonePost } from './screentone/post.js'
import { shadeSurface, shadowMultiplier, shadowShape, type ShadeKit } from './screentone/shade.js'
import type { AnyNode, StyleEnv, StyleFactory } from './types.js'

type N = AnyNode

export const createScreentoneStyle: StyleFactory = (ctx) => {
  const u = new StyleUniforms(ctx.def.params, ctx.params)
  const f = (id: string): N => u.float(id)
  const rig = new StyleLightRig(ctx.def.lights ?? [], ctx.params, ctx.quality, { shadowScale: 1.6 * 1.6, shadowFarScale: 1.3 })
  const background = new StyleBackground()
  const floor = new StyleFloor(background.node)
  const ground = new GroundShadow()
  const bodyDir = uniform(new Vector3(0, 1, 0))
  let cameraAzimuth = 45
  const kit: ShadeKit = { f, c: (id) => u.color(id), frame: ctx.frame, keyDir: ctx.uniforms.lightDir, bodyDir }

  const materials = new StyleMaterialCache((src) => {
    const base = sourceColorNode(src)
    const rough = Number((src.material as { roughness?: number }).roughness)
    const r = Number.isFinite(rough) ? Math.min(1, Math.max(0, rough)) : 0.5
    const m = new ToneNodeMaterial(({ shadow }) => ({ rgb: shadeSurface(kit, base, r, shadow) }))
    m.colorNode = shadeSurface(kit, base, r, float(1))
    m.userData.zeePreset = 'screentone'
    return m
  })

  // Floor shadow: a transparent catcher in the floor's shadowed colour whose alpha is the dotted shadow shape.
  const catcherMaterial = new ToneNodeMaterial(({ shadow }) => {
    const cov = float(1).sub(shadow).mul(f('light:key.on'))
    const shape = shadowShape(kit, cov)
    return { rgb: (u.color('background.floorColor') as N).mul(shadowMultiplier(kit, float(1))), alpha: shape.mul(f('shadow.strength')) }
  })
  catcherMaterial.colorNode = u.color('background.floorColor')
  catcherMaterial.transparent = true
  catcherMaterial.depthWrite = false
  const catcher = new Mesh(new PlaneGeometry(1, 1), catcherMaterial)
  catcher.name = '__zee_screentone_catcher'
  catcher.rotation.x = -Math.PI / 2
  catcher.receiveShadow = true
  catcher.castShadow = false
  catcher.userData.zeeHelper = true
  catcher.userData.noShadow = true
  catcher.raycast = () => {}
  ground.object.add(catcher)

  const writeBodyDir = (params: StyleParamValues) => {
    const az = Number(params['light:body.azimuth'] ?? -50)
    const el = Number(params['light:body.elevation'] ?? 55)
    const follow = params['light:body.follow'] === true
    const d = directionFromAngles(follow ? az + (cameraAzimuth - 45) : az, el)
    ;(bodyDir.value as Vector3).set(d[0], d[1], d[2])
  }

  let last: StyleParamValues = ctx.params
  const apply = (params: StyleParamValues, env: StyleEnv) => {
    last = params
    u.write(params)
    rig.update(params)
    background.update(params)
    floor.update(params)
    writeBodyDir(params)
    const type = env.effective.shadow
    catcher.visible = type === 'soft'
    ground.setMode(type === 'flat' ? 'flat' : 'none')
    const fc = new Color(String(params['background.floorColor'] ?? '#3b2e28'))
    const sc = new Color(String(params['shadow.color'] ?? '#1c3a33'))
    const k = Number(params['shadow.depth'] ?? 0.92)
    const t = new Color(fc.r * (1 - k + k * sc.r), fc.g * (1 - k + k * sc.g), fc.b * (1 - k + k * sc.b))
    ground.setTones([t.r, t.g, t.b], [t.r, t.g, t.b], env.effective.shadowStrength)
  }
  apply(ctx.params, ctx.env)

  return {
    materialFor: (src) => {
      const rough = Number((src.material as { roughness?: number }).roughness)
      return materials.get(src, `|r${Number.isFinite(rough) ? Math.round(rough * 20) : 'x'}`)
    },
    lights: rig.objects,
    ground: ground.object,
    extras: [floor.object],
    backgroundNode: background.node,
    post: ({ color, frame }) => screentonePost({ color, frame, f }),
    update: (params, _look, env) => apply(params, env),
    setTime: () => {},
    setQuality: (q) => rig.setQuality(q),
    attach: (content) => {
      rig.fit(content)
      ground.setContent(content)
      floor.setContent(content)
      const s = content.bounds.isEmpty() ? new Sphere() : content.bounds.getBoundingSphere(new Sphere())
      const size = Math.max(s.radius, 0.5) * 10
      catcher.scale.set(size, size, 1)
      catcher.position.set(s.center.x, content.groundY + 0.002, s.center.z)
    },
    frame: (fr) => {
      rig.frame(fr)
      if (fr.cameraAzimuth !== cameraAzimuth) {
        cameraAzimuth = fr.cameraAzimuth
        writeBodyDir(last)
      }
      ground.setLight(fr.keyDirection)
      ground.update()
    },
    dispose: () => {
      materials.clear()
      rig.dispose()
      catcher.geometry.dispose()
      catcherMaterial.dispose()
      floor.dispose()
      ground.dispose()
    },
  }
}

registerStyle('screentone', createScreentoneStyle)
