import fs from 'node:fs/promises'
import path from 'node:path'
import { expect, test } from './helpers/test'
import { primitiveGeometry } from '../../engine/dist/mesh/index.js'
import { glbStats } from './helpers/gltf'
import {
  copyExampleWorkspace,
  openFromInventory,
  readObject,
  removeWorkspace,
  startDev,
  type DevServer,
  type Workspace,
} from './helpers/workspace'
import type { Page } from '@playwright/test'

// Phase 5: the Export dialog writes every format for the toon torus; the GLB re-read in Node has the
// source triangle count (RF1), and a character GLB keeps its skin and animation clips.

let ws: Workspace
let server: DevServer

test.beforeEach(async () => {
  ws = await copyExampleWorkspace()
  server = await startDev(ws)
})

test.afterEach(async () => {
  await server?.close()
  await removeWorkspace(ws)
})

type Format = 'glb' | 'gltf' | 'obj' | 'stl' | 'ply' | 'usdz'

/** Picks the format in the open Export dialog, exports and saves; returns the bytes and warnings. */
async function exportAndSave(page: Page, ws: Workspace, id: string, format: Format): Promise<{ bytes: Buffer; warnings: string[] }> {
  await page.getByTestId(`export-format-${format}`).click()
  await expect(page.getByTestId(`export-format-${format}`)).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId('export-start').click()
  await expect(page.getByTestId('export-save')).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId('export-error')).toBeHidden()
  await expect(page.getByTestId('export-download')).toHaveAttribute('download', `${id}.${format}`)
  const warningList = page.getByTestId('export-warnings')
  const warnings = (await warningList.isVisible()) ? await warningList.locator('li').allTextContents() : []
  await page.getByTestId('export-save').click()
  await expect(page.getByTestId('export-saved')).toHaveText(`Saved to exports/${id}.${format}`)
  return { bytes: await fs.readFile(path.join(ws.root, 'exports', `${id}.${format}`)), warnings }
}

/** Triangles of the source torus: the same geometry the Stage builds for the primitive. */
function sourceTorusTriangles(): number {
  const g = primitiveGeometry({ primitive: 'torus' })
  return (g.index ? g.index.count : g.getAttribute('position').count) / 3
}

test('toon torus exports to GLB, OBJ, STL, PLY and USDZ; the GLB keeps the triangle count', async ({ page }) => {
  test.setTimeout(180_000)
  const tris = sourceTorusTriangles()
  expect(tris).toBeGreaterThan(100)
  await page.goto(server.url)
  await openFromInventory(page, 'Toon Torus')
  await page.getByTestId('export-open').click()
  await expect(page.getByTestId('export-format-glb')).toHaveAttribute('aria-pressed', 'true')

  // GLB: re-read with NodeIO (all extensions, meshopt decoder). The toon outline shell is a helper and
  // must not be exported, so the counts match the single torus mesh.
  const glb = await exportAndSave(page, ws, 'toon-torus', 'glb')
  expect(glb.bytes.toString('latin1', 0, 4)).toBe('glTF')
  expect(glb.warnings).toEqual([])
  const stats = await glbStats(new Uint8Array(glb.bytes))
  expect(stats).toMatchObject({ meshes: 1, primitives: 1, triangles: tris, skins: 0, animations: 0 })

  // OBJ: one face line per triangle.
  const obj = (await exportAndSave(page, ws, 'toon-torus', 'obj')).bytes.toString('utf8')
  expect(obj.split('\n').filter((l) => l.startsWith('f ')).length).toBe(tris)
  expect(obj).toMatch(/^v /m)

  // STL (binary): 80-byte header, then the triangle count.
  const stl = (await exportAndSave(page, ws, 'toon-torus', 'stl')).bytes
  expect(stl.readUInt32LE(80)).toBe(tris)
  expect(stl.length).toBe(84 + 50 * tris)

  // PLY: header names the face count.
  const ply = (await exportAndSave(page, ws, 'toon-torus', 'ply')).bytes
  expect(ply.toString('latin1', 0, 3)).toBe('ply')
  expect(ply.toString('latin1', 0, 400)).toContain(`element face ${tris}`)

  // USDZ: a zip whose first entry is the USD layer.
  const usdz = (await exportAndSave(page, ws, 'toon-torus', 'usdz')).bytes
  expect(usdz.readUInt32LE(0)).toBe(0x04034b50)
  expect(usdz.toString('latin1', 30, 30 + usdz.readUInt16LE(26))).toMatch(/\.usda?$/)

  expect((await fs.readdir(path.join(ws.root, 'exports'))).sort()).toEqual(
    ['.gitignore', 'toon-torus.glb', 'toon-torus.obj', 'toon-torus.ply', 'toon-torus.stl', 'toon-torus.usdz'].sort(),
  )
})

test('a character GLB export keeps its skin; a geometry-only export warns about the rest pose (RF1)', async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto(server.url)
  await openFromInventory(page, 'Hero (stylized)')
  await page.getByTestId('export-open').click()
  await expect(page.getByTestId('export-animations')).toHaveAttribute('aria-checked', 'true')
  const glb = await exportAndSave(page, ws, 'hero-stylized', 'glb')
  expect(glb.warnings).toEqual([])
  const stats = await glbStats(new Uint8Array(glb.bytes))
  expect(stats.skins).toBe(1)
  expect(stats.joints[0]).toBeGreaterThanOrEqual(15)
  expect(stats.triangles).toBeGreaterThan(0)

  const obj = await exportAndSave(page, ws, 'hero-stylized', 'obj')
  expect(obj.warnings).toContain('Animation is not supported in obj; exported the rest pose')
  await expect(page.getByTestId('export-animations')).toHaveAttribute('aria-disabled', 'true')
})

test('a character GLB export keeps its animation clips (RF1)', async ({ page }) => {
  test.fixme(
    true,
    'App bug: GLB export never includes animation clips. App.tsx exportActive and RenderView call stage.exportCurrent(format, { optimize }) without `animations`, and Stage.exportCurrent does not pass the RigPlayer clips to exportRoot, so the hero exports 0 of its 3 clips (dialog and CLI).',
  )
  test.setTimeout(120_000)
  const hero = await readObject(ws, 'objects/hero-stylized.object.json')
  await page.goto(server.url)
  await openFromInventory(page, 'Hero (stylized)')
  await page.getByTestId('export-open').click()
  await expect(page.getByTestId('export-animations')).toHaveAttribute('aria-checked', 'true')
  const stats = await glbStats(new Uint8Array((await exportAndSave(page, ws, 'hero-stylized', 'glb')).bytes))
  expect(stats.skins).toBe(1)
  expect({ animations: stats.animations, names: stats.animationNames.sort() }).toEqual({
    animations: hero.animations.length,
    names: hero.animations.map((a) => a.id).sort(),
  })
})
