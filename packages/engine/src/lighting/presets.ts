import type { Vec3 } from '../schema/common.js'
import type { LightingPresetId } from '../schema/scene.js'

export interface LightDef {
  type: 'directional' | 'hemisphere' | 'ambient' | 'spot'
  color: string
  /** hemisphere only */
  groundColor?: string
  intensity: number
  position?: Vec3
  /** defaults to the origin */
  target?: Vec3
  /** spot cone half-angle, degrees */
  angle?: number
  castShadow?: boolean
}

const dir = (color: string, intensity: number, position: Vec3): LightDef => ({
  type: 'directional',
  color,
  intensity,
  position,
})

/** Light rigs by id. Positions are scene units; intensities are for three's physically based lights. */
export const LIGHTING_PRESETS: Record<LightingPresetId, { label: string; lights: LightDef[] }> = {
  studio: {
    label: 'Studio',
    lights: [
      dir('#ffffff', 3, [3, 4, 2]),
      dir('#dfe8ff', 1, [-4, 2, 1]),
      dir('#ffffff', 2, [0, 3, -4]),
      { type: 'hemisphere', color: '#ffffff', groundColor: '#444444', intensity: 0.4 },
    ],
  },
  softbox: {
    label: 'Softbox',
    lights: [
      { type: 'hemisphere', color: '#ffffff', groundColor: '#8a8a8a', intensity: 1.2 },
      { type: 'spot', color: '#ffffff', intensity: 2, position: [0, 5, 2], angle: 60 },
    ],
  },
  rim: {
    label: 'Rim',
    lights: [
      dir('#ffffff', 3, [3, 2, -3]),
      dir('#ffffff', 3, [-3, 2, -3]),
      { type: 'ambient', color: '#ffffff', intensity: 0.15 },
    ],
  },
  flat: {
    label: 'Flat',
    lights: [
      { type: 'ambient', color: '#ffffff', intensity: 1 },
      { type: 'hemisphere', color: '#ffffff', groundColor: '#999999', intensity: 0.8 },
    ],
  },
  dramatic: {
    label: 'Dramatic',
    lights: [
      { type: 'spot', color: '#ffffff', intensity: 6, position: [2, 5, 1], angle: 25 },
      { type: 'ambient', color: '#ffffff', intensity: 0.05 },
    ],
  },
  outdoor: {
    label: 'Outdoor',
    lights: [
      { type: 'directional', color: '#fff2d6', intensity: 4, position: [5, 8, 3], castShadow: true },
      { type: 'hemisphere', color: '#bcd8ff', groundColor: '#6b5a45', intensity: 0.8 },
    ],
  },
  none: { label: 'None', lights: [] },
}
