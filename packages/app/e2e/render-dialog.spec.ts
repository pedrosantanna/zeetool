import { type Page } from '@playwright/test'
import { expect, test } from './helpers/test'
import {
  blurInputs,
  createWorkspace,
  nonBackgroundRatio,
  nonBackgroundRows,
  openFromInventory,
  primitiveObject,
  readWorkspacePng,
  removeWorkspace,
  setTransformField,
  startDev,
  writeObject,
  type DevServer,
  type Workspace,
} from './helpers/workspace'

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

async function pickPreset(page: Page, label: string): Promise<void> {
  await page.getByTestId('render-preset').click()
  await page.getByRole('option', { name: label }).click()
  await expect(page.getByTestId('render-preset')).toContainText(label)
}

/** Renders with the dialog's current settings, saves and returns the saved workspace path. */
async function renderAndSave(page: Page): Promise<string> {
  await page.getByTestId('render-start').click()
  await expect(page.getByTestId('render-preview')).toBeVisible({ timeout: 30_000 })
  await page.getByTestId('render-save').click()
  const saved = page.getByTestId('render-saved')
  await expect(saved).toBeVisible({ timeout: 10_000 })
  return (await saved.textContent())!.replace(/^Saved to /, '').trim()
}

test('the render dialog renders, previews and saves presets at their exact size', async ({ page }) => {
  test.setTimeout(120_000)
  await writeObject(ws, 'cube', primitiveObject('cube', 'Cube', 'box', [{ id: 'main', preset: 'toon', params: {} }]))
  await page.goto(server.url)
  await openFromInventory(page, 'Cube')

  // Instagram post: 1080 preview, saved under renders/<id>-<preset>.png.
  await page.getByTestId('render-open').click()
  await pickPreset(page, 'Instagram post')
  await page.getByTestId('render-start').click()
  const preview = page.getByTestId('render-preview')
  await expect(preview).toBeVisible({ timeout: 30_000 })
  await expect
    .poll(() => preview.evaluate((img: HTMLImageElement) => (img.complete ? img.naturalWidth : 0)))
    .toBe(1080)
  await page.getByTestId('render-save').click()
  await expect(page.getByTestId('render-saved')).toContainText('renders/cube-instagram-post.png')
  const post = await readWorkspacePng(ws, 'renders/cube-instagram-post.png')
  expect([post.width, post.height]).toEqual([1080, 1080])
  expect(nonBackgroundRatio(post)).toBeGreaterThan(0.02)

  // App icon: transparent background.
  await pickPreset(page, 'App icon')
  expect(await renderAndSave(page)).toBe('renders/cube-app-icon.png')
  const icon = await readWorkspacePng(ws, 'renders/cube-app-icon.png')
  expect([icon.width, icon.height]).toEqual([1024, 1024])
  expect(icon.data[3]).toBe(0)

  // Orientation: an object above the orbit target, seen from the front, lands in the top half.
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('render-start')).toBeHidden()
  await setTransformField(page, 'position-y', 0.8)
  await page.getByTestId('view-menu').click()
  await page.getByTestId('camera-preset-front').click()
  await blurInputs(page)
  await page.getByTestId('render-open').click()
  await pickPreset(page, 'Instagram post')
  expect(await renderAndSave(page)).toBe('renders/cube-instagram-post.png')
  const raised = await readWorkspacePng(ws, 'renders/cube-instagram-post.png')
  const top = nonBackgroundRows(raised, 0, raised.height / 2)
  const bottom = nonBackgroundRows(raised, raised.height / 2, raised.height)
  expect(top).toBeGreaterThan(bottom)
  expect(top / (raised.width * raised.height)).toBeGreaterThan(0.02)
})
