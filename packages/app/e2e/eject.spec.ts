import fs from 'node:fs/promises'
import path from 'node:path'
import { expect, test } from './helpers/test'
import { createWorkspace, removeWorkspace, runCli, type Workspace } from './helpers/workspace'

// Phase 5 RF4: `zee-tool eject` copies the app into zee/app/ once; a second run refuses without --force
// (exit 2) and leaves the user's edits alone; --force replaces it.

let ws: Workspace

test.beforeEach(async () => {
  ws = await createWorkspace()
})

test.afterEach(async () => {
  await removeWorkspace(ws)
})

const exists = (p: string) =>
  fs.stat(p).then(
    () => true,
    () => false,
  )

test('eject creates zee/app/ and refuses a second time without --force', async () => {
  const app = path.join(ws.root, 'app')
  const first = await runCli(['eject'], ws.tmp)
  expect(first.code, `stdout:\n${first.stdout}\nstderr:\n${first.stderr}`).toBe(0)
  for (const f of ['package.json', 'vite.config.ts', 'tsconfig.json', 'index.html', 'EJECTED.md', 'src/App.tsx', 'src/main.tsx']) {
    expect(await exists(path.join(app, f)), f).toBe(true)
  }
  // Tests, build output and dependencies are not copied.
  for (const f of ['node_modules', 'e2e', 'test', 'dist', 'playwright.config.ts']) expect(await exists(path.join(app, f)), f).toBe(false)
  const pkg = JSON.parse(await fs.readFile(path.join(app, 'package.json'), 'utf8')) as {
    private?: boolean
    scripts?: Record<string, string>
    dependencies?: Record<string, string>
  }
  expect(pkg.private).toBe(true)
  expect(pkg.scripts?.dev).toBeTruthy()
  expect(pkg.dependencies?.['@zee-tool/engine']).toBeTruthy()
  // The ejected tsconfig stands alone (the packaged one extends the monorepo base).
  expect(await fs.readFile(path.join(app, 'tsconfig.json'), 'utf8')).not.toContain('tsconfig.base.json')

  // A local edit, then a second eject: refused with exit 2, the edit survives.
  const marker = path.join(app, 'src', 'App.tsx')
  await fs.appendFile(marker, '\n// my edit\n')
  const second = await runCli(['eject'], ws.tmp)
  expect(second.code).toBe(2)
  expect(`${second.stdout}\n${second.stderr}`).toMatch(/--force/)
  expect(await fs.readFile(marker, 'utf8')).toContain('// my edit')

  // --force replaces it.
  const forced = await runCli(['eject', '--force'], ws.tmp)
  expect(forced.code, `stdout:\n${forced.stdout}\nstderr:\n${forced.stderr}`).toBe(0)
  expect(await fs.readFile(marker, 'utf8')).not.toContain('// my edit')
})
