import fs from 'node:fs/promises'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { expect, type Locator, type Page } from '@playwright/test'
import { PNG } from 'pngjs'
// The app package must not depend on the cli package, so the cli is imported from its built output by relative path.
// `pretest:e2e` builds engine, cli and the app's node bundle first.
import { runDev, runInit } from '../../../cli/dist/index.js'
import { defaultObjectFile, serializeObjectFile, type ObjectFile } from '../../../engine/dist/index.js'

const FIXTURE_GLB = path.resolve(import.meta.dirname, '../../../engine/test/fixtures/cube.glb')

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

/** Copies the 1×1×1 cube fixture to `objects/<name>`. */
export async function copyFixtureGlb(ws: Workspace, name: string): Promise<void> {
  await fs.copyFile(FIXTURE_GLB, path.join(ws.objects, name))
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
