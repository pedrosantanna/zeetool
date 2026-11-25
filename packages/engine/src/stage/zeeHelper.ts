import type { Object3D } from 'three'

/** Name of the child meshes that carry extra hull passes (toon outline); they follow their mesh. */
export const SHELL_NAME = '__zee_shell'
/** Name of the extra meshes a style adds under a content mesh (felt fibre shells, wire layers). */
export const STYLE_EXTRA_NAME = '__zee_style_extra'

/**
 * True for objects the stage or a style added next to the content: toon shells, style extras and anything tagged
 * `userData.zeeHelper`. They are never content: no outline id, no restyling, no animation retiming, not exported.
 */
export function isZeeHelper(o: Object3D): boolean {
  return o.name === SHELL_NAME || o.name === STYLE_EXTRA_NAME || o.userData.zeeHelper === true
}
