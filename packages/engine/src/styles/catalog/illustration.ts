import type { Vec3 } from '../../schema/common.js'
import { hexToLinear, illustrationTones, ILLUSTRATION_K, ILLUSTRATION_KS, ILLUSTRATION_SHADE, ILLUSTRATION_TINT } from '../../lighting/illustration.js'
import { ILLUSTRATION_BACKGROUNDS, PALETTE } from '../../model/palette.js'
import { LOOK_DEFAULTS, LOOK_INK } from '../../schema/look.js'
import { backgroundParams, boolParam, numParam, outlineParams, selectParam, shadowParams, type StyleDef } from '../params.js'

/**
 * `background.swatch` value that keeps the background in effect (the stage, scene or view background, or the
 * `background.color` / `background.dark` pair): the reference viewer's theme-following "Canvas" entry.
 */
export const ILLUSTRATION_CANVAS = 'canvas'

/** Options of `background.swatch`: Canvas, then every background of the reference viewer with its own dark tone. */
export const ILLUSTRATION_SWATCH_OPTIONS = Object.freeze([
  { value: ILLUSTRATION_CANVAS, label: 'Canvas (stage or colour below)' },
  ...ILLUSTRATION_BACKGROUNDS.map((b) => ({ value: b.id, label: b.name })),
])

/**
 * Ground the illustration shades against: the swatch's colour and dark tone, or `fallback` (the background in effect)
 * for Canvas and unknown ids.
 */
export function illustrationGround(swatch: unknown, fallback: { color: string; dark: string }): { color: string; dark: string; swatch: boolean } {
  const b = typeof swatch === 'string' && swatch !== ILLUSTRATION_CANVAS ? ILLUSTRATION_BACKGROUNDS.find((x) => x.id === swatch) : undefined
  return b ? { color: b.color, dark: b.dark, swatch: true } : { color: fallback.color, dark: fallback.dark, swatch: false }
}

export interface IllustrationSurfaceTones {
  /** Ambient tint (linear): mix(white, background hue, tint). */
  ambient: Vec3
  /** Lit side of `base` (linear): the base colour itself. */
  lit: Vec3
  /** Shaded side of `base` (linear): mix(base × shade × ambient, dark, k). */
  shade: Vec3
  /** Flat cast shadow on the background (linear): mix(background × shade × ambient, dark, ks). */
  shadow: Vec3
  /** Multiply factor of a cast shadow on a model's own ground (linear): mix(ambient × shade, dark, k). */
  shadowMul: Vec3
}

/**
 * Every tone of the reference viewer (`setGround` and the two-tone shader) for one surface colour `base` on a ground
 * `background` with its dark tone, all #rrggbb in, linear out. Node-safe: the tests and the runtime share it.
 */
export function illustrationSurfaceTones(
  base: string,
  background: string,
  dark: string,
  opts: { shade?: number; k?: number; tint?: number; ks?: number } = {},
): IllustrationSurfaceTones {
  const shade = opts.shade ?? ILLUSTRATION_SHADE
  const k = opts.k ?? ILLUSTRATION_K
  const t = illustrationTones(background, dark, { shade, tint: opts.tint ?? ILLUSTRATION_TINT, ks: opts.ks ?? ILLUSTRATION_KS })
  const b = hexToLinear(base)
  const mix = (x: number, y: number, a: number) => x + (y - x) * a
  return {
    ambient: t.ambient,
    lit: b,
    shade: [0, 1, 2].map((i) => mix(b[i]! * shade * t.ambient[i]!, t.dark[i]!, k)) as Vec3,
    shadow: t.shadow,
    shadowMul: [0, 1, 2].map((i) => mix(t.ambient[i]! * shade, t.dark[i]!, k)) as Vec3,
  }
}

/**
 * Two-tone illustration of the Snuffle viewer: lit = base colour; past a hard terminator,
 * shade = mix(base × shade × ambient tint, background dark, k), ambient tint = mix(white, background hue, tint).
 * One virtual key light (the materials are unlit), a flat cast shadow in the background's shade tone pulled toward
 * its dark tone by the shadow strength (multiplied onto a model's own ground), and id/normal/depth ink outlines.
 * The background swatches of the reference each bring their own dark tone, so shade and shadow change colour with
 * the background.
 */
export const illustrationStyle: StyleDef = {
  id: 'illustration',
  label: 'Illustration',
  description: 'Two tones, ink outlines and a flat cast shadow that take their colour from the background.',
  defaults: {
    background: 'auto',
    light: { ...LOOK_DEFAULTS.light },
    shadow: 'flat',
    outline: { ...LOOK_DEFAULTS.outline },
  },
  params: [
    numParam('material', 'shade', 'Shade', ILLUSTRATION_SHADE, 0, 1, 0.01, { primary: true, description: 'Brightness of the shaded side relative to the base colour.' }),
    numParam('material', 'k', 'Dark mix', ILLUSTRATION_K, 0, 1, 0.01, { primary: true, description: 'How far the shade mixes toward the background dark tone.' }),
    numParam('material', 'tint', 'Ambient tint', ILLUSTRATION_TINT, 0, 1, 0.01, { description: 'How much of the background hue tints the shade.' }),
    numParam('material', 'softness', 'Terminator softness', 0, 0, 1, 0.01, { description: '0 is a one-pixel edge between light and shade.' }),
    numParam('light:key', 'azimuth', 'Light azimuth', LOOK_DEFAULTS.light.azimuth, -180, 180, 1, { unit: 'deg', primary: true }),
    numParam('light:key', 'elevation', 'Light elevation', LOOK_DEFAULTS.light.elevation, 1, 90, 1, { unit: 'deg', primary: true }),
    boolParam('light:key', 'follow', 'Light follows camera', LOOK_DEFAULTS.light.followCamera),
    ...outlineParams({ ...LOOK_DEFAULTS.outline, color: LOOK_INK }, ['width']),
    ...shadowParams({ type: 'flat', strength: ILLUSTRATION_KS }, ['flat', 'contact', 'none']),
    selectParam('background', 'swatch', 'Background swatch', ILLUSTRATION_CANVAS, ILLUSTRATION_SWATCH_OPTIONS, {
      primary: true,
      description: 'A reference background with its own dark tone; shade, cast shadow and ambient tint follow it. Canvas keeps the stage background or the colours below.',
    }),
    ...backgroundParams({ color: PALETTE.biscuit.bg, dark: LOOK_INK }, [], ['color']),
  ],
}
