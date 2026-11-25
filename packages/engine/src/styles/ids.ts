// Node-safe: the style ids, shared by the look schema and the catalog (no other imports, so no cycles).

/** Every style of the catalog, in the order the UI lists them. */
export const STYLE_IDS = [
  'source',
  'illustration',
  'lineart',
  'grain',
  'toon',
  'pixel',
  'retro',
  'dither',
  'subsurface',
  'vinyl',
  'clay',
  'felt',
  'lowpoly',
  'poster',
  'riso',
  'ink',
  'hatch',
  'wire',
  'hologram',
  'ocean',
] as const
export type StyleId = (typeof STYLE_IDS)[number]

/** Old style ids still accepted when parsing; they map to a catalog id. */
export const STYLE_ALIASES: Readonly<Record<string, StyleId>> = Object.freeze({ plush: 'felt' })
/** Ids accepted on input only (parsing maps them through `STYLE_ALIASES`). */
export type LegacyStyleId = 'plush'

export const isStyleId = (v: unknown): v is StyleId => typeof v === 'string' && (STYLE_IDS as readonly string[]).includes(v)

/** The catalog id of `v` (aliases resolved), or null when it names no style. */
export function normalizeStyleId(v: unknown): StyleId | null {
  if (isStyleId(v)) return v
  if (typeof v === 'string' && Object.hasOwn(STYLE_ALIASES, v)) return STYLE_ALIASES[v]!
  return null
}
