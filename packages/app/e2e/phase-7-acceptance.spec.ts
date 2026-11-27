import fs from 'node:fs/promises'
import path from 'node:path'
import type { Page } from '@playwright/test'
import { expect, test } from './helpers/test'
import { createWorkspace, type DevServer, FIXTURE_WORKSPACE, removeWorkspace, startDev, type Workspace, writeRawObject } from './helpers/workspace'
import { frameCount, STYLE_IDS } from '../../engine/dist/index.js'

// Phase 7 acceptance (styles), driven on one Stage in the dev server's page (the engine source through Vite):
// - every style except `source` renders the same object and the canvas differs from the `source` render;
// - an animated style (ocean) and a static one (lowpoly) survive a short video export: right frame count, a real WebM.

const REPO = path.resolve(import.meta.dirname, '../../..')

let ws: Workspace
let dev: DevServer

test.beforeEach(async () => {
  ws = await createWorkspace()
  // The example's own look is dropped: the baseline is the unstyled stage.
  const { look: _look, ...hero } = JSON.parse(await fs.readFile(path.join(FIXTURE_WORKSPACE, 'objects/hero-stylized.object.json'), 'utf8'))
  await writeRawObject(ws, 'hero', { ...hero, id: 'hero', activeAnimation: 'walk' })
  dev = await startDev(ws)
})

test.afterEach(async () => {
  await dev?.close()
  await removeWorkspace(ws)
})

/** Opens the RenderView page (no render target, so it only loads the app's modules) and collects page errors. */
async function openProbe(page: Page): Promise<string[]> {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(`${dev.url.replace(/\/$/, '')}/?render=probe&preset=none`)
  await page.waitForFunction(() => (globalThis as { __zeeRender?: { status: string } }).__zeeRender?.status === 'error')
  return errors
}

test('every style renders the object and differs from the source render', async ({ page }) => {
  test.setTimeout(240_000)
  const errors = await openProbe(page)
  const rows = await page.evaluate(
    async ({ repo, ids }) => {
      const E = await import(/* @vite-ignore */ `/@fs${repo}/packages/engine/src/stage/index.ts`)
      const C = await import(/* @vite-ignore */ `/@fs${repo}/packages/app/src/workspace/client.ts`)
      const canvas = document.createElement('canvas')
      canvas.style.width = '200px'
      canvas.style.height = '200px'
      document.body.appendChild(canvas)
      const stage = await E.Stage.create({ canvas, builtinBaseUrl: `${location.origin}/__zee/builtin/` })
      stage.resize(200, 200)
      await stage.setObject(await C.fetchObject('objects/hero.object.json'), C.objectBaseUrl('objects/hero.object.json'))
      const probe = document.createElement('canvas')
      probe.width = canvas.width
      probe.height = canvas.height
      const ctx = probe.getContext('2d', { willReadFrequently: true })!
      // The first frames after a style switch compile its pipelines; render a few before reading pixels back.
      const frame = async (): Promise<Uint8ClampedArray> => {
        for (let i = 0; i < 3; i++) {
          stage.setAnimationTime(0.3)
          stage.renderFrame()
          await new Promise((r) => setTimeout(r, 60))
        }
        stage.setAnimationTime(0.3)
        stage.renderFrame()
        ctx.drawImage(canvas, 0, 0)
        return ctx.getImageData(0, 0, probe.width, probe.height).data
      }
      stage.setLook({ style: 'source' })
      const base = await frame()
      const out: { id: string; active: string | null; changed: number }[] = []
      for (const id of ids) {
        if (id === 'source') continue
        stage.setLook({ style: id })
        const d = await frame()
        let changed = 0
        for (let i = 0; i < d.length; i += 4) {
          if (Math.abs(d[i]! - base[i]!) + Math.abs(d[i + 1]! - base[i + 1]!) + Math.abs(d[i + 2]! - base[i + 2]!) > 48) changed++
        }
        out.push({ id, active: stage.styleState.active, changed: changed / (d.length / 4) })
      }
      stage.dispose()
      return out
    },
    { repo: REPO, ids: [...STYLE_IDS] },
  )
  expect(errors).toEqual([])
  expect(rows.map((r) => r.id)).toEqual(STYLE_IDS.filter((id: string) => id !== 'source'))
  for (const r of rows) {
    expect(r.active, `${r.id}: runtime active`).toBe(r.id)
    expect(r.changed, `${r.id}: share of pixels that differ from source`).toBeGreaterThan(0.05)
  }
})

test('an animated and a static style survive a short video export', async ({ page }) => {
  test.setTimeout(240_000)
  const errors = await openProbe(page)
  const seconds = 0.6
  const fps = 15
  const rows = await page.evaluate(
    async ({ repo, seconds, fps }) => {
      const E = await import(/* @vite-ignore */ `/@fs${repo}/packages/engine/src/stage/index.ts`)
      const C = await import(/* @vite-ignore */ `/@fs${repo}/packages/app/src/workspace/client.ts`)
      const canvas = document.createElement('canvas')
      canvas.style.width = '160px'
      canvas.style.height = '160px'
      document.body.appendChild(canvas)
      const stage = await E.Stage.create({ canvas, builtinBaseUrl: `${location.origin}/__zee/builtin/` })
      stage.resize(160, 160)
      await stage.setObject(await C.fetchObject('objects/hero.object.json'), C.objectBaseUrl('objects/hero.object.json'))
      const preset = { id: 'accept', label: 'accept', group: 'social', width: 160, height: 160, fps, container: 'webm', codec: 'vp9', bitrateMbps: 2, duration: seconds }
      const out: { id: string; frames: number; size: number; head: string; error?: string }[] = []
      for (const id of ['ocean', 'lowpoly']) {
        stage.setLook({ style: id })
        try {
          const r = await stage.renderVideo(preset)
          const head = new Uint8Array(await r.blob.slice(0, 4).arrayBuffer())
          out.push({ id, frames: r.frames, size: r.blob.size, head: [...head].map((b) => b.toString(16).padStart(2, '0')).join('') })
        } catch (e) {
          out.push({ id, frames: 0, size: 0, head: '', error: (e as Error).message })
        }
      }
      stage.dispose()
      return out
    },
    { repo: REPO, seconds, fps },
  )
  expect(errors).toEqual([])
  for (const r of rows) {
    expect(r.error, `${r.id}: export error`).toBeUndefined()
    expect(r.frames, `${r.id}: frames`).toBe(frameCount(seconds, fps))
    expect(r.size, `${r.id}: file size`).toBeGreaterThan(1000)
    expect(r.head, `${r.id}: EBML header`).toBe('1a45dfa3')
  }
})
