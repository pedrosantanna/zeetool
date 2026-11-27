import fs from 'node:fs/promises'
import path from 'node:path'
import type { Page } from '@playwright/test'
import { expect, test } from './helpers/test'
import { createWorkspace, type DevServer, FIXTURE_WORKSPACE, removeWorkspace, startDev, type Workspace, writeRawObject } from './helpers/workspace'
import { STYLE_IDS } from '../../engine/dist/index.js'

// Style foundation (phase 7.1), driven on a Stage in the dev server's page (the engine source through Vite):
// - switching through every style on the walking character keeps the character visible and leaves no lights,
//   ground, extras, background or post passes behind (Review Focus 2 and 3);
// - a transparent render keeps alpha 0 around the content in every style (Review Focus 4);
// - a style keeps a texture map (Review Focus 1).

const REPO = path.resolve(import.meta.dirname, '../../..')
const FIXTURE = path.join(REPO, 'packages/engine/test/fixtures/checker.glb')

let ws: Workspace
let dev: DevServer

test.beforeEach(async () => {
  ws = await createWorkspace()
  // The example's own look (if the example workspace sets one) is dropped: the baseline is the unstyled stage.
  const { look: _look, ...hero } = JSON.parse(await fs.readFile(path.join(FIXTURE_WORKSPACE, 'objects/hero-stylized.object.json'), 'utf8'))
  await writeRawObject(ws, 'hero', { ...hero, id: 'hero', activeAnimation: 'walk' })
  await fs.copyFile(FIXTURE, path.join(ws.objects, 'checker.glb'))
  await writeRawObject(ws, 'checker', { version: 3, id: 'checker', name: 'Checker', mesh: { kind: 'glb', src: './checker.glb' } })
  dev = await startDev(ws)
})

test.afterEach(async () => {
  await dev?.close()
  await removeWorkspace(ws)
})

/** Opens the RenderView page (no render target, so it only loads the app's modules) and fails on page errors. */
async function openProbe(page: Page): Promise<string[]> {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(`${dev.url.replace(/\/$/, '')}/?render=probe&preset=none`)
  await page.waitForFunction(() => (globalThis as { __zeeRender?: { status: string } }).__zeeRender?.status === 'error')
  return errors
}

test('switching through every style on the walking character leaves nothing behind', async ({ page }) => {
  test.setTimeout(180_000)
  const errors = await openProbe(page)
  const result = await page.evaluate(
    async ({ repo, ids }) => {
      const E = await import(/* @vite-ignore */ `/@fs${repo}/packages/engine/src/stage/index.ts`)
      const C = await import(/* @vite-ignore */ `/@fs${repo}/packages/app/src/workspace/client.ts`)
      const canvas = document.createElement('canvas')
      canvas.style.width = '240px'
      canvas.style.height = '240px'
      document.body.appendChild(canvas)
      const stage = await E.Stage.create({ canvas, builtinBaseUrl: `${location.origin}/__zee/builtin/` })
      stage.resize(240, 240)
      const file = await C.fetchObject('objects/hero.object.json')
      await stage.setObject(file, C.objectBaseUrl('objects/hero.object.json'))
      const internals = stage as unknown as { scene: { children: unknown[] }; post: { active: boolean } }
      const baseline = internals.scene.children.length
      const registered: string[] = E.registeredStyles()
      const probe = document.createElement('canvas')
      probe.width = canvas.width
      probe.height = canvas.height
      const ctx = probe.getContext('2d', { willReadFrequently: true })!
      /** Pixels that differ from the corner pixel (the background) after drawing one frame. */
      const foreground = (): number => {
        stage.renderFrame()
        ctx.drawImage(canvas, 0, 0)
        const d = ctx.getImageData(0, 0, probe.width, probe.height).data
        let n = 0
        for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i]! - d[0]!) + Math.abs(d[i + 1]! - d[1]!) + Math.abs(d[i + 2]! - d[2]!) > 24) n++
        return n
      }
      const rows: { id: string; requested: string | null; active: string | null; fallbackWarning: boolean; visible: number[] }[] = []
      for (let round = 0; round < 2; round++) {
        for (const id of ids) {
          stage.setLook({ style: id })
          const visible: number[] = []
          for (const t of [0.1, 0.45]) {
            stage.setAnimationTime(t)
            visible.push(foreground())
          }
          const s = stage.styleState
          rows.push({ id, requested: s.requested, active: s.active, fallbackWarning: stage.styleWarnings.some((w: string) => w.includes('no runtime')), visible })
        }
      }
      stage.setLook(null)
      stage.renderFrame()
      const after = { children: internals.scene.children.length, post: internals.post.active, state: stage.styleState }
      stage.dispose()
      return { baseline, registered, rows, after }
    },
    { repo: REPO, ids: [...STYLE_IDS] },
  )
  expect(errors).toEqual([])
  expect(result.registered).toEqual(expect.arrayContaining(['source', 'illustration', 'felt']))
  for (const row of result.rows) {
    const has = result.registered.includes(row.id)
    expect(row.requested, row.id).toBe(row.id)
    expect(row.active, row.id).toBe(has ? row.id : 'source')
    expect(row.fallbackWarning, row.id).toBe(!has)
    for (const v of row.visible) expect(v, `${row.id}: character visible`).toBeGreaterThan(500)
  }
  expect(result.after.children).toBe(result.baseline)
  expect(result.after.post).toBe(false)
  expect(result.after.state).toMatchObject({ requested: null, active: null, lights: 0, ground: false, extras: 0, background: false, post: false })
})

test('transparent renders keep alpha around the content in every style', async ({ page }) => {
  test.setTimeout(180_000)
  const errors = await openProbe(page)
  const rows = await page.evaluate(
    async ({ repo, ids }) => {
      const E = await import(/* @vite-ignore */ `/@fs${repo}/packages/engine/src/stage/index.ts`)
      const C = await import(/* @vite-ignore */ `/@fs${repo}/packages/app/src/workspace/client.ts`)
      const canvas = document.createElement('canvas')
      canvas.style.width = '160px'
      canvas.style.height = '160px'
      document.body.appendChild(canvas)
      const stage = await E.Stage.create({ canvas, builtinBaseUrl: `${location.origin}/__zee/builtin/` })
      stage.resize(160, 160)
      await stage.setObject(await C.fetchObject('objects/hero.object.json'), C.objectBaseUrl('objects/hero.object.json'))
      const preset = { id: 't', label: 't', group: 'icon', width: 160, height: 160, format: 'png', transparent: true, supersample: 1 }
      const out: { id: string; cornerAlpha: number; clear: number; solid: number }[] = []
      for (const id of ids) {
        // An explicit background colour must not leak into a transparent render either.
        stage.setLook({ style: id, background: { color: '#96a2ff', dark: '#222169' } })
        const { blob } = await stage.renderImage(preset)
        const bmp = await createImageBitmap(blob)
        const c = document.createElement('canvas')
        c.width = bmp.width
        c.height = bmp.height
        const ctx = c.getContext('2d')!
        ctx.drawImage(bmp, 0, 0)
        const d = ctx.getImageData(0, 0, c.width, c.height).data
        let clear = 0
        let solid = 0
        for (let i = 3; i < d.length; i += 4) {
          if (d[i] === 0) clear++
          else if (d[i] === 255) solid++
        }
        out.push({ id, cornerAlpha: d[3]!, clear: clear / (d.length / 4), solid })
      }
      stage.dispose()
      return out
    },
    { repo: REPO, ids: [...STYLE_IDS] },
  )
  expect(errors).toEqual([])
  for (const r of rows) {
    expect(r.cornerAlpha, `${r.id}: corner alpha`).toBe(0)
    expect(r.clear, `${r.id}: transparent area`).toBeGreaterThan(0.4)
    expect(r.solid, `${r.id}: opaque content`).toBeGreaterThan(200)
  }
})

test('a style keeps the texture map of a GLB', async ({ page }) => {
  test.setTimeout(120_000)
  const errors = await openProbe(page)
  const rows = await page.evaluate(
    async ({ repo }) => {
      const E = await import(/* @vite-ignore */ `/@fs${repo}/packages/engine/src/stage/index.ts`)
      const C = await import(/* @vite-ignore */ `/@fs${repo}/packages/app/src/workspace/client.ts`)
      const canvas = document.createElement('canvas')
      canvas.style.width = '200px'
      canvas.style.height = '200px'
      document.body.appendChild(canvas)
      const stage = await E.Stage.create({ canvas, builtinBaseUrl: `${location.origin}/__zee/builtin/` })
      stage.resize(200, 200)
      await stage.setObject(await C.fetchObject('objects/checker.object.json'), C.objectBaseUrl('objects/checker.object.json'))
      const preset = { id: 't', label: 't', group: 'icon', width: 200, height: 200, format: 'png', transparent: false, supersample: 1 }
      const out: { id: string; orange: number; blue: number }[] = []
      for (const id of ['source', 'illustration', 'felt']) {
        stage.setLook({ style: id, background: { color: '#ffffff', dark: '#1a1714' } })
        const { blob } = await stage.renderImage(preset)
        const bmp = await createImageBitmap(blob)
        const c = document.createElement('canvas')
        c.width = bmp.width
        c.height = bmp.height
        const ctx = c.getContext('2d')!
        ctx.drawImage(bmp, 0, 0)
        const d = ctx.getImageData(0, 0, c.width, c.height).data
        let orange = 0
        let blue = 0
        for (let i = 0; i < d.length; i += 4) {
          const [r, g, b] = [d[i]!, d[i + 1]!, d[i + 2]!]
          if (r > b + 60 && r > g + 30) orange++
          else if (b > r + 60 && b > g + 30) blue++
        }
        out.push({ id, orange, blue })
      }
      stage.dispose()
      return out
    },
    { repo: REPO },
  )
  expect(errors).toEqual([])
  for (const r of rows) {
    expect(r.orange, `${r.id}: orange checker squares`).toBeGreaterThan(800)
    expect(r.blue, `${r.id}: blue checker squares`).toBeGreaterThan(800)
  }
})
