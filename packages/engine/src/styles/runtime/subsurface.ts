// `subsurface`: translucent wax / jade / skin on every mesh's own colours (and maps). Wrap diffuse with a tinted
// terminator, back-light transmission attenuated by a curvature/view thickness estimate, cool key and strong back
// light, dark gradient, subtle bloom.
import { float, mix, vec3 } from 'three/tsl'
import { registerStyle } from './registry.js'
import { sourceColorNode } from './shared/material.js'
import { curvatureTransmittance, hueOf, saturate3, SoftShadingMaterial } from './subsurface/shading.js'
import { createSoftStyle } from './subsurface/softStyle.js'
import type { StyleFactory } from './types.js'

export const createSubsurfaceStyle: StyleFactory = (ctx) =>
  createSoftStyle(ctx, {
    material: (src, u) => {
      const base = mix(sourceColorNode(src), u.color('material.tint'), u.float('material.tintAmount'))
      const own = saturate3(hueOf(base), u.float('material.scatterSaturation'))
      const scatter = mix(u.color('material.scatterColor'), own, u.float('material.scatterFromBase'))
      // Thick parts and flat faces keep a floor of transmission instead of going opaque.
      const minT = u.float('material.minTransmission')
      const transmittance = mix(minT, float(1), curvatureTransmittance(u.float('material.density'), u.float('material.maxRadius'), u.float('material.curvature')))
      const m = new SoftShadingMaterial({
        wrap: u.float('material.wrap'),
        wrapTint: mix(vec3(1, 1, 1), scatter.mul(u.float('material.band')), u.float('material.terminator')),
        scatter,
        distortion: u.float('material.distortion'),
        power: u.float('material.power'),
        scale: u.float('material.strength'),
        ambient: u.float('material.ambient'),
        transmittance,
      })
      m.colorNode = base
      m.roughnessNode = u.float('material.roughness')
      m.metalnessNode = float(0)
      m.specularIntensityNode = u.float('material.specular')
      return m
    },
  })

registerStyle('subsurface', createSubsurfaceStyle)
