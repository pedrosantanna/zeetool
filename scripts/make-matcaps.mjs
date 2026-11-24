// Generates the built-in matcaps (clay, studio, chrome) deterministically.
// Run from packages/engine with `pnpm assets:matcaps`.
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const enginePkg = fileURLToPath(new URL('../packages/engine/package.json', import.meta.url))
const { PNG } = createRequire(enginePkg)('pngjs')
const outDir = fileURLToPath(new URL('../packages/engine/assets/matcaps/', import.meta.url))
const SIZE = 256

const norm = (v) => {
  const l = Math.hypot(...v)
  return v.map((c) => c / l)
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const clamp01 = (x) => Math.min(1, Math.max(0, x))
const mix = (a, b, t) => a.map((c, i) => c + (b[i] - c) * t)

const VIEW = [0, 0, 1]

function halfVec(l) {
  return norm([l[0] + VIEW[0], l[1] + VIEW[1], l[2] + VIEW[2]])
}

const shaders = {
  clay(n) {
    const albedo = [0.78, 0.74, 0.7]
    const l = norm([-0.4, 0.5, 0.75])
    const diff = Math.max(0, dot(n, l))
    const spec = 0.15 * Math.pow(Math.max(0, dot(n, halfVec(l))), 16)
    return albedo.map((a) => a * (0.25 + diff * 0.75) + spec)
  },
  studio(n) {
    const base = [0.16, 0.16, 0.18]
    const key = norm([-0.6, 0.7, 0.55])
    const keyDiff = Math.max(0, dot(n, key))
    const keySpec = Math.pow(Math.max(0, dot(n, halfVec(key))), 48)
    const rim = Math.pow(1 - n[2], 3)
    const warm = [1.0, 0.92, 0.8]
    const cool = [0.45, 0.62, 1.0]
    return base.map((b, i) => b + warm[i] * (0.65 * keyDiff + 0.6 * keySpec) + cool[i] * 0.8 * rim)
  },
  chrome(n) {
    // Reflection of the view vector: ry follows the surface normal's vertical component.
    const r = 2 * n[2] * n[1]
    const sky = [0.72, 0.84, 1.0]
    const skyLow = [0.35, 0.5, 0.75]
    const ground = [0.34, 0.27, 0.2]
    const horizon = [0.03, 0.03, 0.04]
    const d = Math.abs(r)
    if (d < 0.06) return horizon
    if (d < 0.12) return mix(horizon, r > 0 ? skyLow : ground, (d - 0.06) / 0.06)
    if (r > 0) return mix(skyLow, sky, clamp01(r))
    return mix(ground, [0.12, 0.09, 0.07], clamp01(-r))
  },
}

function render(shade) {
  const png = new PNG({ width: SIZE, height: SIZE })
  const colorAt = (px, py) => {
    const x = ((px + 0.5) / SIZE) * 2 - 1
    const y = 1 - ((py + 0.5) / SIZE) * 2
    let r2 = x * x + y * y
    let cx = x
    let cy = y
    if (r2 > 1) {
      const s = 1 / Math.sqrt(r2)
      cx = x * s
      cy = y * s
      r2 = 1
    }
    const n = [cx, cy, Math.sqrt(Math.max(0, 1 - cx * cx - cy * cy))]
    return shade(n)
  }
  for (let py = 0; py < SIZE; py++) {
    for (let px = 0; px < SIZE; px++) {
      const c = colorAt(px, py)
      const i = (py * SIZE + px) * 4
      for (let k = 0; k < 3; k++) png.data[i + k] = Math.round(clamp01(c[k]) * 255)
      png.data[i + 3] = 255
    }
  }
  return PNG.sync.write(png, { deflateLevel: 9 })
}

mkdirSync(outDir, { recursive: true })
for (const [name, shade] of Object.entries(shaders)) {
  writeFileSync(`${outDir}${name}.png`, render(shade))
  console.log(`wrote ${name}.png`)
}
