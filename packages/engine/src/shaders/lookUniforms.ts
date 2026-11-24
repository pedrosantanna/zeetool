import { Color, Vector3 } from 'three'
import { uniform } from 'three/tsl'
import type { UniformNode } from 'three/webgpu'
import { illustrationTones, lightDirection } from '../lighting/illustration.js'
import { LOOK_DEFAULTS, LOOK_INK } from '../schema/look.js'
import { PALETTE } from '../model/palette.js'

/**
 * Uniforms of the view look that every illustration-style material reads. The Stage owns one set and
 * writes it from `setLook` and every frame (light following the camera, pixel size for screen-space widths);
 * materials built without a Stage read `defaultLookUniforms()`.
 */
export interface LookUniforms {
  /** World-space unit vector toward the key light. */
  lightDir: UniformNode<'vec3'>
  /** Background hue at full brightness (linear); materials mix it toward white by their `tint`. */
  hue: UniformNode<'color'>
  /** Dark tone of the background (linear) that shade and shadow mix toward. */
  dark: UniformNode<'color'>
  /** Device pixels per CSS px (viewport) or per output px (renders): pixel ratio × render supersample. */
  pixelScale: UniformNode<'float'>
  /** World size of one device pixel: orthographic constant… */
  px0: UniformNode<'float'>
  /** …or perspective factor × view distance. */
  pxK: UniformNode<'float'>
  /** 1 for an orthographic camera, 0 for perspective. */
  ortho: UniformNode<'float'>
}

/** Background of the defaults when no Stage writes the uniforms (biscuit ground, ink dark tone). */
const FALLBACK_BACKGROUND = PALETTE.biscuit.bg

export function createLookUniforms(): LookUniforms {
  const l = lightDirection(LOOK_DEFAULTS.light)
  const tones = illustrationTones(FALLBACK_BACKGROUND, LOOK_INK)
  return {
    lightDir: uniform(new Vector3(...l)),
    hue: uniform(new Color().setRGB(...tones.hue)),
    dark: uniform(new Color().setRGB(...tones.dark)),
    pixelScale: uniform(1),
    px0: uniform(0.005),
    pxK: uniform(0.001),
    ortho: uniform(0),
  }
}

let fallback: LookUniforms | null = null

/** Shared uniforms for materials built outside a Stage (previews, tests). */
export function defaultLookUniforms(): LookUniforms {
  return (fallback ??= createLookUniforms())
}
