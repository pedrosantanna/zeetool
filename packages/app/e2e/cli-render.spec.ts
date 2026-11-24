import fs from 'node:fs/promises'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import { createWorkspace, nonBackgroundRatio, readWorkspacePng, removeWorkspace, runCli, type Workspace } from './helpers/workspace'

// `zee-tool render` headless: no dev server or page of ours, the CLI launches its own.

let ws: Workspace

test.beforeEach(async () => {
  ws = await createWorkspace()
})

test.afterEach(async () => {
  await removeWorkspace(ws)
})

test('zee-tool render writes a 1080×1080 PNG for the instagram-post preset', async () => {
  test.setTimeout(120_000)
  const r = await runCli(['render', 'sample-cube', '--preset', 'instagram-post'], ws.tmp)
  expect(r.code, `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`).toBe(0)
  const rel = 'renders/sample-cube-instagram-post.png'
  await expect(fs.stat(path.join(ws.root, rel))).resolves.toBeTruthy()
  const png = await readWorkspacePng(ws, rel)
  expect([png.width, png.height]).toEqual([1080, 1080])
  // The cube is actually drawn, not an empty frame.
  expect(nonBackgroundRatio(png)).toBeGreaterThan(0.02)
})
