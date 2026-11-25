// Node-safe style fit data: how to build or adapt geometry, palette and scene so content suits a style.
// One file per style under fit/ (kept apart from catalog/ and runtime/); aggregated by ../fit.ts.
import { namedPalette } from '../../model/palette.js'
import type { AdaptOp } from '../../schema/adapt.js'

export type FitSegments = 'lowpoly' | 'medium' | 'smooth'

export interface StyleFit {
  geometry: {
    /** 0 = hard-edged solids, 1 = pillowy, fully rounded forms. */
    roundness: number
    /** Bevel radius relative to the object height (0 = none). */
    bevelRadius: number
    /** Curved parts: `lowpoly` (6-12 radial segments), `medium` (16-32), `smooth` (48+). */
    segments: FitSegments
    /** Smallest feature worth modelling, relative to the object height. */
    minFeature: number
    normals: 'facet' | 'smooth'
    /** Model parts as separate meshes/groups (they get their own outline ids, hatch angles or ink assignment). */
    separateParts: boolean
    notes: string[]
  }
  palette: {
    maxColors: number
    /** Ids of `NAMED_PALETTES` that suit the style, best first. */
    names: string[]
    /** The colours of `names`, resolved (hex lists). */
    suggested: string[][]
    notes: string[]
  }
  scene: {
    projection: 'perspective' | 'orthographic'
    /** Camera elevation above the ground, degrees. */
    elevation: number
    /** Camera azimuth around +Y, degrees (0 = looking from +Z, 45 = from +X+Z). */
    azimuth: number
    /** 35mm-equivalent focal length for perspective cameras. */
    focalLength?: number
    /** Free space around the subject, as a fraction of the frame (0.1 = 10% each side). */
    margin: number
    ground: string
    background: string
    notes: string[]
  }
  /** Ops `zee-tool style --adapt` writes into `adapt`. */
  adapt: AdaptOp[]
  avoid: string[]
}

/** Input of `fit()`: palette given by names, suggested lists are resolved. */
export type StyleFitInput = Omit<StyleFit, 'palette'> & { palette: { maxColors: number; names: string[]; notes: string[] } }

export function fit(input: StyleFitInput): StyleFit {
  const suggested = input.palette.names.map((n) => {
    const p = namedPalette(n)
    if (!p) throw new Error(`style fit: unknown palette "${n }"`)
    return p
  })
  return { ...input, palette: { ...input.palette, suggested } }
}

/** Focal length (35mm equivalent) to the vertical field of view in degrees (24 mm sensor height). */
export const focalToFov = (focal: number): number => (2 * Math.atan(12 / focal) * 180) / Math.PI
