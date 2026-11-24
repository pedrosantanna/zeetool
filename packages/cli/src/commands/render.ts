import fsp from 'node:fs/promises'
import path from 'node:path'
import {
  applyExportMode,
  exportModeProblems,
  exportModeToQuery,
  getRenderPreset,
  getVideoPreset,
  renderFileName,
  RENDER_PRESETS,
  VIDEO_PRESETS,
  videoFileName,
} from '@zee-tool/engine'
import type { ExportMode, VideoPreset, WorkspaceIndex, WorkspacePaths } from '@zee-tool/engine'
import { ChromiumNotFoundError, findFreePort, launchChromium } from '../headless/browser.js'
import { buildIndex, resolveWorkspace } from '../workspace/paths.js'
import { runDev } from './dev.js'

export { ChromiumNotFoundError }

/** Mirrors the engine's CameraPreset names (the engine stage entry cannot be imported in Node). */
export const CAMERA_NAMES = ['front', 'back', 'left', 'right', 'top', 'bottom', 'iso'] as const
export type CameraPresetName = (typeof CAMERA_NAMES)[number]

/** A problem with the command's input; the CLI exits with code 2. */
export class RenderUsageError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'RenderUsageError'
  }
}

export const BROWSER_NAMES = ['chromium', 'chrome'] as const
export type BrowserName = (typeof BROWSER_NAMES)[number]

export interface RenderOptions {
  cwd: string
  workspace?: string
  target: string
  preset: string
  out?: string
  camera?: CameraPresetName
  software?: boolean
  chromiumPath?: string
  /** Treat the target as a scene. */
  scene?: boolean
  /** Image presets: seconds into the scene timeline, or into an object's entry/idle motion. */
  time?: number
  /** Video and GIF presets: duration, orbit (turntable), fps, quality, proportion, transparency. */
  mode?: ExportMode
  browser?: BrowserName
  /** Receives stderr-style progress lines for videos. */
  log?: (line: string) => void
}

export interface RenderOutcome {
  file: string
  width: number
  height: number
  frames?: number
  /** Per-instance problems from the scene (`<instance id>: <error>`); the render was still produced. */
  warnings: string[]
}

type ZeeRenderState =
  | { status: 'pending' }
  | { status: 'done'; chunks: number; mime: string; width: number; height: number; frames?: number; warnings?: string[] }
  | { status: 'error'; message: string }

export type TargetKind = 'object' | 'scene'
export interface ResolvedTarget {
  kind: TargetKind
  id: string
  path: string
}

export function presetIdList(): string {
  return `${RENDER_PRESETS.map((p) => p.id).join(', ')}; video and GIF: ${VIDEO_PRESETS.map((p) => p.id).join(', ')}`
}

export function parseRenderTime(text: string): number {
  const n = text.trim() === '' ? NaN : Number(text)
  if (!Number.isFinite(n) || n < 0) throw new RenderUsageError(`Invalid --time "${text}": expected seconds >= 0`)
  return n
}

/** Resolves an object or scene id, a path relative to the workspace root, or a path relative to `cwd`. */
export function resolveTarget(
  ws: WorkspacePaths,
  index: WorkspaceIndex,
  target: string,
  cwd: string = process.cwd(),
  sceneOnly = false,
): ResolvedTarget {
  const candidates = [path.resolve(ws.root, target), path.resolve(cwd, target)].map((abs) =>
    path.relative(ws.root, abs).split(path.sep).join('/'),
  )
  const find = <T extends { id: string | null; path: string; error: string | null }>(list: T[]) =>
    list.find((e) => e.id === target) ?? list.find((e) => candidates.includes(e.path))
  const object = sceneOnly ? undefined : find(index.objects)
  const scene = object ? undefined : find(index.scenes ?? [])
  const entry = object ?? scene
  if (!entry) throw new RenderUsageError(`No ${sceneOnly ? 'scene' : 'object'} "${target}" in the workspace`)
  if (entry.error !== null) throw new RenderUsageError(`${entry.path}: ${entry.error}`)
  return { kind: object ? 'object' : 'scene', id: entry.id!, path: entry.path }
}

/** Resolves an object id or path to the index path (objects only, scenes are found by `resolveTarget`). */
export function resolveRenderTarget(
  ws: WorkspacePaths,
  index: WorkspaceIndex,
  target: string,
  cwd: string = process.cwd(),
): string {
  return resolveTarget(ws, index, target, cwd).path
}

/** Chrome could not be launched during the automatic H.264 fallback. */
class ChromeLaunchError extends Error {}

const CODEC_MESSAGE = /This browser cannot encode/

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

interface AttemptInput {
  url: string
  browserName: BrowserName
  opts: RenderOptions
  isVideo: boolean
}

async function renderAttempt(input: AttemptInput): Promise<{ bytes: Buffer; state: Extract<ZeeRenderState, { status: 'done' }> }> {
  const { opts, isVideo } = input
  const useChrome = input.browserName === 'chrome'
  let browser: Awaited<ReturnType<typeof launchChromium>>
  try {
    browser = await launchChromium({
      chromiumPath: opts.chromiumPath,
      software: opts.software,
      channel: useChrome ? 'chrome' : undefined,
    })
  } catch (err) {
    if (useChrome && opts.browser !== 'chrome') throw new ChromeLaunchError(err instanceof Error ? err.message : String(err))
    throw err
  }
  try {
    const page = await browser.newPage()
    await page.goto(input.url)
    const deadline = Date.now() + (isVideo ? 30 * 60_000 : 60_000)
    let lastPrint = 0
    let lastDone = -1
    type Snapshot = { state?: ZeeRenderState; progress?: { done: number; total: number } }
    for (;;) {
      const snap = (await page.evaluate(() => {
        const g = globalThis as unknown as {
          __zeeRender?: unknown
          __zeeRenderProgress?: { done: number; total: number }
        }
        return { state: g.__zeeRender, progress: g.__zeeRenderProgress }
      })) as Snapshot
      const { state, progress } = snap
      if (isVideo && progress && progress.done !== lastDone && Date.now() - lastPrint >= 250) {
        lastDone = progress.done
        lastPrint = Date.now()
        opts.log?.(`Rendering frame ${progress.done}/${progress.total}`)
      }
      if (state?.status === 'error') throw new Error(state.message)
      if (state?.status === 'done') {
        const parts: Buffer[] = []
        for (let i = 0; i < state.chunks; i++) {
          const chunk = await page.evaluate(
            (n) => (globalThis as unknown as { __zeeRenderChunks: string[] }).__zeeRenderChunks[n]!,
            i,
          )
          parts.push(Buffer.from(chunk, 'base64'))
        }
        return { bytes: Buffer.concat(parts), state }
      }
      if (Date.now() > deadline) throw new Error('Render did not finish')
      await sleep(isVideo ? 100 : 50)
    }
  } finally {
    await browser.close().catch(() => {})
  }
}

export async function runRender(opts: RenderOptions): Promise<RenderOutcome> {
  const imagePreset = getRenderPreset(opts.preset)
  const videoPreset: VideoPreset | undefined = imagePreset ? undefined : getVideoPreset(opts.preset)
  if (!imagePreset && !videoPreset) {
    throw new RenderUsageError(`Unknown preset "${opts.preset}". Valid presets: ${presetIdList()}`)
  }
  if (opts.camera !== undefined && !CAMERA_NAMES.includes(opts.camera)) {
    throw new RenderUsageError(`Unknown camera "${opts.camera}". Valid cameras: ${CAMERA_NAMES.join(', ')}`)
  }
  const browserName = opts.browser ?? 'chromium'
  if (!BROWSER_NAMES.includes(browserName)) {
    throw new RenderUsageError(`Unknown browser "${browserName}". Valid browsers: ${BROWSER_NAMES.join(', ')}`)
  }
  if (opts.time !== undefined && (!Number.isFinite(opts.time) || opts.time < 0)) {
    throw new RenderUsageError(`Invalid --time "${opts.time}": expected seconds >= 0`)
  }
  const ws = resolveWorkspace(opts.cwd, opts.workspace)
  const index = await buildIndex(ws)
  const mode = opts.mode ?? {}
  const hasMode = Object.values(mode).some((v) => v !== undefined)
  if (hasMode && !videoPreset) throw new RenderUsageError('--duration, --orbit, --fps, --quality, --proportion and --transparent need a video or GIF preset')
  if (videoPreset) {
    const problems = exportModeProblems(videoPreset, mode)
    if (problems.length > 0) throw new RenderUsageError(problems.join('; '))
    applyExportMode(videoPreset, mode)
  }
  if (opts.time !== undefined && videoPreset) throw new RenderUsageError('--time only applies to image presets')
  const target = resolveTarget(ws, index, opts.target, opts.cwd, opts.scene === true)
  const fileName = videoPreset
    ? videoFileName(target.id, videoPreset.id, videoPreset.container)
    : renderFileName(target.id, imagePreset!.id, imagePreset!.format)
  const out = opts.out ? path.resolve(opts.cwd, opts.out) : path.join(ws.renders, fileName)

  const port = await findFreePort()
  const dev = await runDev({ cwd: opts.cwd, workspace: opts.workspace, port, open: false })
  try {
    const query = new URLSearchParams({ render: target.path, preset: (imagePreset ?? videoPreset!).id })
    if (opts.camera) query.set('camera', opts.camera)
    if (opts.time !== undefined) query.set('time', String(opts.time))
    if (videoPreset) for (const [k, v] of Object.entries(exportModeToQuery(mode))) query.set(k, v)
    const url = `${dev.url.replace(/\/$/, '')}/?${query.toString()}`
    const isVideo = videoPreset !== undefined
    let result
    try {
      result = await renderAttempt({ url, browserName, opts, isVideo })
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      if (!(browserName === 'chromium' && videoPreset?.codec === 'avc' && CODEC_MESSAGE.test(message))) throw err
      // The bundled Chromium has no H.264 encoder; Google Chrome does.
      opts.log?.('Retrying with Google Chrome for H.264')
      try {
        result = await renderAttempt({ url, browserName: 'chrome', opts, isVideo })
      } catch (retryErr) {
        // Chrome not installed or not launchable: the original codec error is the useful one.
        if (retryErr instanceof ChromeLaunchError) throw err
        throw retryErr
      }
    }
    await fsp.mkdir(path.dirname(out), { recursive: true })
    await fsp.writeFile(out, result.bytes)
    return {
      file: out,
      width: result.state.width,
      height: result.state.height,
      frames: result.state.frames,
      warnings: result.state.warnings ?? [],
    }
  } finally {
    await dev.close().catch(() => {})
  }
}
