// Minimal types for gifenc 1.0.3 (MIT, https://github.com/mattdesl/gifenc), which ships none.
declare module 'gifenc' {
  export type GifPixelFormat = 'rgb565' | 'rgb444' | 'rgba4444'
  /** Array of [r, g, b] or [r, g, b, a] byte triples/quads. */
  export type GifPalette = number[][]

  export interface QuantizeOptions {
    format?: GifPixelFormat
    oneBitAlpha?: boolean | number
    clearAlpha?: boolean
    clearAlphaThreshold?: number
    clearAlphaColor?: number
  }

  export interface WriteFrameOptions {
    palette?: GifPalette
    first?: boolean
    transparent?: boolean
    transparentIndex?: number
    /** Milliseconds; stored in 1/100 s. */
    delay?: number
    /** -1 once, 0 forever, n repetitions. */
    repeat?: number
    dispose?: number
  }

  export interface GifEncoderStream {
    writeFrame(index: Uint8Array, width: number, height: number, opts?: WriteFrameOptions): void
    finish(): void
    bytes(): Uint8Array<ArrayBuffer>
    bytesView(): Uint8Array<ArrayBuffer>
    reset(): void
    writeHeader(): void
  }

  export function GIFEncoder(opts?: { auto?: boolean; initialCapacity?: number }): GifEncoderStream
  export function quantize(rgba: Uint8Array | Uint8ClampedArray, maxColors: number, options?: QuantizeOptions): GifPalette
  export function applyPalette(rgba: Uint8Array | Uint8ClampedArray, palette: GifPalette, format?: GifPixelFormat): Uint8Array

  const GIFEncoderDefault: typeof GIFEncoder
  export default GIFEncoderDefault
}
