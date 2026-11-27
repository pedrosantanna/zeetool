import { chromium, expect, test } from '@playwright/test'
import {
  createWorkspace,
  expectViewportRendered,
  removeWorkspace,
  startDev,
  waitForViewportReady,
  type DevServer,
  type Workspace,
} from './helpers/workspace'

// Real WebGPU backend. The default suite runs on SwiftShader / WebGL2, so this one needs a Chromium with a GPU:
// set ZEE_WEBGPU_CHROMIUM to a full (non headless-shell) Chrome or Chrome for Testing binary, e.g.
//   "$HOME/Library/Caches/ms-playwright/chromium-<n>/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"
// Skipped when it is unset.
const WEBGPU_CHROMIUM = process.env.ZEE_WEBGPU_CHROMIUM

test.skip(!WEBGPU_CHROMIUM, 'ZEE_WEBGPU_CHROMIUM is not set')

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

test('the Stage runs on the WebGPU backend and renders', async () => {
  const browser = await chromium.launch({
    executablePath: WEBGPU_CHROMIUM,
    headless: true,
    args: ['--enable-unsafe-webgpu', '--ignore-gpu-blocklist'],
  })
  try {
    const page = await browser.newPage()
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(server.url)
    await page.getByTestId('inventory-row').filter({ hasText: 'Sample Cube' }).click()
    await expect(page.getByTestId('tab').filter({ hasText: 'Sample Cube' })).toHaveAttribute('data-active', 'true')
    // The first WebGPU frame compiles the pipelines (and Vite may still be optimising dependencies): allow it.
    await expect(page.getByTestId('status-badge')).toHaveText(/\d+ fps/, { timeout: 30_000 })
    await waitForViewportReady(page)
    await expect(page.getByTestId('status-badge')).toContainText('webgpu')
    await expectViewportRendered(page)
    expect(errors).toEqual([])
  } finally {
    await browser.close()
  }
})
