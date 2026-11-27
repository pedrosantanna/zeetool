import { z } from 'zod'
import { DECAL_SHAPES, DECAL_SIDES, type DecalShape, type DecalSide } from '../styles/decals/ids.js'
import { normalizeStyleId, STYLE_IDS, type LegacyStyleId, type StyleId } from '../styles/ids.js'
import { SURFACE_KEY_PATTERN } from '../styles/parts.js'
import { PATTERN_IDS, PATTERN_MAPPINGS, type PatternId, type PatternMapping } from '../styles/patterns/ids.js'
import { SURFACE_IDS, type SurfaceId } from '../styles/surfaces/ids.js'

/**
 * View look of an object or scene: shading style, background with the dark tone shade and shadow mix
 * toward, the key light, screen-space outlines and the cast shadow. Node-safe (zod only).
 */
export const LOOK_STYLES = STYLE_IDS
/**
 * A style id. Parsing maps the legacy `plush` to `felt`, so a resolved look never carries it; the type still admits
 * it so code written against the old three-style list keeps compiling (the Stage normalizes it too).
 */
export type LookStyle = StyleId | LegacyStyleId

export const LOOK_SHADOWS = ['flat', 'contact', 'none'] as const
export type LookShadow = (typeof LOOK_SHADOWS)[number]

/** Outline ink of the reference illustrations. */
export const LOOK_INK = '#1a1714'
/** Dark tone for very dark backgrounds (indigo 900). */
export const LOOK_DARK_ON_DARK = '#222169'

export const LOOK_DEFAULTS = {
  style: 'source' as StyleId,
  background: 'auto' as const,
  light: { azimuth: -30, elevation: 62, followCamera: false },
  outline: { enabled: true, width: 1.25, crease: 35, color: LOOK_INK },
  shadow: 'flat' as LookShadow,
}

export interface LookBackground {
  /** #rrggbb */
  color: string
  /** #rrggbb: the tone shade and cast shadow mix toward. */
  dark: string
}

export interface LookLight {
  /** degrees around +Y; 0 points the light from +Z, 90 from +X */
  azimuth: number
  /** degrees above the ground plane */
  elevation: number
  /** keep the light's angle relative to the camera while orbiting */
  followCamera: boolean
}

export interface LookOutline {
  enabled: boolean
  /** CSS px in the viewport; output px in renders */
  width: number
  /** degrees between faces of one part that draw a crease line */
  crease: number
  /** #rrggbb */
  color: string
}

/** A style parameter value (number, boolean, #rrggbb colour or select option). */
export type LookParamValue = number | boolean | string

/** Exploded view: the parts of the content spread along `axis`. */
export interface LookExplode {
  /** 0 = assembled; 1 about doubles the spread of the parts; larger values keep going */
  amount: number
  axis: 'x' | 'y' | 'z'
}

/** A procedural pattern as a part's base colour, under whatever surface the part has. */
export interface LookPattern {
  kind: PatternId
  /** Motif colours as #rrggbb (one to three); the part's own colour stays the ground. */
  colors: string[]
  /** Repeats across the part (along its long axis for `limb`, across its largest side otherwise). */
  scale: number
  /** Rotation of the pattern in degrees. */
  angle: number
  /** 0..1: how much of a cell the motif fills (stripe width, dot size). */
  size: number
  mapping: PatternMapping
  /** Changes the random placement of irregular patterns (speckle, flowers). */
  seed: number
}

/** What a look gives one kind of part (or one named part): a surface, its parameters, a pattern. */
export interface LookSurface {
  /** A surface of the stage's family; absent keeps what a more general entry, or the style itself, gives the part. */
  surface?: SurfaceId
  /** Surface parameters keyed `material.<key>`; only values that differ from the surface defaults are stored. */
  params?: Record<string, LookParamValue>
  pattern?: LookPattern
}

/** A flat mark on a part's face plane (a drawn eye, mouth, brow or cheek), composited into the base colour. */
export interface LookDecal {
  /** The part it is drawn on: a tag (`skin`) or a named part (`skin:head`). */
  on: string
  shape: DecalShape
  side: DecalSide
  /** Centre in the side's plane, -1..1 across the part's bounds (x to the viewer's right, y up). */
  center: [number, number]
  /** Width and height as fractions of the part's bounds on that side. */
  size: [number, number]
  /** Degrees, counter-clockwise. */
  rotation: number
  /** #rrggbb */
  color: string
  /** Stroke width of `ring`, `arc` and `line` as a fraction of the decal's height. */
  stroke: number
  /** Also draw it mirrored across the side's vertical axis (a pair of eyes from one entry). */
  mirror: boolean
}

export interface Look {
  style: LookStyle
  background: LookBackground | 'auto'
  light: LookLight
  outline: LookOutline
  shadow: LookShadow
  /** Style parameters keyed `<group>.<key>` (see the style catalog); only values that differ from the style's defaults are stored. */
  params?: Record<string, LookParamValue>
  /** Exploded view of the parts (object parts, or the instances of a scene); absent or amount 0 = assembled. */
  explode?: LookExplode
  /**
   * Surfaces per part, keyed `default`, a tag (`skin`, `hair`, `garment`, `footwear`, `accessory`, `prop`) or one named
   * part (`garment:sweater`). Entries merge most general first. Absent: every part gets the style's own material.
   */
  surfaces?: Record<string, LookSurface>
  /** Marks drawn on parts (faces). */
  decals?: LookDecal[]
}

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Expected #rrggbb')

const paramValue = z.union([z.number(), z.boolean(), z.string()])

export const lookPatternSchema = z
  .object({
    kind: z.enum(PATTERN_IDS).describe('Pattern: stripes, dots, checks, cross (small crosses, a knit), stars, flowers, waves or speckle.'),
    colors: z.array(hex).min(1).max(3).default(['#ffffff']).describe('Motif colours as #rrggbb (one to three); the part\'s own colour is the ground.'),
    scale: z.number().min(0.25).max(200).default(8).describe('Repeats across the part (along its long axis with the limb mapping).'),
    angle: z.number().min(-180).max(180).default(0).describe('Rotation of the pattern in degrees.'),
    size: z.number().min(0.02).max(0.98).default(0.5).describe('How much of a cell the motif fills: stripe width, dot size.'),
    mapping: z.enum(PATTERN_MAPPINGS).default('limb').describe('"limb" wraps around and along the part\'s long axis; "object" projects from the part\'s own space; "uv" uses the mesh\'s texture coordinates.'),
    seed: z.number().int().min(0).max(9999).default(0).describe('Changes the random placement of irregular patterns.'),
  })
  .strict()

export const lookSurfaceSchema = z
  .object({
    surface: z.enum(SURFACE_IDS).optional().describe('Surface for the part, of the same family as the style (see the surface catalog). Absent keeps what a more general entry or the style gives it.'),
    params: z
      .record(z.string().regex(/^material\.[a-zA-Z0-9]+$/, 'Expected material.<key>'), paramValue)
      .optional()
      .describe('Surface parameters keyed material.<key>; only values that differ from the surface defaults are stored.'),
    pattern: lookPatternSchema.optional().describe('A procedural pattern as the part\'s base colour, under any surface.'),
  })
  .strict()

export const lookDecalSchema = z
  .object({
    on: z.string().regex(SURFACE_KEY_PATTERN, 'Expected a tag or <tag>:<name>').describe('The part it is drawn on: a tag ("skin") or a named part ("skin:head").'),
    shape: z.enum(DECAL_SHAPES).describe('dot, ellipse, ring, arc (a smile; rotate 180 for a frown) or line.'),
    side: z.enum(DECAL_SIDES).default('front').describe('Side of the part it is projected on, in the part\'s own space (front is +Z).'),
    center: z.tuple([z.number().min(-1).max(1), z.number().min(-1).max(1)]).default([0, 0]).describe('Centre on that side, -1..1 across the part\'s bounds (x to the viewer\'s right, y up).'),
    size: z.tuple([z.number().min(0.005).max(2), z.number().min(0.005).max(2)]).default([0.1, 0.1]).describe('Width and height as fractions of the part\'s bounds on that side.'),
    rotation: z.number().min(-180).max(180).default(0).describe('Degrees, counter-clockwise.'),
    color: hex.default(LOOK_INK).describe('Colour as #rrggbb.'),
    stroke: z.number().min(0.02).max(1).default(0.25).describe('Stroke width of ring, arc and line as a fraction of the decal\'s height.'),
    mirror: z.boolean().default(false).describe('Also draw it mirrored left to right (a pair of eyes from one entry).'),
  })
  .strict()

export const lookSchema = z
  .object({
    style: z
      .preprocess((v) => normalizeStyleId(v) ?? v, z.enum(STYLE_IDS))
      .default(LOOK_DEFAULTS.style)
      .describe('Style: material, light rig, ground, background and post together ("source" keeps the materials). See the style catalog; the legacy "plush" reads as "felt".'),
    background: z
      .union([
        z.literal('auto'),
        z
          .object({
            color: hex.describe('Background color as #rrggbb.'),
            dark: hex.describe('Dark tone of the background hue that shade and shadow mix toward, as #rrggbb.'),
          })
          .strict(),
      ])
      .default(LOOK_DEFAULTS.background)
      .describe('"auto" uses the stage background and derives its dark tone; or an explicit { color, dark }.'),
    light: z
      .object({
        azimuth: z.number().min(-360).max(360).default(LOOK_DEFAULTS.light.azimuth).describe('Key light azimuth in degrees around +Y (0 = from +Z, 90 = from +X).'),
        elevation: z.number().min(1).max(90).default(LOOK_DEFAULTS.light.elevation).describe('Key light elevation in degrees above the ground.'),
        followCamera: z.boolean().default(LOOK_DEFAULTS.light.followCamera).describe('Keep the light angle relative to the camera while orbiting.'),
      })
      .strict()
      .default({ ...LOOK_DEFAULTS.light })
      .describe('One key light by azimuth and elevation.'),
    outline: z
      .object({
        enabled: z.boolean().default(LOOK_DEFAULTS.outline.enabled).describe('Draw screen-space outlines.'),
        width: z.number().min(0).max(12).default(LOOK_DEFAULTS.outline.width).describe('Line width in CSS px (output px in renders).'),
        crease: z.number().min(1).max(180).default(LOOK_DEFAULTS.outline.crease).describe('Faces of one part meeting at this angle (degrees) or more draw a crease line.'),
        color: hex.default(LOOK_DEFAULTS.outline.color).describe('Line color as #rrggbb.'),
      })
      .strict()
      .default({ ...LOOK_DEFAULTS.outline })
      .describe('Outlines from object id, normal creases and depth jumps.'),
    shadow: z
      .enum(LOOK_SHADOWS)
      .default(LOOK_DEFAULTS.shadow)
      .describe('Cast shadow: "flat" projects the meshes onto the ground in the background dark tone, "contact" is a soft blob, "none".'),
    params: z
      .record(z.string().regex(/^[a-z]+(:[a-z0-9-]+)?\.[a-zA-Z0-9]+$/, 'Expected <group>.<key>'), z.union([z.number(), z.boolean(), z.string()]))
      .optional()
      .describe('Style parameters keyed <group>.<key> (e.g. "material.shade", "light:key.azimuth", "post:grain.amount"); only values that differ from the style defaults are stored.'),
    explode: z
      .object({
        amount: z.number().min(0).max(4).default(0).describe('0 keeps the parts assembled; 1 about doubles their spread along the axis; up to 4.'),
        axis: z.enum(['x', 'y', 'z']).default('y').describe('Axis the parts spread along, in the object (or scene) space.'),
      })
      .strict()
      .optional()
      .describe('Exploded view: the parts (direct children or userData.part groups of an object, the instances of a scene) spread along an axis in sorted order about the centre. Deterministic; included in renders.'),
    surfaces: z
      .record(z.string().regex(SURFACE_KEY_PATTERN, 'Expected default, a part tag or <tag>:<name>'), lookSurfaceSchema)
      .optional()
      .describe('Surfaces per part. Keys: "default", a tag (skin, hair, garment, footwear, accessory, prop: the text before the colon of a part\'s userData.part) or one named part ("garment:sweater"). Entries merge most general first. Absent: every part gets the style\'s own material.'),
    decals: z.array(lookDecalSchema).max(32).optional().describe('Flat marks drawn on parts, for drawn faces (eyes, mouth, brows, cheeks).'),
  })
  .strict()

/** A complete look with every default filled; `partial` may omit any field. */
export function resolveLook(partial?: Partial<{ [K in keyof Look]: unknown }> | null): Look {
  return lookSchema.parse(partial ?? {}) as Look
}

/** Relative luminance of a #rrggbb color (linearized sRGB, Rec. 709 weights). */
export function hexLuminance(color: string): number {
  const ch = (i: number) => {
    const c = parseInt(color.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * ch(1) + 0.7152 * ch(3) + 0.0722 * ch(5)
}

/** Dark tone for `color` when the look's background is "auto": indigo 900 on very dark grounds, ink otherwise. */
export function autoDarkTone(color: string): string {
  return hexLuminance(color) < 0.1 ? LOOK_DARK_ON_DARK : LOOK_INK
}
