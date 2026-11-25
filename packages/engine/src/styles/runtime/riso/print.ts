// Print building blocks shared by the riso, ink and hatch styles (TSL, browser-only).
//
// Lighting: a Lambert material lit only by the style's rig (white albedo). Its output, × π, is the light amount
// L = Σ intensity × max(N·L, 0) × shadow (+ ambient), with real shadow-map self-shadowing; the style's `outputNode`
// turns L and the source colour into what it prints. Patterns are functions of the output-pixel coordinate (screen
// position / pixelScale) and of uniforms that never change with time, so a still camera gives the same frame every
// frame, and the viewport and a supersampled render show the same dot and line size.
import { clamp, cos, float, luminance, output, pow, screenCoordinate, vec2, vec3 } from 'three/tsl'
import { MeshLambertNodeMaterial } from 'three/webgpu'
import { sourceAlphaNode, sourceColorNode } from '../shared/material.js'
import type { AnyNode, StyleFrameUniforms, StyleSource } from '../types.js'

type N = AnyNode

/**
 * A node material lit by the style rig that prints through `build(L, base, alpha)` (returns a vec4). `base` is the
 * source colour (colour × map × vertex colours, linear); skinning and morphs stay automatic.
 */
export function printMaterial(src: StyleSource, build: (light: N, base: N, alpha: N) => N, tag: string): MeshLambertNodeMaterial {
  const m = new MeshLambertNodeMaterial()
  m.colorNode = vec3(1, 1, 1)
  const alpha = sourceAlphaNode(src)
  m.opacityNode = alpha
  const base = sourceColorNode(src)
  m.outputNode = build(luminance(output.rgb).mul(Math.PI), base, output.a)
  m.userData.zeePreset = tag
  return m
}

/** Output-pixel coordinate of the fragment (device px / pixelScale): the grid every pattern is drawn on. */
export const outputPx = (frame: StyleFrameUniforms): N => screenCoordinate.xy.div(frame.pixelScale)

/**
 * Cosine spot function of a rotated screen of `cell` px: 1 at the dot centres, 0 between them. Continuous across
 * cells (no `fract`), so its derivative is a clean anti-aliasing width. Ink where `coverage > 1 − spot`.
 */
export function spot(p: N, cell: N, angle: N): N {
  const c = cos(angle)
  const s = angle.sin()
  const q = vec2(p.x.mul(c).add(p.y.mul(s)), p.y.mul(c).sub(p.x.mul(s))).div(cell).mul(Math.PI * 2)
  return float(0.5).add(cos(q.x).add(cos(q.y)).mul(0.25))
}

/**
 * Ink opacity as seen on paper: compositing runs in linear light, where a 90% ink still leaks 10% paper and reads
 * washed out; this maps a perceptual (sRGB-like) opacity to the linear mix factor, so 0.9 looks like 90% ink.
 */
export const inkOpacity = (k: N): N => float(1).sub(pow(clamp(float(1).sub(k), 0, 1), 2.2))
