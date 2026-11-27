import fs from 'node:fs/promises'
import path from 'node:path'
import { chromium, expect, test } from '@playwright/test'
import { createWorkspace, type DevServer, EXAMPLES, removeWorkspace, startDev, type Workspace, writeRawObject } from './helpers/workspace'

// Phase 8A.2 review: the rig overlay on the real WebGPU backend at devicePixelRatio 2 (antialiased canvas).
// A second render pass to the canvas replaced the whole frame there, so the frame must keep every pixel
// opaque and unchanged away from the bones. Opt in with ZEE_WEBGPU_CHROMIUM (see webgpu.spec.ts).
const WEBGPU_CHROMIUM = process.env.ZEE_WEBGPU_CHROMIUM
test.skip(!WEBGPU_CHROMIUM, 'ZEE_WEBGPU_CHROMIUM is not set')

const REPO = path.resolve(import.meta.dirname, '../../..')

let ws: Workspace
let dev: DevServer

test.beforeEach(async () => {
  ws = await createWorkspace()
  for (const name of ['hero-stylized', 'runner-videogame']) {
    const file = JSON.parse(await fs.readFile(path.join(EXAMPLES, `objects/${name}.object.json`), 'utf8'))
    await writeRawObject(ws, name, { ...file, id: name })
  }
  dev = await startDev(ws)
})

test.afterEach(async () => {
  await dev?.close()
  await removeWorkspace(ws)
})

for (const [id, size] of [['hero-stylized', 256], ['hero-stylized', 700], ['runner-videogame', 700]] as const) {
  test(`${id} at ${size}px keeps its frame with the rig shown (WebGPU, dpr 2)`, async () => {
    test.setTimeout(120_000)
    const browser = await chromium.launch({ executablePath: WEBGPU_CHROMIUM, headless: true, args: ['--enable-unsafe-webgpu', '--ignore-gpu-blocklist'] })
    try {
      const ctx = await browser.newContext({ deviceScaleFactor: 2, viewport: { width: 900, height: 900 } })
      const page = await ctx.newPage()
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      await page.goto(`${dev.url.replace(/\/$/, '')}/?render=probe&preset=none`)
      await page.waitForFunction(() => (globalThis as { __zeeRender?: { status: string } }).__zeeRender?.status === 'error')
      const r = await page.evaluate(
        async ({ repo, id, size }) => {
          const E = await import(/* @vite-ignore */ `/@fs${repo}/packages/engine/src/stage/index.ts`)
          const C = await import(/* @vite-ignore */ `/@fs${repo}/packages/app/src/workspace/client.ts`)
          const canvas = document.createElement('canvas')
          canvas.style.width = `${size}px`
          canvas.style.height = `${size}px`
          document.body.appendChild(canvas)
          const stage = await E.Stage.create({ canvas, builtinBaseUrl: `${location.origin}/__zee/builtin/` })
          stage.resize(size, size)
          await stage.setObject(await C.fetchObject(`objects/${id}.object.json`), C.objectBaseUrl(`objects/${id}.object.json`))
          const probe = document.createElement('canvas')
          probe.width = canvas.width
          probe.height = canvas.height
          const ctx2 = probe.getContext('2d', { willReadFrequently: true })!
          const grab = (): Uint8ClampedArray => {
            stage.renderFrame()
            ctx2.clearRect(0, 0, probe.width, probe.height)
            ctx2.drawImage(canvas, 0, 0)
            return ctx2.getImageData(0, 0, probe.width, probe.height).data
          }
          const opaque = (d: Uint8ClampedArray): number => {
            let n = 0
            for (let i = 3; i < d.length; i += 4) if (d[i] === 255) n++
            return n / (d.length / 4)
          }
          const hidden = grab()
          stage.setRigVisible(true)
          const shown = grab()
          let changed = 0
          let fg = 0
          let kept = 0
          for (let i = 0; i < hidden.length; i += 4) {
            const m = Math.abs(hidden[i]! - shown[i]!) + Math.abs(hidden[i + 1]! - shown[i + 1]!) + Math.abs(hidden[i + 2]! - shown[i + 2]!) + Math.abs(hidden[i + 3]! - shown[i + 3]!) > 12
            if (m) changed++
            if (Math.abs(hidden[i]! - hidden[0]!) + Math.abs(hidden[i + 1]! - hidden[1]!) + Math.abs(hidden[i + 2]! - hidden[2]!) > 24) {
              fg++
              if (!m) kept++
            }
          }
          let blue = 0
          for (let i = 0; i < shown.length; i += 4) if (Math.abs(shown[i]! - 62) + Math.abs(shown[i + 1]! - 166) + Math.abs(shown[i + 2]! - 255) < 40) blue++
          const n = hidden.length / 4
          const out = {
            dpr: devicePixelRatio,
            backendWebGPU: stage.renderer?.backend?.isWebGPUBackend === true,
            opaqueHidden: opaque(hidden),
            opaqueShown: opaque(shown),
            cornerHidden: [...hidden.slice(0, 4)],
            cornerShown: [...shown.slice(0, 4)],
            changed: changed / n,
            kept: kept / Math.max(1, fg),
            fg,
            blue,
          }
          stage.dispose()
          return out
        },
        { repo: REPO, id, size },
      )
      expect(errors).toEqual([])
      expect(r.backendWebGPU).toBe(true)
      expect(r.dpr).toBe(2)
      expect(r.opaqueHidden).toBeGreaterThan(0.99)
      expect(r.opaqueShown).toBeGreaterThan(0.99)
      expect(r.cornerShown).toEqual(r.cornerHidden)
      expect(r.changed).toBeGreaterThan(0.001)
      expect(r.changed).toBeLessThan(0.1)
      expect(r.kept).toBeGreaterThan(0.8)
      expect(r.blue, 'bones keep their display colour (#3ea6ff)').toBeGreaterThan(50)
    } finally {
      await browser.close()
    }
  })
}
