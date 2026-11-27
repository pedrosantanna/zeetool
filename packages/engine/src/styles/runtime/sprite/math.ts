// Plain-number mirrors of the `sprite` look's rules (tone choice, palette levels, edge classification). The TSL in
// `../sprite.ts` implements the same formulas; the unit tests pin both to these.

export interface SpriteToneRule {
  /** world-space n.y above which a surface is a "top" face */
  top: number
  /** N·L at or above which a surface takes the lightest tone */
  lit: number
  /** N·L at or above which a surface takes the mid tone */
  mid: number
  /** N·L below which a surface takes the fourth, deepest tone (only with 4 tones) */
  deep: number
  /** 3 or 4 */
  tones: number
}

/** Tone index: 0 lightest (top / lit), 1 mid, 2 dark, 3 deepest (4 tones only). */
export function spriteToneIndex(ny: number, ndl: number, rule: SpriteToneRule): 0 | 1 | 2 | 3 {
  if (ny >= rule.top || ndl >= rule.lit) return 0
  if (ndl >= rule.mid) return 1
  if (rule.tones > 3.5 && ndl < rule.deep) return 3
  return 2
}

/** A cast shadow pushes a lit surface down to the dark tone. */
export const spriteShadowed = (index: number): number => Math.max(index, 2)

/** Quantises a 0..1 channel to `levels` evenly spaced values (levels < 2: unchanged). */
export function quantiseLevels(v: number, levels: number): number {
  if (levels < 2) return v
  const k = levels - 1
  return Math.floor(v * k + 0.5) / k
}

export interface EdgeInput {
  /** the pixel is an object pixel */
  object: boolean
  /** neighbour is background */
  neighbourBackground: boolean
  /** neighbour belongs to another outline id */
  otherId: boolean
  /** neighbour is farther from the camera than this pixel */
  neighbourFarther: boolean
}

/** Silhouette rule: an object pixel next to background, or the near side of a depth step between two parts. */
export function isSilhouetteEdge(e: EdgeInput): boolean {
  return e.object && (e.neighbourBackground || (e.otherId && e.neighbourFarther))
}

/** Interior crease on this pixel: same part, normals apart by at least the crease angle, neighbour not a top face. */
export function isCrease(dotNormals: number, creaseCos: number, neighbourIsTop: boolean): boolean {
  return dotNormals < creaseCos && !neighbourIsTop
}

/** Highlight on a top-face pixel whose lower neighbour is a different, non-top face of the same part. */
export function isTopHighlight(selfIsTop: boolean, belowSamePart: boolean, belowIsTop: boolean, dotNormals: number, creaseCos: number): boolean {
  return selfIsTop && belowSamePart && !belowIsTop && dotNormals < creaseCos
}

/** Camera-up in view space dotted with a view-space normal tells whether it is a top face. */
export const isTopNormal = (dotUp: number, threshold: number): boolean => dotUp >= threshold
