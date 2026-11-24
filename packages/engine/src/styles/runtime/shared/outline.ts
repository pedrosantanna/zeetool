// Outlines for styles. The Stage draws the look outline (`effective.outline`, parameters `outline.*`) for every
// style after its post stage, so most styles only tune those parameters. A style that draws its own lines in `post`
// (e.g. a one-low-res-pixel outline) samples `PostInput.ids` with the building blocks below and turns `outline.on` off.
import type { EffectiveLook } from '../../params.js'
import type { OutlineSettings } from '../../../post/outline.js'

export { assignOutlineIds, FIRST_OUTLINE_ID, outlineComposite, createOutlineUniforms, writeOutlineSettings, writeOutlineFrame, type OutlineSettings, type OutlineUniforms } from '../../../post/outline.js'
export { creaseCos, outlinePixels, outlineRadius, pixelWorldSize, MAX_OUTLINE_RADIUS } from '../../../post/outlineMath.js'

/** Outline settings in effect for a look, or null when off. */
export function outlineSettingsOf(effective: EffectiveLook): OutlineSettings | null {
  const o = effective.outline
  return o.enabled ? { width: o.width, crease: o.crease, color: o.color } : null
}
