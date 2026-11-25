// `vinyl`: smooth soft-toy plastic on every mesh's own colours (and maps). Wrap diffuse with a red-shifted terminator,
// soft transmission glow, broad soft specular; outfit slots (every slot after the first of a multi-material mesh) get
// a procedural twill weave (bump, sheen, roughness, albedo flecks). Huge soft key, rim, background-coloured bounce.
import { abs, float, fwidth, max, mix, normalGeometry, positionGeometry, select, sin, smoothstep, vec2, vec3 } from 'three/tsl'
import { registerStyle } from './registry.js'
import { sourceColorNode } from './shared/material.js'
import { hash12 } from './shared/noise.js'
import { bumpNormal, curvatureTransmittance, hueOf, saturate3, SoftShadingMaterial } from './subsurface/shading.js'
import { createSoftStyle } from './subsurface/softStyle.js'
import type { AnyNode, StyleFactory } from './types.js'

type N = AnyNode
const TAU = Math.PI * 2

/** Bind-pose planar coordinates (the two axes across the dominant normal axis), stable on skinned meshes. */
function planarCoords(): N {
  const n = abs(normalGeometry)
  const p = positionGeometry
  const sel = select as N
  return sel(n.x.greaterThan(max(n.y, n.z)), vec2(p.z, p.y), sel(n.y.greaterThan(n.z), vec2(p.x, p.z), vec2(p.x, p.y)))
}

export const createVinylStyle: StyleFactory = (ctx) =>
  createSoftStyle(ctx, {
    key: (src) => (src.slot > 0 ? '|outfit' : ''),
    material: (src, u) => {
      const mode = u.float('material.weaveOn')
      const sel = select as N
      const outfit = float(src.slot > 0 ? 1 : 0)
      const scale = u.float('material.weaveScale')
      const q: N = planarCoords().mul(scale)
      // Twill: diagonal ribs crossed by the threads; faded out where a thread is under ~2 px (no aliasing).
      const rib = sin(q.x.add(q.y).mul(TAU))
      const cross = sin(q.x.sub(q.y).mul(TAU * 2)).mul(0.35)
      const fade = float(1).sub(smoothstep(0.25, 0.6, fwidth(q.x.add(q.y))))
      const mask: N = sel(mode.lessThan(0.5), float(0), sel(mode.lessThan(1.5), outfit, float(1))).mul(u.float('material.weave').greaterThan(0).select(1, 0))
      const height = rib.add(cross).mul(fade).mul(mask).div(scale).mul(0.15)
      const fleck = hash12(q.floor()).sub(0.5).mul(0.08).mul(mask).mul(fade)

      const base: N = saturate3(sourceColorNode(src), u.float('material.saturation')).mul(float(1).add(fleck))
      const scatter = mix(u.color('material.scatterColor'), hueOf(base), u.float('material.scatterFromBase'))
      const m = new SoftShadingMaterial({
        wrap: u.float('material.wrap'),
        wrapTint: mix(vec3(1, 1, 1), u.color('material.terminatorColor'), u.float('material.terminator')),
        scatter,
        distortion: u.float('material.distortion'),
        power: u.float('material.power'),
        scale: u.float('material.strength').mul(float(1).sub(mask.mul(0.6))),
        ambient: u.float('material.ambient'),
        transmittance: curvatureTransmittance(u.float('material.density'), u.float('material.maxRadius'), u.float('material.curvature')),
      })
      m.colorNode = base
      m.normalNode = bumpNormal(height, u.float('material.weave'))
      m.roughnessNode = mix(u.float('material.roughness'), u.float('material.weaveRoughness'), mask)
      m.metalnessNode = float(0)
      m.specularIntensityNode = mix(u.float('material.specular'), float(0.15), mask)
      m.sheenNode = mix(vec3(u.float('material.sheen')), base.mul(u.float('material.weaveSheen')).add(u.float('material.weaveSheen').mul(0.25)), mask)
      m.sheenRoughnessNode = mix(u.float('material.sheenRoughness'), float(0.6), mask)
      return m
    },
  })

registerStyle('vinyl', createVinylStyle)
