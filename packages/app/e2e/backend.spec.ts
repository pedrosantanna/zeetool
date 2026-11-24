import { chromium, expect, test, type Page } from '@playwright/test'
import { CHROMIUM_ARGS } from './helpers/chromium'
import {
  createWorkspace,
  expectViewportRendered,
  removeWorkspace,
  startDev,
  waitForViewportReady,
  type DevServer,
  type Workspace,
} from './helpers/workspace'

/**
 * Chromium flag that turns WebGPU off, forcing the WebGL2 fallback. In Chromium 145 (headless shell and full build) it
 * does not remove `navigator.gpu`: `requestAdapter()` resolves to null instead. `--disable-webgpu`,
 * `--disable-blink-features=WebGPU` and `--disable-features=WebGPUService` behave the same; no flag removes the API.
 */
const DISABLE_WEBGPU = '--disable-features=WebGPU'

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

async function openSampleCube(page: Page): Promise<void> {
  await page.goto(server.url)
  await page.getByTestId('inventory-row').filter({ hasText: 'Sample Cube' }).click()
  await expect(page.getByTestId('tab').filter({ hasText: 'Sample Cube' })).toHaveAttribute('data-active', 'true')
  await waitForViewportReady(page)
}

test('default Chromium renders on WebGPU or WebGL2', async ({ page }) => {
  await openSampleCube(page)
  await expect(page.getByTestId('status-badge')).toHaveText(/webgpu|webgl2/)
  await expectViewportRendered(page)
})

// With WebGPU off, Chromium still exposes `navigator.gpu` but `requestAdapter()` resolves to null; three then
// falls back to its WebGL2 backend and the badge must say so (createRenderer reads the initialised backend).
test('Chromium without WebGPU falls back to WebGL2', async ({ launchOptions }) => {
  // A separate browser: the flag is a launch argument, so it cannot be set on the shared one.
  const browser = await chromium.launch({ ...launchOptions, args: [...CHROMIUM_ARGS, DISABLE_WEBGPU] })
  try {
    const page = await browser.newPage()
    await openSampleCube(page)
    // Precondition: no usable WebGPU adapter in this browser (checked on the app's secure origin).
    const webgpuUsable = await page.evaluate(async () => {
      const gpu = (navigator as { gpu?: { requestAdapter(): Promise<unknown> } }).gpu
      return gpu ? (await gpu.requestAdapter()) !== null : false
    })
    expect(webgpuUsable).toBe(false)
    await expect(page.getByTestId('status-badge')).toContainText('webgl2')
    await expectViewportRendered(page)
  } finally {
    await browser.close()
  }
})
