// Node-safe CPU side of the sketch tones: the tint ladder (mixed in sRGB like a marker wash on paper, returned linear)
// and a mirror of the shader's tone selection, so tests can check which tone a face gets.
import type { StyleParamValues } from '../../params.js'

type V3 = [number, number, number]

const srgb = (hex: string): V3 => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as V3
const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const mix3 = (a: V3, b: V3, t: number): V3 => [0, 1, 2].map((i) => a[i]! + (b[i]! - a[i]!) * t) as V3
const lin = (c: V3): V3 => c.map(toLinear) as V3
const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
const hex = (v: unknown, d: string) => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v : d)

export interface SketchTones {
  /** Paper, light tint, mid tint, dark step (linear), indexed by the tone index 0..3. */
  ladder: [V3, V3, V3, V3]
  /** Cast-shadow tint (ground and self shadows), linear. */
  shadow: V3
  /** Line ink, linear. */
  ink: V3
}

/**
 * Tones of the sketch for one set of values and paper colour (#rrggbb): tints are paper → wash mixes in sRGB (a wash
 * of marker over paper), the dark step mixes the mid tint toward the ink. All returned linear.
 */
export function sketchTones(values: StyleParamValues, paper: string): SketchTones {
  const p = srgb(hex(paper, '#ffffff'))
  const wash = srgb(hex(values['material.wash'], '#3A8CF0'))
  const ink = srgb(hex(values['material.ink'], '#1A5FE4'))
  const light = mix3(p, wash, clamp01(num(values['material.light'], 0.5)))
  const mid = mix3(p, wash, clamp01(num(values['material.mid'], 0.8)))
  const dark = mix3(mid, ink, clamp01(num(values['material.dark'], 0.6)))
  const shadow = mix3(p, wash, clamp01(num(values['shadow.strength'], 0.8)))
  return { ladder: [lin(p), lin(light), lin(mid), lin(dark)], shadow: lin(shadow), ink: lin(ink) }
}

/** Light score of a face: N·L minus the top-face push (`sky` × how much the face looks up). */
export function sketchScore(normal: V3, light: V3, sky: number): number {
  const ndl = normal[0] * light[0] + normal[1] * light[1] + normal[2] * light[2]
  return ndl - sky * Math.max(0, normal[1])
}

/**
 * Tone index (0 paper, 1 light, 2 mid, 3 dark) of a face, as the shader picks it away from edges: one step below the
 * paper threshold, one more below the shade threshold, plus `albedo` steps for a dark source (perceived lightness
 * below the threshold) and the continuous texture tint, clamped to the ladder.
 */
export function sketchToneIndex(score: number, lightness: number, values: StyleParamValues): number {
  const lit = num(values['material.lit'], 0.35)
  const shade = num(values['material.shade'], 0.02)
  const albedo = num(values['material.albedo'], 1)
  const thr = num(values['material.albedoThreshold'], 0.42)
  const tex = num(values['material.texture'], 0.25)
  let idx = (score < lit ? 1 : 0) + (score < shade ? 1 : 0)
  if (lightness < thr) idx += albedo
  idx += (1 - clamp01(lightness)) * tex
  return Math.min(3, Math.max(0, idx))
}

/** Perceived lightness (0..1) of a linear colour: the luminance taken back toward sRGB with a square root. */
export function perceivedLightness(c: V3): number {
  return Math.sqrt(Math.max(0, 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]))
}
