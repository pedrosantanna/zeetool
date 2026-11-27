// `pixel`: the three.js pixelation example re-created as a style post stage (MIT, Kody King: the edge rule of
// `PixelationPassNode` adapted to the grid of `pixel/grid.ts`). The scene pass is point-sampled at the centre of each
// cell of `post:pixel.size` OUTPUT px; depth and normal edges are found 1 cell apart in the id/normal pass, so lines
// are exactly one chunky pixel wide in the viewport and in supersampled renders. Phong materials, the example's
// light rig (warm key with a hard shadow, high cool ambient, tight warm spot), solid dark background.
import { clamp, dot, float, floor, Fn, max, select, sign, smoothstep, step, uniform, vec3, vec4 } from 'three/tsl'
import { MeshPhongNodeMaterial } from 'three/webgpu'
import { Color, Sphere } from 'three'
import { registerStyle } from './registry.js'
import { GroundShadow } from './shared/groundShadow.js'
import { sourceAlphaNode, sourceColorNode, StyleMaterialCache } from './shared/material.js'
import { StyleBackground } from './shared/background.js'
import { StyleLightRig } from './shared/softLight.js'
import { StyleUniforms } from './shared/uniforms.js'
import { PixelGrid, viewDistance } from './pixel/grid.js'
import { FIRST_OUTLINE_ID } from '../../post/outline.js'
import type { AnyNode, StyleEnv, StyleFactory } from './types.js'

type N = AnyNode

/** World depth that counts as one unit of the example's 0..1 orthographic depth (its scene: ~2 units, depth range 9.9). */
export const depthUnitOf = (radius: number, reach: number): number => Math.max(radius, 0.05) * 5 * reach

/**
 * CPU mirror of the depth term of `pixelEdgeFactor` (depths in depth units): the summed depth rise toward the four
 * neighbours, each minus the slope the surface already has toward the opposite neighbour. A plane seen at a grazing
 * angle rises steadily and gives ~0; the near side of a silhouette gives the jump.
 */
export function pixelDepthJump(z: number, zE: number, zW: number, zN: number, zS: number): number {
  const c = (v: number) => Math.min(1, Math.max(0, v))
  const jump = (a: number, b: number) => c(a - z - Math.max(z - b, 0))
  return jump(zE, zW) + jump(zW, zE) + jump(zN, zS) + jump(zS, zN)
}

/**
 * The example's edge rule on the cell grid: returns the colour multiplier (1 − depthEdge × strength on the near side
 * of a depth jump, else 1 + normalEdge × strength on the bright side of a crease).
 */
export function pixelEdgeFactor(grid: PixelGrid, ids: N, idsDepth: N, frame: N, depthUnit: N, normalStrength: N, depthStrength: N): N {
  return Fn(() => {
    const cell = grid.cell()
    const sampleZ = (dx: number, dy: number): N => viewDistance(idsDepth.sample(grid.uvOf(cell, dx, dy)).x, frame).div(depthUnit)
    const sampleN = (dx: number, dy: number): N => {
      const v = ids.sample(grid.uvOf(cell, dx, dy)).xyz
      return select(dot(v, v).greaterThan(0.25), v.normalize(), vec3(0, 0, 0))
    }
    const z = sampleZ(0, 0).toVar()
    const n = sampleN(0, 0).toVar()
    const zE = sampleZ(1, 0).toVar()
    const zW = sampleZ(-1, 0).toVar()
    const zN = sampleZ(0, -1).toVar()
    const zS = sampleZ(0, 1).toVar()
    // The example's rule sums the depth rise toward each neighbour. Under a perspective camera a plane seen at a grazing
    // angle (the soft-shadow catcher, a floor) rises steadily from cell to cell and the whole far part of it read as a
    // "depth edge" (a dark band at the top of each cell). The rise expected from the opposite neighbour (the surface's
    // own slope) is subtracted first, so only real jumps count.
    const jump = (a: N, b: N): N => clamp(a.sub(z).sub(max(z.sub(b), 0)), 0, 1)
    const diff = jump(zE, zW).add(jump(zW, zE)).add(jump(zN, zS)).add(jump(zS, zN))
    // Only content darkens: the ground catcher and the flat shadow draw into the id pass as background (id < 2).
    const content = step(FIRST_OUTLINE_ID - 0.5, ids.sample(grid.uvOf(cell)).w)
    const dei = floor(smoothstep(0.01, 0.02, diff).mul(2)).div(2).mul(content).toVar()
    const neighbour = (dx: number, dy: number, zn: N): N => {
      const nn = sampleN(dx, dy)
      const depthIndicator = clamp(sign(zn.sub(z).mul(0.25).add(0.0025)), 0, 1)
      const normalIndicator = clamp(smoothstep(-0.01, 0.01, dot(n.sub(nn), vec3(1, 1, 1))), 0, 1)
      return float(1).sub(dot(n, nn)).mul(depthIndicator).mul(normalIndicator)
    }
    const sum = neighbour(0, 1, zS).add(neighbour(0, -1, zN)).add(neighbour(-1, 0, zW)).add(neighbour(1, 0, zE))
    const hasNormal = step(0.5, dot(n, n))
    const nei = step(0.1, sum).mul(hasNormal)
    return select(dei.greaterThan(0), float(1).sub(dei.mul(depthStrength)), nei.mul(normalStrength).add(1))
  })()
}

export const createPixelStyle: StyleFactory = (ctx) => {
  const u = new StyleUniforms(ctx.def.params, ctx.params)
  let params = ctx.params
  const rig = new StyleLightRig(ctx.def.lights ?? [], ctx.params, ctx.quality)
  const ground = new GroundShadow()
  const background = new StyleBackground()
  const grid = new PixelGrid(ctx.frame)
  const depthUnit = uniform(depthUnitOf(1, 1))
  let radius = 1
  let flat = ctx.params['material.flat'] === true
  const materials = new StyleMaterialCache((src) => {
    const m = new MeshPhongNodeMaterial()
    const base = sourceColorNode(src)
    m.colorNode = base
    m.shininessNode = max(u.float('material.shininess'), 0.0001)
    m.specularNode = vec3(u.float('material.specular'))
    m.emissiveNode = base.mul(u.float('material.emissive'))
    if (src.map || src.transparent) m.opacityNode = sourceAlphaNode(src)
    m.flatShading = flat
    return m
  })
  const apply = (next = ctx.params, env: StyleEnv = ctx.env) => {
    params = next
    u.write(next)
    rig.update(next)
    background.update(next)
    grid.size.value = Number(next['post:pixel.size'] ?? 6)
    grid.aligned = next['post:pixel.aligned'] !== false
    depthUnit.value = depthUnitOf(radius, Number(next['post:pixel.depthScale'] ?? 1))
    ground.setMode(env.effective.shadow)
    const bg = new Color(env.background.color)
    const dark = new Color(env.background.dark)
    const flatTone = bg.clone().lerp(dark, env.effective.shadowStrength)
    ground.setTones([flatTone.r, flatTone.g, flatTone.b], [dark.r, dark.g, dark.b], env.effective.shadowStrength)
    const nextFlat = next['material.flat'] === true
    if (nextFlat !== flat) {
      flat = nextFlat
      for (const m of materials.values()) {
        m.flatShading = flat
        m.needsUpdate = true
      }
    }
  }
  apply()
  return {
    materialFor: (src) => materials.get(src),
    lights: rig.objects,
    ground: ground.object,
    backgroundNode: background.node,
    post: ({ color, ids, idsDepth, frame }) => {
      const texel = color.sample(grid.uvOf(grid.cell()))
      const k = pixelEdgeFactor(grid, ids, idsDepth, frame, depthUnit, u.float('post:pixel.normalEdge'), u.float('post:pixel.depthEdge'))
      return vec4(texel.rgb.mul(k), texel.a)
    },
    update: (next, _look, env) => apply(next, env),
    setTime: () => {},
    setQuality: (q) => rig.setQuality(q),
    attach: (content) => {
      rig.fit(content)
      ground.setContent(content)
      const s = content.bounds.isEmpty() ? new Sphere() : content.bounds.getBoundingSphere(new Sphere())
      radius = Math.max(s.radius, 0.25)
      if (content.bounds.isEmpty()) grid.anchorPoint.set(0, 0.5, 0)
      else grid.anchorPoint.copy(s.center)
      depthUnit.value = depthUnitOf(radius, Number(params['post:pixel.depthScale'] ?? 1))
    },
    frame: (f) => {
      rig.frame(f)
      ground.setLight(f.keyDirection)
      ground.update()
      grid.anchor(f, Number(params['post:pixel.size'] ?? 6))
    },
    dispose: () => {
      materials.clear()
      rig.dispose()
      ground.dispose()
    },
  }
}

registerStyle('pixel', createPixelStyle)
