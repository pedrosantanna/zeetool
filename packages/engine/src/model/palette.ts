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

// ---------------------------------------------------------------------------------------------
// Named palettes for styles (kit.palette(style), `adapt` snapColors, the zee-style skill)
// ---------------------------------------------------------------------------------------------

const upper = (list: readonly string[]): readonly string[] => Object.freeze(list.map((c) => c.toUpperCase()))

/** One hue at three tones (top, light side, dark side), the poster logic: `[light, mid, dark]`. */
const POSTER_HUES: readonly (readonly [string, string, string])[] = [
  ['#FF6B4A', '#D6401F', '#8E2410'],
  ['#FFC83D', '#E39A0B', '#9A6204'],
  ['#3FC1A5', '#1F8F7A', '#0F5B4E'],
  ['#4F7BFF', '#2B4FD6', '#1A2F8A'],
  ['#C06BFF', '#8F3FD6', '#5A2090'],
]

/**
 * Built-in palettes by name (`#RRGGBB`, first colour = the dominant or paper colour where a style has one). The
 * names are what `adapt: [{ op: 'snapColors', palette: '<name>' }]` and the style fit data refer to.
 */
export const NAMED_PALETTES: Readonly<Record<string, readonly string[]>> = Object.freeze({
  illustration: upper([
    PALETTE.indigo[500], PALETTE.indigo[300], PALETTE.peach[300], PALETTE.peach[500], PALETTE.pistachio[300], PALETTE.pistachio[500],
    PALETTE.butter[200], PALETTE.butter[500], PALETTE.lavender[300], PALETTE.lavender[500], PALETTE.biscuit.bg, PALETTE.biscuit.card,
    PALETTE.biscuit.muted, PALETTE.biscuit.mutedFg, PALETTE.biscuit.fg,
  ]),
  'lineart-blue': upper(['#FFFFFF', '#2B50D8', '#F2B632', '#E8503A', '#38A88A', '#8C6BD8', '#6FB7E9', '#F29BB5']),
  'grain-poster': upper(['#D7261E', '#F6EFE2', '#141414', '#E3A586', '#2F4B8E', '#F2B632']),
  'toon-6': upper(['#E85D4A', '#F2A541', '#F4D35E', '#5DB483', '#4A8FE7', '#7B5EA7']),
  'pixel-16': upper([
    '#14121C', '#3B3A5A', '#6E6C8E', '#B4B2CE', '#F4F1E8', '#9B2C3A', '#E0533F', '#F29A4B',
    '#F4D35E', '#7FB05A', '#2F7D5B', '#2B5C8A', '#4F9DD9', '#7E5FA8', '#C98BB9', '#8A5A3C',
  ]),
  'retro-16': upper([
    '#101010', '#4A4A4A', '#8C8C8C', '#D8D8D8', '#7A1F1F', '#C0452B', '#E39A3B', '#E8D36A',
    '#4C7A34', '#9CB85A', '#2D5C7A', '#6FA8C9', '#5B3A7A', '#B07AB8', '#6B4A2B', '#C9A27A',
  ]),
  'pc98-16': upper([
    '#000000', '#FFFFFF', '#2A2A66', '#5A5AD0', '#B02A2A', '#FF6A6A', '#2A7A2A', '#7AE07A',
    '#B0702A', '#FFC07A', '#702A7A', '#E07AE0', '#2A7A7A', '#7AE0E0', '#7A7A7A', '#C0C0C0',
  ]),
  'subsurface-warm': upper(['#F2B8A0', '#E08A6E', '#B8553F', '#FFE3C8', '#6B2E2A']),
  'vinyl-coral': upper(['#FF6F59', '#F5C6A5', '#7A4B3A', '#FFFFFF', '#2B2D42', '#FFD3C9']),
  'pastel-clay': upper(['#F4C7C3', '#F6DDB4', '#D9E6B8', '#BFE3DC', '#C9C3EE', '#EAD3E8', '#E7E1DA']),
  'felt-warm': upper(['#E9B48E', '#8A5A3C', '#4F7A4B', '#C73E3A', '#F0E1C8', '#3B2A22']),
  'lowpoly-6': upper([
    '#D9D9D9', '#C7C7C7', '#E4572E', '#A63A1F', '#F2B632', '#B8801A', '#3FA796', '#277367', '#4F7BFF', '#2D4BB0', '#7D5BD6', '#4F3592',
  ]),
  'poster-5x3': upper([...POSTER_HUES.flat(), '#141414', '#F4ECDC']),
  'riso-coral-navy-plum': upper(['#F4EFE6', '#FF6F61', '#1F2A5C', '#7A3B69']),
  'riso-blue-yellow-red': upper(['#F4EFE6', '#2B50D8', '#FFD23F', '#E8503A']),
  'riso-teal-orange-black': upper(['#F4EFE6', '#1E9C8F', '#FF8A3D', '#1A1714']),
  'ink-brown': upper(['#F3ECDD', '#3A2A1E']),
  'hatch-comic': upper(['#F2E8CF', '#1A1714', '#D64933', '#2E86AB', '#F6AE2D', '#6B9080']),
  'wire-duo': upper(['#E3E021', '#2E3324']),
  'hologram-cyan': upper(['#0A1A24', '#00E5FF', '#7FF6FF', '#FFFFFF']),
  'ocean-teal': upper(['#0B3C5D', '#1D7A8C', '#A8D5E2', '#FFF1D0', '#F2A65A', '#9AA7B0']),
})

/** The palette named `name` (a copy), or undefined. */
export function namedPalette(name: string): string[] | undefined {
  const p = Object.hasOwn(NAMED_PALETTES, name) ? NAMED_PALETTES[name] : undefined
  return p ? [...p] : undefined
}
