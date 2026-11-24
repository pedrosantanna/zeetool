import fs from 'node:fs/promises'
import path from 'node:path'
import { expect, test } from './helpers/test'
import {
  createWorkspace,
  expectViewportRenderedSoon,
  materialPreset,
  openFromInventory,
  pickRenderPreset,
  primitiveObject,
  readObject,
  readWorkspacePng,
  removeWorkspace,
  saveRender,
  startDev,
  writeObject,
  type DevServer,
  type Workspace,
  showMaterial,
} from './helpers/workspace'

// Phase 5 extension API (zee.config.ts): a valid config adds a workspace render preset and a material
// preset; a config that throws shows `zee.config.ts: <message>` in a banner and the app stays usable (RF3).

let ws: Workspace
let server: DevServer | undefined

test.beforeEach(async () => {
  ws = await createWorkspace()
  await writeObject(ws, 'crate', primitiveObject('crate', 'Crate', 'box', [{ id: 'main', preset: 'pbr', params: {} }]))
  await writeObject(ws, 'ball', primitiveObject('ball', 'Ball', 'sphere', [{ id: 'main', preset: 'toon', params: {} }]))
})

test.afterEach(async () => {
  await server?.close()
  server = undefined
  await removeWorkspace(ws)
})

const VALID = `// A workspace config written by the e2e.
export default {
  presets: {
    materials: [{ id: 'red-clay', label: 'Red clay', base: 'clay', params: { color: '#c0392b' } }],
    render: [{ id: 'banner', label: 'Banner', group: 'social', width: 600, height: 200, format: 'png', transparent: false, supersample: 1 }],
  },
}
`
const THROWING = `throw new Error('config exploded on purpose')
export default {}
`

const writeConfig = (source: string) => fs.writeFile(path.join(ws.root, 'zee.config.ts'), source)

test('a valid zee.config.ts adds a material preset to the bar and a render preset to the dialog', async ({ page }) => {
  test.setTimeout(120_000)
  await writeConfig(VALID)
  server = await startDev(ws)
  await page.goto(server.url)
  await openFromInventory(page, 'Crate')
  await expect(page.getByTestId('config-banner')).toBeHidden()

  // Material preset: after the divider, picking it writes its base preset with its params.
  await showMaterial(page)
  await expect(page.getByTestId('material-presets-divider')).toBeVisible()
  const custom = page.getByTestId('material-preset-custom:red-clay')
  await expect(custom).toHaveText('Red clay')
  await custom.click()
  await expect.poll(async () => (await readObject(ws, 'objects/crate.object.json')).materials).toEqual([
    { id: 'main', preset: 'clay', params: { color: '#c0392b' } },
  ])
  await expect(custom).toHaveAttribute('aria-pressed', 'true')

  // Render preset: listed under Workspace and rendered at its size.
  await page.getByTestId('render-open').click()
  await page.getByTestId('render-preset').click()
  const listbox = page.getByRole('listbox')
  await expect(listbox.getByRole('group').filter({ hasText: 'Workspace' }).getByRole('option', { name: /^Banner/ })).toBeVisible()
  await page.keyboard.press('Escape')
  await pickRenderPreset(page, 'Banner')
  await expect(page.getByTestId('render-width')).toHaveValue('600')
  await expect(page.getByTestId('render-height')).toHaveValue('200')
  await page.getByTestId('render-start').click()
  await expect(page.getByTestId('render-preview')).toBeVisible({ timeout: 60_000 })
  expect(await saveRender(page)).toBe('renders/crate-banner.png')
  const png = await readWorkspacePng(ws, 'renders/crate-banner.png')
  expect([png.width, png.height]).toEqual([600, 200])
})

test('a throwing zee.config.ts shows the banner and the app stays usable (RF3)', async ({ page }) => {
  test.setTimeout(120_000)
  await writeConfig(VALID)
  server = await startDev(ws)
  const pageErrors: string[] = []
  page.on('pageerror', (e) => pageErrors.push(e.message))
  await page.goto(server.url)
  await openFromInventory(page, 'Crate')
  await showMaterial(page)
  await expect(page.getByTestId('material-preset-custom:red-clay')).toBeVisible()

  // Broken while the app runs: the banner names the file and the message; the workspace presets go away.
  await writeConfig(THROWING)
  const banner = page.getByTestId('config-banner')
  await expect(banner).toBeVisible({ timeout: 15_000 })
  await expect(banner).toContainText('zee.config.ts:')
  await expect(banner).toContainText('config exploded on purpose')
  await expect(page.getByTestId('material-preset-custom:red-clay')).toBeHidden()

  // Still usable: open another object, it renders, a built-in preset edit saves.
  await openFromInventory(page, 'Ball')
  await expectViewportRenderedSoon(page)
  await page.getByTestId('material-preset-pbr').click()
  await expect.poll(async () => materialPreset(await readObject(ws, 'objects/ball.object.json'))).toBe('pbr')

  // A fresh load with the broken config shows the banner from the start.
  await page.reload()
  await expect(page.getByTestId('config-banner')).toContainText('zee.config.ts:')
  await openFromInventory(page, 'Crate')
  await expectViewportRenderedSoon(page)

  // Dismiss hides it; fixing the file clears it and brings the presets back.
  await page.getByTestId('config-banner-dismiss').click()
  await expect(page.getByTestId('config-banner')).toBeHidden()
  await writeConfig(VALID)
  await expect(page.getByTestId('material-preset-custom:red-clay')).toBeVisible({ timeout: 15_000 })
  await expect(page.getByTestId('config-banner')).toBeHidden()
  expect(pageErrors).toEqual([])
})
