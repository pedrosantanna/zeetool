// `hologram`: unlit additive glow on every mesh (the source colour and texture survive as luminance detail): a fresnel
// edge, scanlines and a sweep band in content-height units, flicker and glitch slices that jump sideways in bursts,
// darker back faces; a glowing grid floor with a projector ring; bloom, chromatic shift and a screen scan in post.
// Time is the stage time (`ctx.frame.time`), never the wall clock, so renders and exports are deterministic.
import { CustomBlending, DoubleSide, Mesh, OneFactor, PlaneGeometry, Vector3, AddEquation } from 'three'
import {
  abs,
  cameraPosition,
  clamp,
  dot,
  exp,
  float,
  floor,
  fract,
  frontFacing,
  fwidth,
  length,
  luminance,
  max,
  min,
  mix,
  mod,
  modelWorldMatrix,
  normalize,
  normalWorld,
  positionLocal,
  positionWorld,
  pow,
  screenCoordinate,
  screenUV,
  select,
  smoothstep,
  step,
  uniform,
  varying,
  vec2,
  vec3,
  vec4,
} from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import { hash12 } from './shared/noise.js'
import { sourceAlphaNode, sourceColorNode, StyleMaterialCache } from './shared/material.js'
import { StyleBackground } from './shared/background.js'
import { StyleUniforms } from './shared/uniforms.js'
import { registerStyle } from './registry.js'
import type { AnyNode, StyleFactory } from './types.js'

type N = AnyNode

/** Additive blending on colour and alpha (alpha output keeps the glow; colour is not multiplied by alpha twice). */
function additive(m: MeshBasicNodeMaterial): void {
  m.transparent = true
  m.depthWrite = false
  m.blending = CustomBlending
  m.blendEquation = AddEquation
  m.blendSrc = OneFactor
  m.blendDst = OneFactor
  m.blendEquationAlpha = AddEquation
  m.blendSrcAlpha = OneFactor
  m.blendDstAlpha = OneFactor
}

export const createHologramStyle: StyleFactory = (ctx) => {
  const u = new StyleUniforms(ctx.def.params, ctx.params)
  const f = (id: string): N => u.float(id)
  const c = (id: string): N => u.color(id)
  const t: N = ctx.frame.time
  // Content frame (world): lowest y, height, centre and radius; written by `attach`.
  const yMin: N = uniform(0)
  const height: N = uniform(1)
  const center: N = uniform(new Vector3())
  const radius: N = uniform(1)
  const footprint: N = uniform(0.5)
  const background = new StyleBackground()

  /** 0..1 height of a world y over the content. */
  const heightOf = (y: N): N => y.sub(yMin).div(height)

  /** Signed sideways jump (-1..1) of the slice at normalized height `yn`, 0 outside a burst. */
  const glitchAt = (yn: N): N => {
    const tick = floor(t.mul(f('material.glitchRate')))
    const slice = floor(yn.mul(f('material.glitchSlices')))
    const burst = step(float(1).sub(f('material.glitch').mul(0.55)), hash12(vec2(tick, 7.31)))
    const hit = step(0.62, hash12(vec2(slice, tick.add(0.5))))
    const amount = hash12(vec2(slice.mul(1.7).add(3.1), tick)).sub(0.5).mul(2)
    return burst.mul(hit).mul(amount).mul(step(0.001, f('material.glitch')))
  }

  const materials = new StyleMaterialCache((src) => {
    const m = new MeshBasicNodeMaterial()
    m.side = DoubleSide
    // Glitch: a sideways jump of whole slices, computed from the posed (skinned) vertex height.
    const localY = modelWorldMatrix.mul(vec4(positionLocal, 1)).y
    const g = glitchAt(heightOf(localY))
    m.positionNode = positionLocal.add(vec3(g.mul(f('material.glitchOffset')).mul(height), 0, 0))
    const glitched = varying(abs(g))

    const n = normalize(normalWorld)
    const v = normalize(cameraPosition.sub(positionWorld))
    const fres = pow(float(1).sub(abs(dot(n, v))).max(0), f('material.rimPower'))
    const yn = heightOf(positionWorld.y)
    // Scanlines: lit while the phase is under the thickness, edges anti-aliased.
    const x = yn.mul(f('material.scanDensity')).sub(t.mul(f('material.scanSpeed')))
    const p = fract(x)
    const aa = fwidth(x).max(1e-4)
    const th = f('material.scanThickness')
    const line = float(1).sub(smoothstep(th.sub(aa), th.add(aa), p))
    const scan = mix(float(1).sub(f('material.scanContrast')), float(1), line)
    // Sweep band from below the content to above it.
    const w = f('material.sweepWidth')
    const sy = fract(t.mul(f('material.sweepSpeed'))).mul(w.mul(4).add(1)).sub(w.mul(2))
    const sweep = exp(yn.sub(sy).div(w).pow(2).negate()).mul(f('material.sweepStrength')).mul(f('material.sweep'))
    // Flicker: smoothed per-tick noise plus rare drops.
    const ft = t.mul(f('material.flickerRate'))
    const fi = floor(ft)
    const nz = mix(hash12(vec2(fi, 1.3)), hash12(vec2(fi.add(1), 1.3)), smoothstep(0, 1, fract(ft)))
    const drop = step(0.94, hash12(vec2(fi, 9.7)))
    const flicker = clamp(float(1).sub(f('material.flicker').mul(nz.mul(0.8).add(drop.mul(0.9)))), 0, 1)
    // Source detail: the luminance of the authored colour/texture modulates the glow.
    const base: N = sourceColorNode(src)
    const lum = luminance(base)
    const hue = base.div(max(max(base.r, base.g), max(base.b, 0.04)))
    const detail = mix(float(1), clamp(lum.mul(1.6).add(0.25), 0.15, 1.6), f('material.detail'))
    const side = select(frontFacing, float(1), f('material.backFace'))
    const body = f('material.opacity').mul(detail).add(fres.mul(f('material.rimIntensity')))
    const raw = body.mul(scan).add(sweep.mul(fres.add(0.25)).mul(detail)).mul(flicker).mul(side).mul(f('material.intensity')).mul(glitched.mul(1.2).add(1))
    // Soft knee: stacked additive faces approach, rather than blow past, full brightness.
    const glow = raw.div(raw.mul(0.45).add(1))
    const hot = clamp(fres.mul(f('material.hot')).mul(1.4).add(glitched.mul(0.3)), 0, 1)
    const alpha = src.map || src.transparent ? sourceAlphaNode(src) : float(1)
    m.colorNode = mix(mix(c('material.color'), hue.mul(luminance(c('material.color')).div(max(luminance(hue), 0.05)).min(1.5)), f('material.tint')), vec3(1, 1, 1), hot).mul(glow).mul(alpha)
    m.opacityNode = clamp(glow.mul(0.85), 0, 1).mul(alpha)
    additive(m)
    m.userData.zeePreset = 'hologram'
    return m
  })

  // Grid floor with a projector ring, additive like the hologram; spans `gridExtent` content radii.
  const gridMaterial = new MeshBasicNodeMaterial()
  {
    const xz = positionWorld.xz.sub(center.xz)
    const cell = f('background.gridSize').mul(height).max(1e-3)
    const q = xz.div(cell)
    const gl = abs(fract(q.sub(0.5)).sub(0.5)).div(fwidth(q).max(1e-4))
    const line = float(1).sub(min(min(gl.x, gl.y), 1))
    const r = length(xz)
    const fade = float(1).sub(smoothstep(0.15, 1, r.div(radius.mul(f('background.gridExtent')))))
    const rr = r.div(footprint)
    const ring = exp(rr.sub(1).div(0.035).pow(2).negate())
      .add(exp(rr.sub(1).div(0.22).pow(2).negate()).mul(0.3))
      .add(float(1).sub(smoothstep(0, 1, rr)).mul(0.12))
      .mul(f('background.ring'))
    const v = line.mul(f('background.gridOpacity')).mul(fade).add(ring).mul(f('background.grid'))
    gridMaterial.colorNode = c('material.color').mul(v)
    gridMaterial.opacityNode = clamp(v, 0, 1)
    additive(gridMaterial)
  }
  const grid = new Mesh(new PlaneGeometry(1, 1), gridMaterial)
  grid.name = '__zee_style_ground'
  grid.rotation.x = -Math.PI / 2
  grid.userData.zeeHelper = true
  grid.userData.noShadow = true
  grid.renderOrder = -1
  grid.raycast = () => {}

  const bloomNodes: { dispose(): void }[] = []
  let params = ctx.params
  let span0 = 0
  const fitGrid = () => {
    const span = span0 * Math.max(Number(params['background.gridExtent'] ?? 3), 1)
    grid.scale.set(Math.max(span, 1e-3), Math.max(span, 1e-3), 1)
  }
  const apply = (values: typeof ctx.params) => {
    params = values
    u.write(values)
    background.update(values)
    grid.visible = values['background.grid'] !== false
    fitGrid()
  }
  apply(ctx.params)

  return {
    materialFor: (src) => {
      // The cache copies the source's side/transparency onto the material; the hologram needs its own.
      const m = materials.get(src)
      m.side = DoubleSide
      additive(m)
      return m
    },
    lights: [],
    ground: grid,
    backgroundNode: background.node,
    post: ({ color, frame }) => {
      const uv = screenUV
      const off = uv.sub(0.5).mul(2).mul(f('post:chroma.amount')).mul(frame.pixelScale).div(frame.resolution.x).mul(f('post:chroma.on'))
      const shifted = vec4(color.sample(uv.add(off)).r, color.g, color.sample(uv.sub(off)).b, color.a)
      const b = bloom(color, f('post:bloom.strength'), f('post:bloom.radius'), f('post:bloom.threshold'))
      bloomNodes.push(b as unknown as { dispose(): void })
      const glow = b.rgb.mul(f('post:bloom.on'))
      const row = floor(screenCoordinate.y.div(frame.pixelScale))
      const crt = float(1).sub(f('post:crt.strength').mul(step(mod(row, f('post:crt.period')), 0.5)).mul(float(1).sub(frame.transparent)))
      const rgb = shifted.rgb.add(glow).mul(crt)
      // The glow keeps its alpha in transparent renders; bloom's dim tail fades out (soft knee from 6 % to 20 %), or its
      // near-invisible haze would veil the whole frame.
      const glowA = clamp(luminance(glow).mul(1.5), 0, 1)
      const a = max(shifted.a, glowA.mul(smoothstep(0.06, 0.2, glowA)))
      return vec4(rgb, a)
    },
    update: (next) => apply(next),
    setTime: () => {},
    setQuality: () => {},
    attach: (content) => {
      const b = content.bounds
      if (b.isEmpty()) return
      const size = b.getSize(new Vector3())
      const mid = b.getCenter(new Vector3())
      yMin.value = b.min.y
      height.value = Math.max(size.y, 1e-3)
      ;(center.value as Vector3).copy(mid)
      const rad = Math.max(size.length() / 2, 0.25)
      radius.value = rad
      footprint.value = Math.max(Math.max(size.x, size.z) * 0.6, 0.2)
      span0 = rad * 2.2
      fitGrid()
      grid.position.set(mid.x, content.groundY + 0.001, mid.z)
    },
    dispose: () => {
      materials.clear()
      gridMaterial.dispose()
      grid.geometry.dispose()
      grid.removeFromParent()
      for (const b of bloomNodes) b.dispose()
      bloomNodes.length = 0
    },
  }
}

registerStyle('hologram', createHologramStyle)
