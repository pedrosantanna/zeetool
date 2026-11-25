// Low-resolution pixel grid shared by the `pixel`, `retro` and `dither` styles. The grid is defined in OUTPUT pixels:
// a cell is `size` output px wide, i.e. `size × pixelScale` device px (pixelScale = DPR in the viewport, the
// supersample in renders), so the viewport and a 4× supersampled render show the same cells over the same image.
// The post stage point-samples the full-resolution scene pass at each cell centre (no second scene render), which is
// what a nearest-upscaled low-resolution render looks like.
import { Vector2, Vector3, type Camera } from 'three'
import { floor, perspectiveDepthToViewZ, orthographicDepthToViewZ, screenCoordinate, screenSize, select, uniform, vec2 } from 'three/tsl'
import type { AnyNode, StyleFrame, StyleFrameUniforms } from '../types.js'

type N = AnyNode

// ---------------------------------------------------------------------------------------------
// Plain math (mirrored by the TSL below; unit-tested for Review Focus 5)
// ---------------------------------------------------------------------------------------------

/** Cell width in device px for a grid of `size` output px. */
export const cellDevicePx = (size: number, pixelScale: number): number => Math.max(1, size) * pixelScale

/**
 * Cell index (x or y) of the device pixel whose left/top edge is at `devicePx`, sampled at its centre, for a grid
 * of `size` output px shifted by `offset` output px. Same formula as `PixelGrid.cell`.
 */
export function cellIndexAt(devicePx: number, size: number, pixelScale: number, offset = 0): number {
  const outputPx = (devicePx + 0.5) / pixelScale
  return Math.floor((outputPx - offset) / Math.max(1, size))
}

/** Number of (possibly partial) cells across `outputPx` output px. */
export function cellCount(outputPx: number, size: number, offset = 0): number {
  const s = Math.max(1, size)
  const o = ((offset % s) + s) % s
  return Math.ceil((outputPx + (o > 0 ? s - o : 0)) / s)
}

/**
 * Grid phase (whole output px, 0..size-1) that keeps a screen point (output px) on a cell corner, to the nearest
 * output pixel. Whole output pixels keep every cell boundary on an output-pixel boundary, so a supersampled render
 * never splits an output pixel between two cells.
 */
export function gridPhase(anchorOutputPx: number, size: number): number {
  const s = Math.max(1, Math.round(size))
  const r = Math.round(anchorOutputPx)
  return ((r % s) + s) % s
}

// ---------------------------------------------------------------------------------------------
// TSL
// ---------------------------------------------------------------------------------------------

const _v = new Vector3()

/**
 * The cell grid of a low-res style. `size` (output px) and `offset` (output px, the phase that pins the grid to the
 * content so it does not swim when the camera pans) are uniforms; call `anchor` every frame.
 */
export class PixelGrid {
  readonly size = uniform(6)
  readonly offset: N = uniform(new Vector2())
  /** Anchor point in world space (content centre), set from `attach`. */
  readonly anchorPoint = new Vector3(0, 0.5, 0)
  /** Pin the grid to the anchor (1) or to the screen corner (0). */
  aligned = true

  constructor(readonly frame: StyleFrameUniforms) {}

  /** Output px coordinate of the current fragment. */
  get outputCoord(): N {
    return screenCoordinate.xy.div(this.frame.pixelScale)
  }

  /** Integer cell index (vec2) of the current fragment. */
  cell(): N {
    return floor(this.outputCoord.sub(this.offset).div(this.size))
  }

  /** Screen UV of the centre of `cell` moved by `dx`, `dy` cells. */
  uvOf(cell: N, dx = 0, dy = 0): N {
    const centre = cell.add(vec2(dx + 0.5, dy + 0.5)).mul(this.size).add(this.offset)
    return centre.mul(this.frame.pixelScale).div(screenSize)
  }

  /** Cell coordinate of the current fragment in low-res pixels (for dither matrices indexed in low-res space). */
  lowResCoord(): N {
    return this.cell()
  }

  /** Writes the phase from the anchor's projection (call from `frame`). */
  anchor(f: Pick<StyleFrame, 'camera' | 'width' | 'height' | 'pixelScale'>, size: number): void {
    const o = this.offset.value as Vector2
    if (!this.aligned) {
      o.set(0, 0)
      return
    }
    const cam = f.camera as Camera
    cam.updateMatrixWorld()
    _v.copy(this.anchorPoint).project(cam)
    if (!Number.isFinite(_v.x) || !Number.isFinite(_v.y)) return
    const ow = f.width / f.pixelScale
    const oh = f.height / f.pixelScale
    o.set(gridPhase((_v.x * 0.5 + 0.5) * ow, size), gridPhase((0.5 - _v.y * 0.5) * oh, size))
  }
}

/** Linear view distance (positive) of a device depth sample, for perspective and orthographic cameras. */
export function viewDistance(d: N, frame: StyleFrameUniforms): N {
  return select(frame.ortho.greaterThan(0.5), orthographicDepthToViewZ(d, frame.near, frame.far), perspectiveDepthToViewZ(d, frame.near, frame.far)).negate()
}
