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
  defaultSceneFile,
  serializeObjectFile,
  serializeSceneFile,
  type MaterialSpec,
  type MeshOp,
  type ObjectFile,
  type SceneCamera,
  type SceneFile,
  type SceneInstance,
  type Vec3,
} from '../../../engine/dist/index.js'

type PrimitiveKind = Extract<ObjectFile['mesh'], { kind: 'primitive' }>['primitive']

const FIXTURE_GLB = path.resolve(import.meta.dirname, '../../../engine/test/fixtures/cube.glb')
const REPO_ROOT = path.resolve(import.meta.dirname, '../../../..')
const CLI_BIN = path.join(REPO_ROOT, 'packages/cli/bin/zee-tool.mjs')
/** Mini workspace used by the e2e specs (objects, scenes, a shader module, `zee.config.ts`). */
export const FIXTURE_WORKSPACE = path.join(REPO_ROOT, 'packages/app/e2e/fixtures/workspace')
/** @deprecated Use `FIXTURE_WORKSPACE`; kept as an alias for one task. */
export const EXAMPLES = FIXTURE_WORKSPACE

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

/**
 * A character object as the `zee-character` skill writes it: default body (stylized, params at their defaults),
 * procedural rig and the idle loop playing. Mirrors `newCharacterFile` in the app's CharacterPanel.
 */
export function characterObject(id: string, name: string): ObjectFile {
  return {
    ...defaultObjectFile(id, name, {
      kind: 'character',
      style: 'stylized',
      params: { height: 0.5, build: 0.5, genderPresentation: 0, headScale: 0.5, legLength: 0.5, shoulderWidth: 0.5 },
      skin: '#e8b996',
      outfit: '#3b5bdb',
    }),
    rig: { kind: 'procedural' },
    animations: [{ id: 'idle', source: { kind: 'loop', loop: 'idle' }, speed: 1, loop: true }],
    activeAnimation: 'idle',
  }
}

/** Writes `objects/<id>.object.json` with a default character, the way an agent creates one; returns the path. */
export async function writeCharacter(ws: Workspace, id: string, name: string): Promise<string> {
  return writeObject(ws, id, characterObject(id, name))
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

/** Reads a file from the fixture workspace, e.g. `shaders/stripes.tsl.js`. */
export async function readExample(rel: string): Promise<string> {
  return fs.readFile(path.join(FIXTURE_WORKSPACE, rel), 'utf8')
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

// ---------------------------------------------------------------------------------------------
// Phase 2: scenes, timeline, video
// ---------------------------------------------------------------------------------------------

/** A temp folder holding a copy of the fixture workspace (`e2e/fixtures/workspace/` → `<tmp>/zee/`). */
export async function copyFixtureWorkspace(): Promise<Workspace> {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'zee-e2e-'))
  const root = path.join(tmp, 'zee')
  await fs.cp(FIXTURE_WORKSPACE, root, { recursive: true })
  return { tmp, root, objects: path.join(root, 'objects') }
}

/** A scene instance of `objects/<objectId>.object.json` at `position`. */
export function sceneInstance(id: string, objectId: string, position: Vec3 = [0, 0, 0]): SceneInstance {
  return {
    id,
    object: `../objects/${objectId}.object.json`,
    transform: { position, rotation: [0, 0, 0], scale: [1, 1, 1] },
    visible: true,
  }
}

/** Front camera on the origin: X runs left to right on screen, which keeps gizmo and pixel checks simple. */
export const FRONT_CAMERA: SceneCamera = { projection: 'perspective', fov: 40, position: [0, 0, 8], target: [0, 0, 0] }

/** `defaultSceneFile` with `instances`, the front camera and any overrides. */
export function sceneFile(id: string, name: string, instances: SceneInstance[], patch: Partial<SceneFile> = {}): SceneFile {
  return { ...defaultSceneFile(id, name), camera: FRONT_CAMERA, instances, ...patch }
}

/** Writes `scenes/<id>.scene.json` with the engine's serializer; returns the workspace-relative path. */
export async function writeScene(ws: Workspace, id: string, file: SceneFile): Promise<string> {
  await fs.mkdir(path.join(ws.root, 'scenes'), { recursive: true })
  await fs.writeFile(path.join(ws.root, 'scenes', `${id}.scene.json`), serializeSceneFile(file))
  return `scenes/${id}.scene.json`
}

/** Writes an empty `defaultSceneFile` to `scenes/<id>.scene.json`, the way an agent creates a scene; returns the path. */
export async function writeEmptyScene(ws: Workspace, id: string, name: string): Promise<string> {
  return writeScene(ws, id, defaultSceneFile(id, name))
}

export async function readScene(ws: Workspace, rel: string): Promise<SceneFile> {
  return JSON.parse(await fs.readFile(path.join(ws.root, rel), 'utf8')) as SceneFile
}

/** Clicks the Scenes row named exactly `name`, waits for its tab to be active and for a frame to land. */
export async function openSceneFromInventory(page: Page, name: string): Promise<void> {
  const row = page.getByTestId('inventory-scene-row').and(page.getByRole('button', { name: new RegExp(`^${name}\\b`) }))
  await expect(row).toBeVisible({ timeout: 5_000 })
  await row.click()
  await expect(page.getByTestId('tab').filter({ hasText: name })).toHaveAttribute('data-active', 'true')
  await expect(page.getByTestId('scene-viewport')).toBeVisible()
  await waitForViewportReady(page)
}

/** Waits for a Library row (object or scene) at workspace path `rel` to appear without a reload. */
export async function expectLibraryRow(page: Page, rel: string): Promise<void> {
  await expect(page.locator(`[data-testid="inventory-row"][data-path="${rel}"], [data-testid="inventory-scene-row"][data-path="${rel}"]`)).toBeVisible({
    timeout: 10_000,
  })
}

/** Clicks the "Add to scene" `+` of the object row named `name` (the button only shows on hover). */
export async function addToScene(page: Page, name: string): Promise<void> {
  const button = page.getByRole('button', { name: `Add ${name} to scene`, exact: true })
  await button.locator('..').hover()
  await expect(button).toBeEnabled()
  await button.click()
}

/** Counts PUT requests for one workspace file (the app's saves). */
export function countSaves(page: Page, rel: string): { readonly count: number; reset(): void } {
  const suffix = `/__zee/file/${rel.split('/').map(encodeURIComponent).join('/')}`
  let count = 0
  page.on('request', (r) => {
    if (r.method() === 'PUT' && new URL(r.url()).pathname === suffix) count++
  })
  return {
    get count() {
      return count
    },
    reset() {
      count = 0
    },
  }
}

type V = [number, number, number]
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm = (a: V): V => {
  const l = Math.hypot(a[0], a[1], a[2])
  return [a[0] / l, a[1] / l, a[2] / l]
}

/** Page coordinates of a world point seen by a perspective scene camera in the active viewport canvas. */
export async function projectToPage(page: Page, camera: SceneCamera, point: Vec3): Promise<{ x: number; y: number }> {
  const box = await page.getByTestId('viewport-canvas').boundingBox()
  if (!box) throw new Error('viewport canvas is not visible')
  const forward = norm(sub(camera.target, camera.position))
  const right = norm(cross(forward, [0, 1, 0]))
  const up = cross(right, forward)
  const d = sub(point, camera.position)
  const depth = dot(d, forward)
  const t = Math.tan(((camera.fov / 2) * Math.PI) / 180)
  const ndcX = dot(d, right) / (depth * t * (box.width / box.height))
  const ndcY = dot(d, up) / (depth * t)
  return { x: box.x + ((ndcX + 1) / 2) * box.width, y: box.y + ((1 - ndcY) / 2) * box.height }
}

/**
 * A point on the translate gizmo's X arrow for an instance at `center`, and the screen direction of +X.
 * TransformControls scales the gizmo to `distance × min(1.9 tan(fov/2), 7) / 4` world units per unit;
 * its X picker spans ±0.6 units, so 0.45 units out hits the arrow and misses the plane handles.
 */
export async function gizmoXHandle(
  page: Page,
  camera: SceneCamera,
  center: Vec3,
): Promise<{ x: number; y: number; dx: number; dy: number }> {
  const distance = Math.hypot(...sub(center, camera.position))
  const unit = (distance * Math.min(1.9 * Math.tan(((camera.fov / 2) * Math.PI) / 180), 7)) / 4
  const handle = await projectToPage(page, camera, [center[0] + 0.45 * unit, center[1], center[2]])
  const origin = await projectToPage(page, camera, center)
  const l = Math.hypot(handle.x - origin.x, handle.y - origin.y)
  return { x: handle.x, y: handle.y, dx: (handle.x - origin.x) / l, dy: (handle.y - origin.y) / l }
}

/** Presses on the gizmo's X arrow and drags it `px` pixels along +X on screen, in steps; `between` runs mid-drag. */
export async function dragGizmoX(
  page: Page,
  camera: SceneCamera,
  center: Vec3,
  px: number,
  between?: () => Promise<void>,
): Promise<void> {
  const h = await gizmoXHandle(page, camera, center)
  await page.mouse.move(h.x, h.y)
  await page.mouse.down()
  await page.mouse.move(h.x + (h.dx * px) / 2, h.y + (h.dy * px) / 2, { steps: 8 })
  if (between) await between()
  await page.mouse.move(h.x + h.dx * px, h.y + h.dy * px, { steps: 8 })
  await page.mouse.up()
}

/** Number of frames in a GIF: walks the block structure and counts image descriptors (0x2C). */
export function gifFrameCount(buf: Buffer): number {
  if (buf.toString('latin1', 0, 6) !== 'GIF89a' && buf.toString('latin1', 0, 6) !== 'GIF87a') throw new Error('not a GIF')
  let i = 13
  const flags = buf[10]!
  if (flags & 0x80) i += 3 * (1 << ((flags & 0x07) + 1))
  const skipSubBlocks = () => {
    while (buf[i] !== 0) i += buf[i]! + 1
    i++
  }
  let frames = 0
  while (i < buf.length) {
    const b = buf[i]!
    if (b === 0x3b) return frames
    if (b === 0x21) {
      i += 2 // introducer + label
      skipSubBlocks()
    } else if (b === 0x2c) {
      frames++
      const local = buf[i + 9]!
      i += 10
      if (local & 0x80) i += 3 * (1 << ((local & 0x07) + 1))
      i++ // LZW minimum code size
      skipSubBlocks()
    } else {
      throw new Error(`unexpected GIF block 0x${b.toString(16)} at ${i}`)
    }
  }
  throw new Error('GIF has no trailer')
}

export async function readWorkspaceFile(ws: Workspace, rel: string): Promise<Buffer> {
  return fs.readFile(path.join(ws.root, rel))
}

/** Opens the Render dialog on the active scene tab in `mode` (`image`, `video` or `gif`). */
export async function openRenderMode(page: Page, mode: 'image' | 'video' | 'gif'): Promise<void> {
  await page.getByTestId('render-open').click()
  await page.getByTestId(`render-mode-${mode}`).click()
  await expect(page.getByTestId(`render-mode-${mode}`)).toHaveAttribute('aria-pressed', 'true')
}

/** Picks a preset by label in the Render dialog's preset select. */
export async function pickRenderPreset(page: Page, label: string): Promise<void> {
  await page.getByTestId('render-preset').click()
  await page.getByRole('option', { name: new RegExp(`^${label.replace(/[()/]/g, '\\$&')}`) }).click()
  await expect(page.getByTestId('render-preset')).toContainText(label)
}

/** Saves the finished render to the workspace and returns the saved workspace path. */
export async function saveRender(page: Page): Promise<string> {
  await page.getByTestId('render-save').click()
  const saved = page.getByTestId('render-saved')
  await expect(saved).toBeVisible({ timeout: 15_000 })
  return (await saved.textContent())!.replace(/^Saved to /, '').trim()
}

/** The LZW image data (sub-blocks) of every GIF frame, in order: equal frames encode to equal bytes. */
export function gifFrameData(buf: Buffer): Buffer[] {
  let i = 13
  const flags = buf[10]!
  if (flags & 0x80) i += 3 * (1 << ((flags & 0x07) + 1))
  const subBlocks = (): Buffer => {
    const start = i
    while (buf[i] !== 0) i += buf[i]! + 1
    i++
    return buf.subarray(start, i)
  }
  const frames: Buffer[] = []
  while (i < buf.length) {
    const b = buf[i]!
    if (b === 0x3b) return frames
    if (b === 0x21) {
      i += 2
      subBlocks()
    } else if (b === 0x2c) {
      const local = buf[i + 9]!
      i += 10
      if (local & 0x80) i += 3 * (1 << ((local & 0x07) + 1))
      i++
      frames.push(subBlocks())
    } else {
      throw new Error(`unexpected GIF block 0x${b.toString(16)} at ${i}`)
    }
  }
  throw new Error('GIF has no trailer')
}

/**
 * Shows an inspector tab (Model, Visual, Export) and, with `advanced`, opens its Advanced disclosure (collapsed by
 * default): Model › Advanced holds animations, deformers and the rig; Visual › Advanced the material section and node graph.
 */
export async function showInspector(page: Page, tab: 'Model' | 'Visual' | 'Export', advanced = false): Promise<void> {
  const tabButton = page.getByRole('tab', { name: tab, exact: true })
  if ((await tabButton.getAttribute('aria-selected')) !== 'true') await tabButton.click()
  await expect(tabButton).toHaveAttribute('aria-selected', 'true')
  if (!advanced) return
  const trigger = page.getByRole('tabpanel').getByRole('button', { name: /^Advanced/ })
  if ((await trigger.getAttribute('aria-expanded')) !== 'true') await trigger.click()
  await expect(trigger).toHaveAttribute('aria-expanded', 'true')
}

/** Visual › Advanced: the material section (presets bar, params, node graph button). */
export const showMaterial = (page: Page) => showInspector(page, 'Visual', true)

/** Model › Advanced: animations, deformers, rig. */
export const showAnimations = (page: Page) => showInspector(page, 'Model', true)
