// Node-safe: pattern ids and mappings, shared by the look schema and the pattern catalog (no other imports).

/** Procedural patterns a part can carry as its base colour, under any surface. */
export const PATTERN_IDS = ['stripes', 'dots', 'checks', 'cross', 'stars', 'flowers', 'waves', 'speckle'] as const
export type PatternId = (typeof PATTERN_IDS)[number]

/**
 * How a pattern's 2D coordinate is found on a part: `uv` (the mesh's texture coordinates), `object` (projected from
 * the part's own space along its dominant normal axis), `limb` (around and along the part's long axis, so stripes
 * follow a leg or a sleeve).
 */
export const PATTERN_MAPPINGS = ['limb', 'object', 'uv'] as const
export type PatternMapping = (typeof PATTERN_MAPPINGS)[number]
