// The illustration palette: the colour ramps of the Snuffle design system (docs/develop/design-system/colour.md
// in the maintainer's reference), used by the code-modeled objects (`*.model.js`) through `kit.palette`.
// Pure data, no three.js: exported from the engine root.
import { LOOK_DARK_ON_DARK, LOOK_INK } from '../schema/look.js'

/** Steps of every colour ramp, lightest (50) to darkest (900). */
export const RAMP_STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900] as const
export type RampStep = (typeof RAMP_STEPS)[number]
/** One hue in ten steps, `#RRGGBB`. */
export type ColorRamp = Readonly<Record<RampStep, string>>

function ramp(colors: readonly string[]): ColorRamp {
  if (colors.length !== RAMP_STEPS.length) throw new Error(`a ramp needs ${RAMP_STEPS.length} colours`)
  return Object.freeze(Object.fromEntries(RAMP_STEPS.map((step, i) => [step, colors[i]!]))) as ColorRamp
}

/** The neutral ramp: page, card and text tones in a light and a dark theme. */
export interface BiscuitTones {
  bg: string
  card: string
  muted: string
  mutedFg: string
  fg: string
  darkBg: string
  darkCard: string
  darkMuted: string
  darkMutedFg: string
  darkFg: string
}

export interface IllustrationPalette {
  indigo: ColorRamp
  peach: ColorRamp
  pistachio: ColorRamp
  butter: ColorRamp
  lavender: ColorRamp
  biscuit: Readonly<BiscuitTones>
}

export const PALETTE: Readonly<IllustrationPalette> = Object.freeze({
  indigo: ramp(['#F4F6FF', '#E8ECFF', '#D1D8FF', '#B5BFFF', '#96A2FF', '#7982FF', '#5F63E8', '#494AC0', '#3D35B8', '#222169']),
  peach: ramp(['#FDF5F2', '#F9E9E4', '#F2D3C9', '#FFB59E', '#D69B88', '#C17F6B', '#A6634E', '#864B39', '#663627', '#462318']),
  pistachio: ramp(['#F5F8F1', '#E9F0E1', '#C9EBA2', '#B8CDA1', '#9BB57C', '#809E5C', '#65833E', '#4D682A', '#384D1A', '#24340E']),
  butter: ramp(['#F9F7F0', '#FFE7A0', '#E4DAC0', '#D2C49A', '#BCAA73', '#A69050', '#8B752F', '#6F5C1A', '#53430D', '#382C04']),
  lavender: ramp(['#F7F6FD', '#EDEBF8', '#DCD6F1', '#CDBDFF', '#AEA2D6', '#9687C3', '#7C6CA8', '#625388', '#483C67', '#302747']),
  biscuit: Object.freeze({
    bg: '#F4F1ED',
    card: '#FFFFFF',
    muted: '#E5E2DE',
    mutedFg: '#59534D',
    fg: '#100A06',
    darkBg: '#0B0C0D',
    darkCard: '#252627',
    darkMuted: '#323334',
    darkMutedFg: '#AAABAD',
    darkFg: '#FAFAFB',
  }),
})

/** Outline ink of the illustration style (the look's `LOOK_INK`). */
export const INK = LOOK_INK

/** A background for illustrations, with the dark tone of its own hue that shade and shadow mix toward. */
export interface IllustrationBackground {
  id: string
  name: string
  color: string
  dark: string
}

/**
 * The reference backgrounds, default first (Indigo 400): the one list of illustration backgrounds. Each entry is a
 * ready `look.background` (`{ color, dark }`); the dark tones are the look's `LOOK_INK` and `LOOK_DARK_ON_DARK`
 * (indigo 900) or the 800 step of the background's own hue. The reference's theme-following "Canvas" entry is left out.
 */
export const ILLUSTRATION_BACKGROUNDS: readonly IllustrationBackground[] = Object.freeze([
  { id: 'indigo400', name: 'Indigo 400', color: PALETTE.indigo[400], dark: LOOK_DARK_ON_DARK },
  { id: 'biscuit', name: 'Biscuit', color: PALETTE.biscuit.bg, dark: LOOK_INK },
  { id: 'butter', name: 'Butter 100', color: PALETTE.butter[100], dark: PALETTE.butter[800] },
  { id: 'peach', name: 'Peach 100', color: PALETTE.peach[100], dark: PALETTE.peach[800] },
  { id: 'pistachio', name: 'Pistachio 200', color: PALETTE.pistachio[200], dark: PALETTE.pistachio[800] },
  { id: 'lavender', name: 'Lavender 200', color: PALETTE.lavender[200], dark: PALETTE.lavender[800] },
  { id: 'indigo', name: 'Indigo 800', color: PALETTE.indigo[800], dark: LOOK_DARK_ON_DARK },
  { id: 'dark', name: 'Stone dark', color: PALETTE.biscuit.darkBg, dark: LOOK_DARK_ON_DARK },
])

/** The background with `id`, as a `look.background` value; undefined for an unknown id. */
export function illustrationBackground(id: string): { color: string; dark: string } | undefined {
  const b = ILLUSTRATION_BACKGROUNDS.find((x) => x.id === id)
  return b ? { color: b.color, dark: b.dark } : undefined
}
