import { expect, test } from '@playwright/test'
import {
  blurInputs,
  createWorkspace,
  openFromInventory,
  primitiveObject,
  readObject,
  removeWorkspace,
  setTransformField,
  startDev,
  writeObject,
  type DevServer,
  type Workspace,
} from './helpers/workspace'

// Review Focus 5: undo after an agent changed the same file must not overwrite the agent's edit.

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

test('undo restores an edit, and is skipped with a notice when the file changed outside the app', async ({ page }) => {
  const heroPath = await writeObject(ws, 'hero', primitiveObject('hero', 'Hero', 'box'))
  await page.goto(server.url)
  await openFromInventory(page, 'Hero')
  const posX = page.getByTestId('transform-position-x')

  await setTransformField(page, 'position-x', 2)
  await expect.poll(async () => (await readObject(ws, heroPath)).transform.position[0], { timeout: 2_000 }).toBe(2)

  await blurInputs(page)
  await page.keyboard.press('ControlOrMeta+z')
  await expect.poll(async () => (await readObject(ws, heroPath)).transform.position[0], { timeout: 2_000 }).toBe(0)
  await expect(posX).toHaveValue('0')

  await setTransformField(page, 'position-x', 3)
  await expect.poll(async () => (await readObject(ws, heroPath)).transform.position[0], { timeout: 2_000 }).toBe(3)

  // The agent edits the same file.
  const current = await readObject(ws, heroPath)
  await writeObject(ws, 'hero', { ...current, transform: { ...current.transform, position: [7, 0, 0] } })
  await expect(posX).toHaveValue('7', { timeout: 3_000 })

  await blurInputs(page)
  await page.keyboard.press('ControlOrMeta+z')
  await expect(page.getByTestId('history-notice')).toContainText('changed outside Zee Tool')
  await page.waitForTimeout(500)
  expect((await readObject(ws, heroPath)).transform.position[0]).toBe(7)
  await expect(posX).toHaveValue('7')
})
