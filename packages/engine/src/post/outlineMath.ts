// Node-safe outline math shared by the outline pass (post/outline.ts) and its tests.

/** Largest search radius the outline pass loops over (device px); lines wider than 2 × this are clamped. */
export const MAX_OUTLINE_RADIUS = 6

/**
 * Outline width in device (drawing buffer) pixels. `cssWidth` is the look's width: CSS px in the viewport
 * (scaled by the device pixel ratio) and output px in renders (scaled by the render supersample, with the
 * pixel ratio at 1), so a render shows the same line weight per output pixel as the viewport per CSS pixel.
 */
export function outlinePixels(cssWidth: number, pixelRatio: number, supersample = 1): number {
  const w = Number.isFinite(cssWidth) ? Math.max(0, cssWidth) : 0
  return w * Math.max(pixelRatio, 0) * Math.max(supersample, 0)
}

/** Rings of neighbours the pass has to search for a line `widthPx` wide (its half width, at least 1). */
export function outlineRadius(widthPx: number): number {
  return Math.min(MAX_OUTLINE_RADIUS, Math.max(1, Math.ceil(widthPx / 2)))
}

/** Cosine threshold for crease lines: neighbouring normals with a smaller dot product draw a line. */
export function creaseCos(degrees: number): number {
  return Math.cos((degrees * Math.PI) / 180)
}

/**
 * Size of one drawing-buffer pixel in world units at the target: orthographic cameras use the frustum
 * height (`px0`, constant), perspective cameras scale with view distance (`pxK` × distance).
 */
export function pixelWorldSize(
  camera: { ortho: true; top: number; bottom: number; zoom: number } | { ortho: false; fov: number },
  bufferHeight: number,
): { px0: number; pxK: number } {
  const h = Math.max(1, bufferHeight)
  if (camera.ortho) return { px0: (camera.top - camera.bottom) / Math.max(camera.zoom, 1e-6) / h, pxK: 0 }
  return { px0: 0, pxK: (2 * Math.tan((camera.fov * Math.PI) / 360)) / h }
}
