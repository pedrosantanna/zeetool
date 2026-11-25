// `clay`: matte pastel plasticine on every mesh's own colours (and maps). Soft wrap diffuse with a lilac terminator,
// very low specular and a powdery sheen, a hand-made bump (soft wobble, finger-print ridges in patches, micro grain)
// and slight colour unevenness; large softbox, sky fill, GTAO, crease softening (rounded-bevel look) and fine grain.
import { abs, dot, float, mix, mx_noise_float, positionGeometry, sin, smoothstep, vec3 } from 'three/tsl'
import { registerStyle } from './registry.js'
import { sourceColorNode } from './shared/material.js'
import { bumpNormal, saturate3, SoftShadingMaterial } from './subsurface/shading.js'
import { createSoftStyle } from './subsurface/softStyle.js'
import type { AnyNode, StyleFactory } from './types.js'

type N = AnyNode

export const createClayStyle: StyleFactory = (ctx) =>
  createSoftStyle(ctx, {
    material: (src, u) => {
      const p: N = positionGeometry
      const ws = u.float('material.wobbleScale')
      const fs = u.float('material.fingerprintScale')
      const ms = u.float('material.microScale')
      const wobble = mx_noise_float(p.mul(ws)).mul(u.float('material.wobble')).div(ws)
      const micro = mx_noise_float(p.mul(ms)).mul(u.float('material.micro')).div(ms)
      // Finger-print ridges: parallel ridges bent by noise, shown in patches.
      const warp = mx_noise_float(p.mul(fs.mul(0.08))).mul(6)
      const ridges = sin(dot(p, vec3(0.62, 0.45, 0.64)).mul(fs).mul(6.2832).add(warp))
      const patch = smoothstep(0.25, 0.6, mx_noise_float(p.mul(fs.mul(0.05)).add(7.3)))
      const prints = ridges.mul(patch).mul(u.float('material.fingerprint')).div(fs).mul(0.25)
      const height = wobble.add(micro).add(prints).mul(0.15)

      const pastel = mix(saturate3(sourceColorNode(src), u.float('material.saturation')), vec3(1, 1, 1), u.float('material.pastel'))
      const uneven = mx_noise_float(p.mul(ws.mul(1.7)).add(3.1)).mul(u.float('material.unevenness'))
      const m = new SoftShadingMaterial({
        wrap: u.float('material.wrap'),
        wrapTint: mix(vec3(1, 1, 1), u.color('material.wrapColor'), u.float('material.terminator')),
        scatter: null,
      })
      m.colorNode = pastel.mul(float(1).add(uneven))
      m.normalNode = bumpNormal(height, float(1))
      m.roughnessNode = u.float('material.roughness').add(abs(mx_noise_float(p.mul(ms.mul(0.25)))).mul(u.float('material.roughnessVariation'))).clamp(0, 1)
      m.metalnessNode = float(0)
      m.specularIntensityNode = u.float('material.specular')
      m.sheenNode = vec3(u.float('material.sheen'))
      m.sheenRoughnessNode = u.float('material.sheenRoughness')
      return m
    },
  })

registerStyle('clay', createClayStyle)
