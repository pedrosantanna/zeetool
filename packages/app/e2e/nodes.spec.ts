import { expect, test } from './helpers/test'
import {
  blurInputs,
  createWorkspace,
  diffRatio,
  expectViewportChangedFrom,
  expectViewportRendered,
  openFromInventory,
  primitiveObject,
  readObject,
  removeWorkspace,
  screenshotPixels,
  startDev,
  writeObject,
  type DevServer,
  type Workspace,
  showMaterial,
} from './helpers/workspace'
import type { ObjectFile, ShaderGraph } from '../../engine/dist/index.js'

// Phase 5 node view: a preset converts to an equivalent graph, a color node edit changes the image,
// and a type mismatch flags the offending node while the viewport keeps rendering the default (RF5).

let ws: Workspace
let server: DevServer

test.beforeEach(async () => {
  ws = await createWorkspace()
  server = await startDev(ws)
})

test.afterEach(async () => {
  await server?.close()
  await removeWorkspace(ws)
})

const ORB = 'objects/orb.object.json'
type GraphMaterial = { id: string; graph: ShaderGraph }
const graphOf = (f: ObjectFile): ShaderGraph | undefined => {
  const m = f.materials[0] as Partial<GraphMaterial> | undefined
  return m?.graph
}

test('convert to graph, edit a color node, then a type mismatch flags its node and falls back', async ({ page }) => {
  test.setTimeout(120_000)
  await writeObject(ws, 'orb', primitiveObject('orb', 'Orb', 'sphere', [{ id: 'main', preset: 'pbr', params: { color: '#d0d0d0' } }]))
  await page.goto(server.url)
  await openFromInventory(page, 'Orb')
  const canvas = page.getByTestId('viewport-canvas')
  const preset = await expectViewportRendered(page)

  // Convert: one commit replaces the preset with its graph and opens the node view.
  await showMaterial(page)
  await page.getByTestId('material-advanced').click()
  await expect(page.getByTestId('node-view')).toBeVisible()
  await expect.poll(async () => graphOf(await readObject(ws, ORB))?.nodes.map((n) => n.id)).toContain('base-color')
  const converted = graphOf(await readObject(ws, ORB))!
  expect(converted.output).toBe('output')
  expect(converted.edges).toContainEqual({ from: 'base-color.color', to: 'output.color' })
  expect(converted.nodes.find((n) => n.id === 'base-color')?.params).toEqual({ color: '#d0d0d0' })
  await expect(page.getByTestId('material-advanced')).toHaveText('Edit graph')

  // The converted graph looks like the preset it replaced.
  await page.getByTestId('node-view-close').click()
  await expect(page.getByTestId('node-view')).toBeHidden()
  await page.waitForTimeout(500)
  const graphImage = await screenshotPixels(canvas)
  expect(diffRatio(preset, graphImage)).toBeLessThan(0.02)

  // Edit the color node's param in the node view: the image changes and the file stores it.
  await page.getByTestId('material-advanced').click()
  const color = page.getByTestId('node-base-color').getByTestId('param-color')
  await color.fill('#ff2010')
  await color.press('Enter')
  await blurInputs(page)
  await expect
    .poll(async () => graphOf(await readObject(ws, ORB))?.nodes.find((n) => n.id === 'base-color')?.params)
    .toEqual({ color: '#ff2010' })
  await page.getByTestId('node-view-close').click()
  const red = await expectViewportChangedFrom(page, graphImage, 0.02)
  await expect(page.getByTestId('material-error')).toBeHidden()

  // Type mismatch (as an agent would write it): uv (vec2) into mix.a, a color into mix.b.
  const current = await readObject(ws, ORB)
  const mismatch: ShaderGraph = {
    nodes: [
      { id: 'uv', type: 'uv', params: {}, position: [0, 0] },
      { id: 'tint', type: 'color', params: { color: '#20ff40' }, position: [0, 120] },
      { id: 'mix', type: 'mix', params: {}, position: [300, 40] },
      { id: 'output', type: 'output', params: {}, position: [600, 40] },
    ],
    edges: [
      { from: 'uv.uv', to: 'mix.a' },
      { from: 'tint.color', to: 'mix.b' },
      { from: 'mix.result', to: 'output.color' },
    ],
    output: 'output',
  }
  await writeObject(ws, 'orb', { ...current, materials: [{ id: 'main', graph: mismatch }] as ObjectFile['materials'] })
  await expect(page.getByTestId('material-error')).toBeVisible({ timeout: 10_000 })
  await expect(page.getByTestId('material-error')).toContainText('input b expects vec2, got color')

  await page.getByTestId('material-advanced').click()
  await expect(page.getByTestId('node-view')).toBeVisible()
  const nodeError = page.getByTestId('node-error-mix')
  await expect(nodeError).toBeVisible()
  await expect(nodeError).toContainText('input b expects vec2, got color')
  await expect(page.getByTestId('node-mix')).toHaveAttribute('data-error', 'true')
  await expect(page.getByTestId('node-error-uv')).toHaveCount(0)
  await page.getByTestId('node-view-close').click()

  // The viewport still renders: the default material, not the red graph and not nothing.
  const fallback = await expectViewportRendered(page)
  expect(diffRatio(red, fallback)).toBeGreaterThan(0.02)

  // A cycle (add → multiply → add) is flagged on the first node of the loop, with the same fallback.
  const cycle: ShaderGraph = {
    nodes: [
      { id: 'add', type: 'add', params: {}, position: [0, 0] },
      { id: 'scale', type: 'multiply', params: {}, position: [300, 0] },
      { id: 'output', type: 'output', params: {}, position: [600, 0] },
    ],
    edges: [
      { from: 'add.result', to: 'scale.a' },
      { from: 'scale.result', to: 'add.a' },
      { from: 'scale.result', to: 'output.roughness' },
    ],
    output: 'output',
  }
  await writeObject(ws, 'orb', { ...current, materials: [{ id: 'main', graph: cycle }] as ObjectFile['materials'] })
  await expect(page.getByTestId('material-error')).toContainText('cycle through nodes add → scale → add', { timeout: 10_000 })
  await page.getByTestId('material-advanced').click()
  await expect(page.getByTestId('node-error-add')).toContainText('cycle through nodes')
  await page.getByTestId('node-view-close').click()
  await expect.poll(async () => diffRatio(fallback, await screenshotPixels(canvas))).toBeLessThan(0.02)
})
