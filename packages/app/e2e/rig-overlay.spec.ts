import type { Page } from '@playwright/test'
import { expect, test } from './helpers/test'
import {
  createWorkspace,
  type DevServer,
  EXAMPLES,
  removeWorkspace,
  startDev,
  type Workspace,
  writeCharacter,
  writeRawObject,
} from './helpers/workspace'
import fs from 'node:fs/promises'
import path from 'node:path'

// Phase 8A.2: the rig overlay draws bones over the character in the viewport, and only there.
// Review Focus 5: bones never reach a PNG, a GIF frame or picking.

const REPO = new URL('../../..', import.meta.url).pathname.replace(/\/$/, '')

let ws: Workspace
let dev: DevServer

test.beforeEach(async () => {
  ws = await createWorkspace()
  await writeCharacter(ws, 'hero', 'Hero')
  // The example character carries a look with a style post pass (pixel).
  const styled = JSON.parse(await fs.readFile(path.join(EXAMPLES, 'objects/hero-stylized.object.json'), 'utf8'))
  await writeRawObject(ws, 'styled', { ...styled, id: 'styled' })
  dev = await startDev(ws)
})

test.afterEach(async () => {
  await dev?.close()
  await removeWorkspace(ws)
})

async function openProbe(page: Page): Promise<string[]> {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(`${dev.url.replace(/\/$/, '')}/?render=probe&preset=none`)
  await page.waitForFunction(() => (globalThis as { __zeeRender?: { status: string } }).__zeeRender?.status === 'error')
  return errors
}

for (const [label, objectId] of [['without a style post', 'hero'], ['with a style post', 'styled']] as const) {
  test(`shows bones over the character and leaves the rest of the frame alone, ${label}`, async ({ page }) => {
    test.setTimeout(120_000)
    const errors = await openProbe(page)
    const result = await page.evaluate(
      async ({ repo, id }) => {
        const E = await import(/* @vite-ignore */ `/@fs${repo}/packages/engine/src/stage/index.ts`)
        const C = await import(/* @vite-ignore */ `/@fs${repo}/packages/app/src/workspace/client.ts`)
        const canvas = document.createElement('canvas')
        canvas.style.width = '256px'
        canvas.style.height = '256px'
        document.body.appendChild(canvas)
        const stage = await E.Stage.create({ canvas, builtinBaseUrl: `${location.origin}/__zee/builtin/` })
        stage.resize(256, 256)
        await stage.setObject(await C.fetchObject(`objects/${id}.object.json`), C.objectBaseUrl(`objects/${id}.object.json`))
        stage.setAnimationTime(0.3)
        const probe = document.createElement('canvas')
        probe.width = canvas.width
        probe.height = canvas.height
        const ctx = probe.getContext('2d', { willReadFrequently: true })!
        const grab = (): Uint8ClampedArray => {
          stage.renderFrame()
          ctx.drawImage(canvas, 0, 0)
          return ctx.getImageData(0, 0, probe.width, probe.height).data
        }
        const diff = (a: Uint8ClampedArray, b: Uint8ClampedArray, i: number): number =>
          Math.abs(a[i]! - b[i]!) + Math.abs(a[i + 1]! - b[i + 1]!) + Math.abs(a[i + 2]! - b[i + 2]!) + Math.abs(a[i + 3]! - b[i + 3]!)
        const hidden = grab()
        const hidden2 = grab()
        const defaultVisible = stage.rigVisible
        stage.setRigVisible(true)
        const shown = grab()
        const total = hidden.length / 4
        let changed = 0
        let baseline = 0
        let foreground = 0
        let foregroundKept = 0
        for (let i = 0; i < hidden.length; i += 4) {
          if (diff(hidden, hidden2, i) > 0) baseline++
          const moved = diff(hidden, shown, i) > 12
          if (moved) changed++
          const bg = Math.abs(hidden[i]! - hidden[0]!) + Math.abs(hidden[i + 1]! - hidden[1]!) + Math.abs(hidden[i + 2]! - hidden[2]!) > 24
          if (bg) {
            foreground++
            if (!moved) foregroundKept++
          }
        }
        let blue = 0
        for (let i = 0; i < shown.length; i += 4) if (Math.abs(shown[i]! - 62) + Math.abs(shown[i + 1]! - 166) + Math.abs(shown[i + 2]! - 255) < 40) blue++
        const corners = [0, 255, 255 * 256, 255 * 256 + 255].map((px) => diff(hidden, shown, px * 4))
        const tree = stage.rigTree
        stage.setRigVisible(false)
        const again = grab()
        let back = 0
        for (let i = 0; i < hidden.length; i += 4) if (diff(hidden, again, i) > 0) back++
        stage.dispose()
        return { blue, changed: changed / total, baseline, foreground, kept: foregroundKept / Math.max(1, foreground), corners, defaultVisible, tree: tree.length, first: tree[0], back }
      },
      { repo: REPO, id: objectId },
    )
    expect(errors).toEqual([])
    expect(result.defaultVisible).toBe(false)
    expect(result.tree).toBe(22)
    expect(result.first).toMatchObject({ name: 'hips', parent: null, depth: 0, status: 'mapped' })
    expect(result.baseline, 'two hidden frames at the same time are identical').toBe(0)
    // Bones are drawn, but only bones: a small part of the frame changes.
    expect(result.changed).toBeGreaterThan(0.002)
    expect(result.changed).toBeLessThan(0.1)
    // The mesh away from any bone and the background corners are untouched.
    expect(result.foreground).toBeGreaterThan(1000)
    expect(result.kept).toBeGreaterThan(0.8)
    expect(result.corners).toEqual([0, 0, 0, 0])
    expect(result.blue, 'bones keep their display colour (#3ea6ff)').toBeGreaterThan(20)
    expect(result.back).toBe(0)
  })
}

test('renders are pixel-identical with the rig shown or hidden', async ({ page }) => {
  test.setTimeout(180_000)
  const errors = await openProbe(page)
  const result = await page.evaluate(
    async ({ repo }) => {
      const E = await import(/* @vite-ignore */ `/@fs${repo}/packages/engine/src/stage/index.ts`)
      const C = await import(/* @vite-ignore */ `/@fs${repo}/packages/app/src/workspace/client.ts`)
      const canvas = document.createElement('canvas')
      canvas.style.width = '256px'
      canvas.style.height = '256px'
      document.body.appendChild(canvas)
      const stage = await E.Stage.create({ canvas, builtinBaseUrl: `${location.origin}/__zee/builtin/` })
      stage.resize(256, 256)
      await stage.setObject(await C.fetchObject('objects/hero.object.json'), C.objectBaseUrl('objects/hero.object.json'))
      const bytes = async (blob: Blob): Promise<number[]> => [...new Uint8Array(await blob.arrayBuffer())]
      const pixels = async (blob: Blob): Promise<number[]> => {
        const bmp = await createImageBitmap(blob)
        const c = document.createElement('canvas')
        c.width = bmp.width
        c.height = bmp.height
        const ctx = c.getContext('2d')!
        ctx.drawImage(bmp, 0, 0)
        return [...ctx.getImageData(0, 0, c.width, c.height).data]
      }
      const png = { id: 't', label: 't', group: 'icon', width: 512, height: 512, format: 'png', transparent: false, supersample: 1 }
      const gif = { id: 'g', label: 'g', group: 'gif', width: 96, height: 96, fps: 8, container: 'gif', codec: null, bitrateMbps: null, maxColors: 64 }
      const out: Record<string, boolean> = {}
      const run = async (visible: boolean) => {
        stage.setRigVisible(visible)
        const image = await pixels((await stage.renderImage(png)).blob)
        const video = await bytes((await stage.renderVideo(gif)).blob)
        return { image, video, stillVisible: stage.rigVisible }
      }
      const shown = await run(true)
      const hidden = await run(false)
      out.pngEqual = shown.image.length === hidden.image.length && shown.image.every((v, i) => v === hidden.image[i])
      out.gifEqual = shown.video.length === hidden.video.length && shown.video.every((v, i) => v === hidden.video[i])
      out.visibleAfterExport = shown.stillVisible
      stage.dispose()
      return out
    },
    { repo: REPO },
  )
  expect(errors).toEqual([])
  expect(result.pngEqual).toBe(true)
  expect(result.gifEqual).toBe(true)
  expect(result.visibleAfterExport).toBe(true)
})

test('picking ignores bones', async ({ page }) => {
  test.setTimeout(120_000)
  const errors = await openProbe(page)
  type Probe = { stage: { dispose(): void; scene: { getObjectByName(n: string): unknown } }; picks: (string | null)[] }
  const rect = await page.evaluate(
    async ({ repo }) => {
      const E = await import(/* @vite-ignore */ `/@fs${repo}/packages/engine/src/stage/index.ts`)
      const C = await import(/* @vite-ignore */ `/@fs${repo}/packages/app/src/workspace/client.ts`)
      const canvas = document.createElement('canvas')
      canvas.style.width = '256px'
      canvas.style.height = '256px'
      document.body.appendChild(canvas)
      const stage = await E.Stage.create({ canvas, builtinBaseUrl: `${location.origin}/__zee/builtin/` })
      stage.resize(256, 256)
      await stage.setObject(await C.fetchObject('objects/hero.object.json'), C.objectBaseUrl('objects/hero.object.json'))
      stage.setRigVisible(true)
      stage.renderFrame()
      const picks: (string | null)[] = []
      stage.onPick((id: string | null) => picks.push(id))
      ;(globalThis as unknown as { __probe: Probe }).__probe = { stage, picks }
      const r = canvas.getBoundingClientRect()
      return { x: r.left, y: r.top, w: r.width, h: r.height }
    },
    { repo: REPO },
  )
  for (const [fx, fy] of [[0.5, 0.5], [0.5, 0.3], [0.5, 0.7]] as const) await page.mouse.click(rect.x + fx * rect.w, rect.y + fy * rect.h)
  const result = await page.evaluate(() => {
    const { stage, picks } = (globalThis as unknown as { __probe: Probe }).__probe
    const leaked = stage.scene.getObjectByName('rig-overlay') !== undefined
    stage.dispose()
    return { picks, leaked }
  })
  expect(errors).toEqual([])
  expect(result.picks.filter((p) => p !== null)).toEqual([])
  expect(result.leaked).toBe(false)
})
