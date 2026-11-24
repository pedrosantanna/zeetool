import { illustrationTones } from '../../../lighting/illustration.js'
import type { StyleEnv } from '../types.js'
import type { GroundShadow } from './groundShadow.js'

/**
 * Ground tones derived from the background, as the illustration look does it: the flat shadow is the background's
 * own shade tone pulled toward its dark tone by `ks`; the contact blob and shadow catcher use the dark tone.
 */
export function applyBackgroundGroundTones(ground: GroundShadow, env: StyleEnv, opts: { shade?: number; tint?: number; ks?: number; contactOpacity?: number } = {}): void {
  const tones = illustrationTones(env.background.color, env.background.dark, opts)
  ground.setTones(tones.shadow, tones.dark, opts.contactOpacity ?? 0.55)
}
