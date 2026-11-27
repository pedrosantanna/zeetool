import fs from 'node:fs/promises'
import path from 'node:path'
import { expect, test } from './helpers/test'
import {
  copyFixtureWorkspace,
  removeWorkspace,
  startDev,
  waitForViewportReady,
  type DevServer,
  type Workspace,
} from './helpers/workspace'

// Phase 3 Home view: the pinned first tab shows a card per object and scene of the example workspace,
// thumbnails render, search filters the cards, and a card opens its tab.

let ws: Workspace
let server: DevServer

test.beforeEach(async () => {
  ws = await copyFixtureWorkspace()
  server = await startDev(ws)
})

test.afterEach(async () => {
  await server?.close()
  await removeWorkspace(ws)
})

async function examplePaths(ws: Workspace): Promise<string[]> {
  const list = async (dir: string, suffix: string) =>
    (await fs.readdir(path.join(ws.root, dir), { recursive: true }))
      .filter((f) => f.endsWith(suffix))
      .map((f) => `${dir}/${f.split(path.sep).join('/')}`)
  return [...(await list('objects', '.object.json')), ...(await list('scenes', '.scene.json'))].sort()
}

test('Home is the first tab, lists the example assets with thumbnails, filters and opens a card', async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto(server.url)
  const homeTab = page.getByTestId('tab-home')
  await expect(homeTab).toHaveAttribute('data-active', 'true')
  // Home is the first tab in the strip.
  const firstTabId = await page.locator('[data-testid="tab-home"], [data-testid="tab"]').first().getAttribute('data-testid')
  expect(firstTabId).toBe('tab-home')
  await expect(page.getByTestId('home')).toBeVisible()

  const cards = page.getByTestId('home-card')
  const expected = await examplePaths(ws)
  await expect(cards).toHaveCount(expected.length)
  expect((await cards.evaluateAll((els) => els.map((e) => e.getAttribute('data-path')))).sort()).toEqual(expected)

  // The first card's thumbnail is a decoded image within 15 s.
  const firstThumb = cards.first().locator('img[data-testid="home-thumb"]')
  await expect
    .poll(() => firstThumb.evaluate((img: HTMLImageElement) => img.naturalWidth).catch(() => 0), { timeout: 15_000 })
    .toBeGreaterThan(0)
  // Every card gets one (they render one at a time).
  await expect
    .poll(
      () =>
        page
          .locator('img[data-testid="home-thumb"]')
          .evaluateAll((imgs) => imgs.filter((i) => (i as HTMLImageElement).naturalWidth > 0).length),
      { timeout: 90_000 },
    )
    .toBe(expected.length)
  // The thumbnails are cached in the workspace.
  expect((await fs.readdir(path.join(ws.root, 'renders/.thumbs'))).filter((f) => f.endsWith('.png')).length).toBeGreaterThanOrEqual(
    expected.length,
  )

  // Search filters by name.
  const search = page.getByTestId('home-search')
  await search.fill('torus')
  await expect(cards).toHaveCount(1)
  await expect(cards.first()).toHaveAttribute('data-path', 'objects/toon-torus.object.json')
  await search.fill('zzz-nothing')
  await expect(cards).toHaveCount(0)
  await expect(page.getByTestId('home-no-match')).toBeVisible()
  await search.fill('walk')
  await expect(cards).toHaveCount(1)
  await expect(cards.first()).toHaveAttribute('data-path', 'scenes/walk-cycle.scene.json')

  // A card opens its tab and hides Home.
  await search.fill('torus')
  await cards.first().click()
  await expect(page.getByTestId('tab').filter({ hasText: 'Toon Torus' })).toHaveAttribute('data-active', 'true')
  await expect(homeTab).toHaveAttribute('data-active', 'false')
  await expect(page.getByTestId('home')).toBeHidden()
  await waitForViewportReady(page)
})
