import type { Vec3 } from '../schema/object.js'

export type CameraPreset = 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom' | 'iso'
export type Projection = 'perspective' | 'orthographic'

const ISO = 1 / Math.sqrt(3)

/** `direction` is the unit vector from the orbit target to the camera; `up` is the camera's up vector. */
export const CAMERA_PRESETS: Record<CameraPreset, { direction: Vec3; up: Vec3 }> = {
  front: { direction: [0, 0, 1], up: [0, 1, 0] },
  back: { direction: [0, 0, -1], up: [0, 1, 0] },
  left: { direction: [-1, 0, 0], up: [0, 1, 0] },
  right: { direction: [1, 0, 0], up: [0, 1, 0] },
  top: { direction: [0, 1, 0], up: [0, 0, -1] },
  bottom: { direction: [0, -1, 0], up: [0, 0, 1] },
  iso: { direction: [ISO, ISO, ISO], up: [0, 1, 0] },
}
