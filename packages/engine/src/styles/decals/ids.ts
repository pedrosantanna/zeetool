// Node-safe: decal shapes, shared by the look schema and the decal runtime (no other imports).

/** Flat marks drawn on a part's face plane (drawn faces: eyes, mouths, cheeks, brows). */
export const DECAL_SHAPES = ['dot', 'ellipse', 'ring', 'arc', 'line'] as const
export type DecalShape = (typeof DECAL_SHAPES)[number]

/** The side of the part a decal is projected on, in the part's own space. */
export const DECAL_SIDES = ['front', 'back', 'left', 'right', 'top'] as const
export type DecalSide = (typeof DECAL_SIDES)[number]
