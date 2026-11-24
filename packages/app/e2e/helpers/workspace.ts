import { spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { expect, type Locator, type Page } from '@playwright/test'
import { PNG } from 'pngjs'
// The app package must not depend on the cli package, so the cli is imported from its built output by relative path.
// `pretest:e2e` builds engine, cli and the app's node bundle first.
import { runDev, runInit } from '../../../cli/dist/index.js'
import {
  defaultObjectFile,
  serializeObjectFile,
  type MaterialSpec,
  type MeshOp,
  type ObjectFile,
} from '../../../engine/dist/index.js'

type PrimitiveKind = Extract<ObjectFile['mesh'], { kind: 'primitive' }>['primitive']

const FIXTURE_GLB = path.resolve(import.meta.dirname, '../../../engine/test/fixtures/cube.glb')
const REPO_ROOT = path.resolve(import.meta.dirname, '../../../..')
const CLI_BIN = path.join(REPO_ROOT, 'packages/cli/bin/zee-tool.mjs')
/** Example content shipped with the repo (`examples/zee/`). */
export const EXAMPLES = path.join(REPO_ROOT, 'examples/zee')

/** Stage background (#1e1e1e). */
const BG = 30
const BG_TOLERANCE = 8

export interface Workspace {
  /** temp folder that holds zee/ */
  tmp: string
  /** absolute path of the zee/ folder */
  root: string
  objects: string
}

export interface DevServer {
  url: string
  close(): Promise<void>
}

export async function createWorkspace(): Promise<Workspace> {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'zee-e2e-'))
  const paths = await runInit({ cwd: tmp })
  return { tmp, root: paths.root, objects: paths.objects }
}

export async function removeWorkspace(ws: Workspace): Promise<void> {
  await fs.rm(ws.tmp, { recursive: true, force: true })
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer()
    srv.unref()
    srv.on('error', reject)
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address() as net.AddressInfo
      srv.close(() => resolve(port))
    })
  })
}

export async function startDev(ws: Workspace): Promise<DevServer> {
  return runDev({ cwd: ws.tmp, port: await freePort() })
}

/** Writes `objects/<id>.object.json` with the engine's serializer; returns the workspace-relative path. */
export async function writeObject(ws: Workspace, id: string, file: ObjectFile): Promise<string> {
  await fs.writeFile(path.join(ws.objects, `${id}.object.json`), serializeObjectFile(file))
  return `objects/${id}.object.json`
}

export function glbObject(id: string, name: string, src: string): ObjectFile {
  return defaultObjectFile(id, name, { kind: 'glb', src })
}

export function primitiveObject(id: string, name: string, primitive: PrimitiveKind, materials: MaterialSpec[] = []): ObjectFile {
  return { ...defaultObjectFile(id, name, { kind: 'primitive', primitive }), materials }
}

export function proceduralObject(id: string, name: string, root: MeshOp, materials: MaterialSpec[] = []): ObjectFile {
  return { ...defaultObjectFile(id, name, { kind: 'procedural', root }), materials }
}

/** Writes any JSON (for example an older schema version) to `objects/<id>.object.json`, bypassing the serializer. */
export async function writeRawObject(ws: Workspace, id: string, json: unknown): Promise<string> {
  await fs.writeFile(path.join(ws.objects, `${id}.object.json`), JSON.stringify(json, null, 2) + '\n')
  return `objects/${id}.object.json`
}

/** Writes `shaders/<name>` (a `*.tsl.js` module); returns the path relative to an object file. */
export async function writeShader(ws: Workspace, name: string, source: string): Promise<string> {
  await fs.mkdir(path.join(ws.root, 'shaders'), { recursive: true })
  await fs.writeFile(path.join(ws.root, 'shaders', name), source)
  return `../shaders/${name}`
}

/** Reads a file from the repo's example workspace, e.g. `shaders/stripes.tsl.js`. */
export async function readExample(rel: string): Promise<string> {
  return fs.readFile(path.join(EXAMPLES, rel), 'utf8')
}

export interface CliResult {
  code: number | null
  stdout: string
  stderr: string
}

/** Runs `node packages/cli/bin/zee-tool.mjs <args>` in `cwd` with the test's environment (ZEE_CHROMIUM_PATH included). */
export function runCli(args: string[], cwd: string, timeoutMs = 90_000): Promise<CliResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [CLI_BIN, ...args], { cwd, env: process.env, stdio: ['ignore', 'pipe', 'pipe'] })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (d: Buffer) => (stdout += d.toString()))
    child.stderr.on('data', (d: Buffer) => (stderr += d.toString()))
    const timer = setTimeout(() => {
      child.kill('SIGKILL')
      reject(new Error(`zee-tool ${args.join(' ')} timed out after ${timeoutMs} ms\n${stdout}\n${stderr}`))
    }, timeoutMs)
    child.on('error', (err) => {
      clearTimeout(timer)
      reject(err)
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      resolve({ code, stdout, stderr })
    })
  })
}

/** Decodes a PNG from a workspace-relative path, e.g. `renders/hero-instagram-post.png`. */
export async function readWorkspacePng(ws: Workspace, rel: string): Promise<PNG> {
  return PNG.sync.read(await fs.readFile(path.join(ws.root, rel)))
}

/** Clicks the inventory row named exactly `name`, waits for its tab to be active and for a frame to land. */
export async function openFromInventory(page: Page, name: string): Promise<void> {
  const row = page.getByTestId('inventory-row').and(page.getByRole('button', { name, exact: true }))
  await expect(row).toBeVisible({ timeout: 5_000 })
  await row.click()
  await expect(page.getByTestId('tab').filter({ hasText: name })).toHaveAttribute('data-active', 'true')
  await waitForViewportReady(page)
}

/** Moves focus off any input so document shortcuts (undo, camera presets) reach the app. */
export async function blurInputs(page: Page): Promise<void> {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
}

/** Sets a transform field (e.g. `position-x`) by typing and Enter, then blurs it. */
export async function setTransformField(page: Page, field: string, value: number): Promise<void> {
  const input = page.getByTestId(`transform-${field}`)
  await input.fill(String(value))
  await input.press('Enter')
  await blurInputs(page)
}

/** Polls the viewport until it differs from `reference` by more than `minRatio` (a material swap compiles asynchronously). */
export async function expectViewportChangedFrom(page: Page, reference: PNG, minRatio = 0.01): Promise<PNG> {
  let last = reference
  await expect
    .poll(
      async () => {
        last = await screenshotPixels(page.getByTestId('viewport-canvas'))
        return diffRatio(reference, last)
      },
      { timeout: 10_000 },
    )
    .toBeGreaterThan(minRatio)
  return last
}

/** Polls until the viewport shows more than 5 % non-background pixels. */
export async function expectViewportRenderedSoon(page: Page): Promise<void> {
  await expect
    .poll(async () => nonBackgroundRatio(await screenshotPixels(page.getByTestId('viewport-canvas'))), { timeout: 10_000 })
    .toBeGreaterThan(0.05)
}

/** Number of non-background pixels in rows [y0, y1). */
export function nonBackgroundRows(png: PNG, y0: number, y1: number): number {
  const { data, width } = png
  let count = 0
  for (let y = y0; y < y1; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      if (
        Math.abs(data[i]! - BG) > BG_TOLERANCE ||
        Math.abs(data[i + 1]! - BG) > BG_TOLERANCE ||
        Math.abs(data[i + 2]! - BG) > BG_TOLERANCE
      ) {
        count++
      }
    }
  }
  return count
}

/** Copies the 1×1×1 cube fixture to `objects/<name>`. */
export async function copyFixtureGlb(ws: Workspace, name: string): Promise<void> {
  await fs.copyFile(FIXTURE_GLB, path.join(ws.objects, name))
}

/** Preset of the first material, or undefined for `[]` or a custom module. */
export function materialPreset(file: ObjectFile): string | undefined {
  const m = file.materials[0]
  return m && 'preset' in m ? m.preset : undefined
}

/** Reads and parses a workspace-relative file, e.g. `objects/hero.object.json`. */
export async function readObject(ws: Workspace, rel: string): Promise<ObjectFile> {
  return JSON.parse(await fs.readFile(path.join(ws.root, rel), 'utf8')) as ObjectFile
}

/** Waits for the status badge to report a frame rate, then for a frame to land. */
export async function waitForViewportReady(page: Page): Promise<void> {
  await expect(page.getByTestId('status-badge')).toHaveText(/\d+ fps/)
  await page.waitForTimeout(300)
}

export async function screenshotPixels(locator: Locator): Promise<PNG> {
  return PNG.sync.read(await locator.screenshot())
}

/** Fraction of pixels whose any channel differs from the stage background by more than the tolerance. */
export function nonBackgroundRatio(png: PNG): number {
  const { data, width, height } = png
  let count = 0
  for (let i = 0; i < data.length; i += 4) {
    if (
      Math.abs(data[i]! - BG) > BG_TOLERANCE ||
      Math.abs(data[i + 1]! - BG) > BG_TOLERANCE ||
      Math.abs(data[i + 2]! - BG) > BG_TOLERANCE
    ) {
      count++
    }
  }
  return count / (width * height)
}

/** Fraction of pixels that differ (any channel, beyond the tolerance) between two screenshots of the same size. */
export function diffRatio(a: PNG, b: PNG): number {
  expect(b.width).toBe(a.width)
  expect(b.height).toBe(a.height)
  let count = 0
  for (let i = 0; i < a.data.length; i += 4) {
    if (
      Math.abs(a.data[i]! - b.data[i]!) > BG_TOLERANCE ||
      Math.abs(a.data[i + 1]! - b.data[i + 1]!) > BG_TOLERANCE ||
      Math.abs(a.data[i + 2]! - b.data[i + 2]!) > BG_TOLERANCE
    ) {
      count++
    }
  }
  return count / (a.width * a.height)
}

/** Asserts the active viewport canvas shows more than 5 % non-background pixels; returns the decoded screenshot. */
export async function expectViewportRendered(page: Page): Promise<PNG> {
  const png = await screenshotPixels(page.getByTestId('viewport-canvas'))
  expect(nonBackgroundRatio(png)).toBeGreaterThan(0.05)
  return png
}
