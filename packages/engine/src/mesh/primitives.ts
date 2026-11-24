import { BoxGeometry, CylinderGeometry, type BufferGeometry, PlaneGeometry, SphereGeometry, TorusGeometry } from 'three'
import type { PrimitiveKind, Vec3 } from '../schema/common.js'

const DEFAULT_SIZE = [1, 1, 1] as const
const DEFAULT_SEGMENTS = 32

/**
 * Primitive `size` mapping (default [1,1,1]; `segments` default 32, used by sphere/cylinder/torus):
 * - box:      width = size[0], height = size[1], depth = size[2]
 * - sphere:   radius = size[0] / 2
 * - cylinder: radiusTop = radiusBottom = size[0] / 2, height = size[1]
 * - plane:    width = size[0], height = size[1]
 * - torus:    radius = size[0] / 2, tube = size[1] / 4
 */
export function primitiveGeometry(source: { primitive: PrimitiveKind; size?: Vec3; segments?: number }): BufferGeometry {
  const [x, y, z] = source.size ?? DEFAULT_SIZE
  const segments = source.segments ?? DEFAULT_SEGMENTS
  switch (source.primitive) {
    case 'box':
      return new BoxGeometry(x, y, z)
    case 'sphere':
      return new SphereGeometry(x / 2, segments, Math.max(2, Math.round(segments / 2)))
    case 'cylinder':
      return new CylinderGeometry(x / 2, x / 2, y, segments)
    case 'plane':
      return new PlaneGeometry(x, y)
    case 'torus':
      return new TorusGeometry(x / 2, y / 4, Math.max(3, Math.round(segments / 2)), segments)
  }
}
