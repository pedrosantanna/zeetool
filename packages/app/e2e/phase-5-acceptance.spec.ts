import fs from 'node:fs/promises'
import path from 'node:path'
import { expect, test } from './helpers/test'
import { primitiveGeometry } from '../../engine/dist/mesh/index.js'
import type { ShaderGraph } from '../../engine/dist/index.js'
import { glbStats } from './helpers/gltf'
import {
  blurInputs,
  copyExampleWorkspace,
  expectViewportChangedFrom,
  expectViewportRendered,
  openFromInventory,
  readObject,
  removeWorkspace,
  runCli,
  startDev,
  type DevServer,
  type Workspace,
  showMaterial,
} from './helpers/workspace'

// The Phase 5 gate as one named test: a workspace config adds a material preset → it is applied to
// the toon torus → converted to a node graph and edited → exported from the dialog as an optimized
// GLB that re-reads in Node with the source triangle count → the CLI exports the same object → eject.

let ws: Workspace
let server: DevServer

const CONFIG = `export default {
  presets: {
    materials: [{ id: 'mint', label: 'Mint', base: 'pbr', params: { color: '#3ddc97', roughness: 0.4 } }],
  },
}
`

test.beforeEach(async () => {
  ws = await copyExampleWorkspace()
  await fs.writeFile(path.join(ws.root, 'zee.config.ts'), CONFIG)
  server = await startDev(ws)
})

test.afterEach(async () => {
  await server?.close()
  await removeWorkspace(ws)
})

const TORUS = 'objects/toon-torus.object.json'

test('Phase 5 acceptance: config preset → node graph edit → optimized GLB round trip → CLI export → eject', async ({ page }) => {
  test.setTimeout(300_000)
  const g = primitiveGeometry({ primitive: 'torus' })
  const tris = g.index!.count / 3
  await page.goto(server.url)
  await expect(page.getByTestId('config-banner')).toBeHidden()
  await openFromInventory(page, 'Toon Torus')
  const toon = await expectViewportRendered(page)

  // Workspace material preset from zee.config.ts.
  await showMaterial(page)
  await page.getByTestId('material-preset-custom:mint').click()
  await expect.poll(async () => (await readObject(ws, TORUS)).materials).toEqual([
    { id: 'main', preset: 'pbr', params: { color: '#3ddc97', roughness: 0.4 } },
  ])
  const mint = await expectViewportChangedFrom(page, toon)

  // Node graph: convert, retint the base color.
  await page.getByTestId('material-advanced').click()
  await expect(page.getByTestId('node-view')).toBeVisible()
  const color = page.getByTestId('node-base-color').getByTestId('param-color')
  await expect(color).toHaveValue('#3ddc97')
  await color.fill('#ff8800')
  await color.press('Enter')
  await blurInputs(page)
  await expect
    .poll(async () => {
      const m = (await readObject(ws, TORUS)).materials[0] as { graph?: ShaderGraph }
      return m.graph?.nodes.find((n) => n.id === 'base-color')?.params.color
    })
    .toBe('#ff8800')
  await page.getByTestId('node-view-close').click()
  await expectViewportChangedFrom(page, mint)
  await expect(page.getByTestId('material-error')).toBeHidden()

  // Export: GLB with Max optimization (meshopt), saved to the workspace, re-read in Node.
  await page.getByTestId('export-open').click()
  await page.getByTestId('export-format-glb').click()
  await page.getByTestId('export-optimize-max').click()
  await expect(page.getByTestId('export-optimize-max')).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId('export-start').click()
  await expect(page.getByTestId('export-save')).toBeVisible({ timeout: 60_000 })
  await page.getByTestId('export-save').click()
  await expect(page.getByTestId('export-saved')).toHaveText('Saved to exports/toon-torus.glb')
  const glb = await fs.readFile(path.join(ws.root, 'exports/toon-torus.glb'))
  const stats = await glbStats(new Uint8Array(glb))
  expect(stats).toMatchObject({ meshes: 1, triangles: tris, skins: 0 })
  expect(stats.extensionsUsed).toContain('EXT_meshopt_compression')
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('export-start')).toBeHidden()

  // The CLI exports the saved object headlessly: STL with the same triangle count.
  const cli = await runCli(['export', 'toon-torus', '--format', 'stl'], ws.tmp, 120_000)
  expect(cli.code, `stdout:\n${cli.stdout}\nstderr:\n${cli.stderr}`).toBe(0)
  const stl = await fs.readFile(path.join(ws.root, 'exports/toon-torus.stl'))
  expect(stl.readUInt32LE(80)).toBe(tris)

  // Eject the app into the workspace; a second eject refuses.
  const eject = await runCli(['eject'], ws.tmp)
  expect(eject.code, eject.stderr).toBe(0)
  expect((await fs.stat(path.join(ws.root, 'app/src/App.tsx'))).isFile()).toBe(true)
  expect((await runCli(['eject'], ws.tmp)).code).toBe(2)
})
