// `lowpoly`: flat low-poly with two tones per surface. Faceted normals come from screen derivatives (so smooth meshes
// facet, skinned ones too); the terminator is a hard step of N·L against the key; cast shadows come from the key's
// shadow map, thresholded to a crisp shape; the shade tone is a hue-shifted, darker copy of the surface colour mixed
// toward the background's dark tone. The ground is a catcher plane that shows the hard shadow in the background's
// own shade tone (or the flat projection, or nothing).
import { Color, Mesh, PlaneGeometry, Sphere } from 'three'
import { clamp, dot, float, length, luminance, min, mix, normalWorld, select, smoothstep, step, vec3 } from 'three/tsl'
import { coarseNormalWorld, ICO_EDGE_DEG, isFacetedGeometry } from './lowpoly/coarse.js'
import { registerStyle } from './registry.js'
import { StyleBackground } from './shared/background.js'
import { StyleFloor } from './shared/floor.js'
import { GroundShadow } from './shared/groundShadow.js'
import { sourceColorNode, StyleMaterialCache } from './shared/material.js'
import { StyleLightRig } from './shared/softLight.js'
import { StyleUniforms } from './shared/uniforms.js'
import { flatNormalWorld, hardMask, hsv2rgb, rgb2hsv, shiftedTone, toLinear, toSrgb, ToneNodeMaterial } from './lowpoly/tone.js'
import type { AnyNode, StyleEnv, StyleFactory } from './types.js'
import type { StyleParamValues } from '../params.js'

type N = AnyNode

export const createLowpolyStyle: StyleFactory = (ctx) => {
  const u = new StyleUniforms(ctx.def.params, ctx.params)
  const f = (id: string): N => u.float(id)
  const rig = new StyleLightRig(ctx.def.lights ?? [], ctx.params, ctx.quality, { shadowScale: 1.6 * 1.6, shadowFarScale: 1.3 })
  const background = new StyleBackground()
  const flat = new GroundShadow()
  const floor = new StyleFloor(background.node)
  const lightDir = ctx.uniforms.lightDir
  const soft = f('light:key.softness')
  const rule = { hueShift: f('material.shadeHue'), target: f('material.shadeTarget'), value: f('material.shadeValue'), saturation: f('material.shadeSaturation') }

  /** Both tones of a linear base colour (with the accent applied): [lit, shade, base]. */
  const tones = (raw: N): [N, N, N] => {
    // Accent boost: parts near the accent colour get more saturation and a little value.
    const d = length(toSrgb(raw).sub(toSrgb(u.color('material.accent'))))
    const w = float(1).sub(smoothstep(f('material.accentRange').mul(0.5), f('material.accentRange'), d)).mul(f('material.accentBoost'))
    const hsv = rgb2hsv(toSrgb(raw))
    const base = toLinear(hsv2rgb(vec3(hsv.x, clamp(hsv.y.mul(w.mul(0.6).add(1)), 0, 1), clamp(hsv.z.mul(w.mul(0.15).add(1)), 0, 1))))
    const shadeRaw = mix(shiftedTone(base, rule), ctx.uniforms.dark, f('material.shadeMix'))
    const shade = mix(base, shadeRaw, f('material.strength'))
    const lit = base.mul(u.color('light:key.color')).mul(f('light:key.intensity'))
    return [lit, shade, base]
  }

  // Sources whose geometry is already faceted (adapt `facet`, flat-shaded exports) keep their own faces in coarse mode.
  let facetedSource = false
  const materials = new StyleMaterialCache((src) => {
    const [lit0, shade0, base] = tones(sourceColorNode(src))
    // Facet mode: 0 coarse (snapped normal, any mesh), 1 mesh faces (screen derivatives), 2 smooth.
    const mode = f('material.facetMode')
    const meshFacet = mix(normalWorld, flatNormalWorld(), f('material.facet')).normalize()
    const coarse = facetedSource ? flatNormalWorld() : coarseNormalWorld(float(ICO_EDGE_DEG).div(f('material.facetAngle')).round().clamp(1, 12))
    const n = select(mode.lessThan(0.5), coarse, select(mode.lessThan(1.5), meshFacet, normalWorld.normalize()))
    // Facet tone: each facet gets its own flat brightness inside its tone (lit facets by N·L, shade facets by how much
    // they face the sky), so big planes read while the two-tone split and the hard terminator stay.
    const ft = f('material.facetTone')
    const lit = lit0.mul(float(1).sub(ft.mul(float(1).sub(clamp(dot(n, lightDir), 0, 1)))))
    const shade = shade0.mul(float(1).sub(ft.mul(0.7).mul(float(0.5).sub(n.y.mul(0.5)))))
    const ndl = dot(n, lightDir).sub(f('material.threshold'))
    // Self-shadow only where the real surface faces the light clearly: near the terminator the facets decide, so
    // the shadow map's smooth grazing edge never cuts a facet.
    const facing = step(f('material.shadowMargin'), dot(normalWorld.normalize(), lightDir))
    const w = soft.mul(0.15).add(1e-4)
    const terminator = clamp(ndl.add(w).div(w.mul(2)), 0, 1).mul(f('light:key.on'))
    // Facet mode: one flat tone per facet, Lambert per face (no ramp inside a facet) in perceptual space, from a fill
    // tone (cool tint, a fraction darker) to the lit tone; the key's cast shadow pulls a facet toward the darkest tone.
    const fillTint = u.color('material.fillColor')
    const fill = toSrgb(fillTint).div(luminance(toSrgb(fillTint)).max(1e-3)).mul(float(1).sub(f('material.fillAmount')))
    const keyLight = u.color('light:key.color').mul(f('light:key.intensity'))
    const toneOf = (shadow: N): N => {
      const cast = mix(float(1), hardMask(shadow, soft), f('material.selfShadow').mul(facing))
      const two = mix(shade, lit, terminator.mul(cast))
      const t = clamp(dot(n, lightDir), 0, 1).mul(f('light:key.on')).mul(cast)
      const perFacet = toLinear(min(toSrgb(base).mul(mix(fill, vec3(1), t)), vec3(1))).mul(keyLight)
      return select(f('material.tones').lessThan(0.5), two, perFacet)
    }
    const m = new ToneNodeMaterial(({ shadow }) => ({ rgb: toneOf(shadow) }))
    m.colorNode = toneOf(float(1))
    m.userData.zeePreset = 'lowpoly'
    return m
  })

  // Ground catcher: transparent plane in the background's shade tone where the key's shadow falls.
  const autoTone = mix(shiftedTone(vec3(u.color('background.color') as N), { ...rule, value: f('shadow.tone') }), ctx.uniforms.dark, f('material.shadeMix').mul(1.5))
  const groundTone = mix(autoTone, u.color('shadow.color'), f('shadow.tint'))
  const groundSoft = f('shadow.softness')
  const catcherMaterial = new ToneNodeMaterial(({ shadow }) => ({ rgb: groundTone, alpha: float(1).sub(hardMask(shadow, groundSoft)).mul(f('shadow.strength')) }))
  catcherMaterial.colorNode = groundTone
  catcherMaterial.transparent = true
  catcherMaterial.depthWrite = false
  const catcher = new Mesh(new PlaneGeometry(1, 1), catcherMaterial)
  catcher.name = '__zee_lowpoly_catcher'
  catcher.rotation.x = -Math.PI / 2
  catcher.receiveShadow = true
  catcher.castShadow = false
  catcher.userData.zeeHelper = true
  catcher.userData.noShadow = true
  catcher.raycast = () => {}
  flat.object.add(catcher)

  // The rig's shadow camera is 2.56× the content radius (long hard shadows at low elevations need more than 1.6×).
  const apply = (params: StyleParamValues, env: StyleEnv) => {
    u.write(params)
    // A softer ground shadow also widens the key's shadow-map blur.
    rig.update({ ...params, 'light:key.softness': Math.max(Number(params['light:key.softness'] ?? 0), Number(params['shadow.softness'] ?? 0)) })
    background.update(params)
    floor.update(params)
    const type = env.effective.shadow
    catcher.visible = type === 'soft'
    flat.setMode(type === 'flat' ? 'flat' : 'none')
    const bg = new Color(String(params['background.color'] ?? '#d9d9d9'))
    const k = Number(params['shadow.tone'] ?? 0.84)
    const t = bg.multiplyScalar(k * k).lerp(new Color(String(params['shadow.color'] ?? '#8f9ee4')), Number(params['shadow.tint'] ?? 0))
    flat.setTones([t.r, t.g, t.b], [t.r, t.g, t.b], env.effective.shadowStrength)
  }
  apply(ctx.params, ctx.env)

  return {
    materialFor: (src) => {
      facetedSource = isFacetedGeometry(src.mesh.geometry)
      return materials.get(src, facetedSource ? '|faceted' : '')
    },
    lights: rig.objects,
    ground: flat.object,
    extras: [floor.object],
    backgroundNode: background.node,
    update: (params, _look, env) => apply(params, env),
    setTime: () => {},
    setQuality: (q) => rig.setQuality(q),
    attach: (content) => {
      rig.fit(content)
      flat.setContent(content)
      floor.setContent(content)
      const s = content.bounds.isEmpty() ? new Sphere() : content.bounds.getBoundingSphere(new Sphere())
      const size = Math.max(s.radius, 0.5) * 10
      catcher.scale.set(size, size, 1)
      catcher.position.set(s.center.x, content.groundY + 0.002, s.center.z)
    },
    frame: (fr) => {
      rig.frame(fr)
      flat.setLight(fr.keyDirection)
      flat.update()
    },
    dispose: () => {
      materials.clear()
      rig.dispose()
      catcher.geometry.dispose()
      catcherMaterial.dispose()
      flat.dispose()
      floor.dispose()
    },
  }
}

registerStyle('lowpoly', createLowpolyStyle)
