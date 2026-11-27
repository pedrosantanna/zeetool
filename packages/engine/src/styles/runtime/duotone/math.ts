// CPU mirror of the duotone gradient map (the TSL graph in `post.ts` computes the same numbers on the GPU).
export interface Rgb {
  r: number
  g: number
  b: number
}

export const DISPLAY_GAMMA = 2.2

/** Perceptual position 0..1 of a linear luminance: exposure (EV), gamma, then contrast around 0.5. */
export function mapPosition(luminance: number, exposureEv: number, contrast: number): number {
  const lum = Math.max(0, luminance * 2 ** exposureEv)
  const t = lum ** (1 / DISPLAY_GAMMA)
  return Math.min(1, Math.max(0, (t - 0.5) * contrast + 0.5))
}

/** Three-stop gradient: dark at 0, mid at `midPosition`, light at 1; stops and result are display-space (gamma) colours. */
export function gradientStops(t: number, dark: Rgb, mid: Rgb, light: Rgb, midPosition: number): Rgb {
  const lerp = (a: Rgb, b: Rgb, k: number): Rgb => ({ r: a.r + (b.r - a.r) * k, g: a.g + (b.g - a.g) * k, b: a.b + (b.b - a.b) * k })
  return t < midPosition ? lerp(dark, mid, t / midPosition) : lerp(mid, light, (t - midPosition) / (1 - midPosition))
}

/** Clay value of a source colour: `albedo` 0 is uniform, 1 follows the (perceptual) source luminance. */
export function clayValue(sourceLuminance: number, albedo: number, value: number): number {
  const perceptual = Math.max(0, sourceLuminance) ** (1 / DISPLAY_GAMMA)
  return value * (1 + albedo * (perceptual - 1))
}
