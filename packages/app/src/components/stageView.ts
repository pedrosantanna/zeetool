import type { SceneFile } from '@zee-tool/engine'
import type { NavigateTool, Stage } from '@zee-tool/engine/stage'

/**
 * Viewport view controls the canvas corners need (grid, navigate tool, frame), on the Stage's public view API
 * (`setViewOptions`, `setNavigateTool`, `frame`). The `can*` checks feature-detect those methods (test doubles of
 * the Stage may lack them); the setters return false and change nothing when a method is missing.
 */

export type { NavigateTool }

const has = (stage: Stage, method: 'setViewOptions' | 'setNavigateTool' | 'frame') =>
  typeof (stage as Partial<Stage>)[method] === 'function'

export function canSetGrid(stage: Stage): boolean {
  return has(stage, 'setViewOptions')
}

/** Shows or hides the editor grid (renders and exports always hide it). */
export function setGridVisible(stage: Stage, visible: boolean): boolean {
  if (!has(stage, 'setViewOptions')) return false
  stage.setViewOptions({ grid: visible })
  return true
}

export function canSetNavigateTool(stage: Stage): boolean {
  return has(stage, 'setNavigateTool')
}

/** What a primary-button drag does on the canvas; the other buttons and the wheel keep their defaults. */
export function setNavigateTool(stage: Stage, tool: NavigateTool): boolean {
  if (!has(stage, 'setNavigateTool')) return false
  stage.setNavigateTool(tool)
  return true
}

export function canFrame(stage: Stage): boolean {
  return has(stage, 'frame')
}

/**
 * Frames the content along the current view direction: the object (with its look shadow), or in a scene the
 * selected instance (every instance when none is selected). `_scene` is kept for callers.
 */
export function frameView(stage: Stage, _scene: SceneFile | null): boolean {
  if (!has(stage, 'frame')) return false
  stage.frame()
  return true
}

export interface ViewBasis {
  /** Screen-right and screen-up directions in world space. */
  right: [number, number, number]
  up: [number, number, number]
  /** Camera-to-target distance (orthographic zoom folded in). */
  distance: number
}

type V3 = [number, number, number]
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const len = (a: V3) => Math.hypot(a[0], a[1], a[2])
const norm = (a: V3): V3 => {
  const l = len(a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}

/** Camera orientation from the public `cameraFromView` (world up = +Y; straight up/down falls back to −Z up). */
export function viewBasis(stage: Stage): ViewBasis {
  const cam = stage.cameraFromView()
  const offset = sub(cam.target, cam.position)
  const forward = norm(offset)
  let right = cross(forward, [0, 1, 0])
  if (len(right) < 1e-6) right = cross(forward, [0, 0, -1])
  right = norm(right)
  const up = norm(cross(right, forward))
  return { right, up, distance: len(offset) }
}
