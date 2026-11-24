import fsp from 'node:fs/promises'
import path from 'node:path'
import { getRenderPreset, renderFileName, RENDER_PRESETS } from '@zee-tool/engine'
import type { WorkspaceIndex, WorkspacePaths } from '@zee-tool/engine'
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

export interface RenderOptions {
  cwd: string
  workspace?: string
  target: string
  preset: string
  out?: string
  camera?: CameraPresetName
  software?: boolean
  chromiumPath?: string
}

export interface RenderOutcome {
  file: string
  width: number
  height: number
}

type ZeeRenderState =
  | { status: 'pending' }
  | { status: 'done'; dataUrl: string; width: number; height: number }
  | { status: 'error'; message: string }

export function presetIdList(): string {
  return RENDER_PRESETS.map((p) => p.id).join(', ')
}

/** Resolves an object id, a path relative to the workspace root, or a path relative to `cwd` to the index path. */
export function resolveRenderTarget(
  ws: WorkspacePaths,
  index: WorkspaceIndex,
  target: string,
  cwd: string = process.cwd(),
): string {
  const byId = index.objects.find((o) => o.id === target)
  const candidates = [path.resolve(ws.root, target), path.resolve(cwd, target)].map((abs) =>
    path.relative(ws.root, abs).split(path.sep).join('/'),
  )
  const entry = byId ?? index.objects.find((o) => candidates.includes(o.path))
  if (!entry) throw new RenderUsageError(`No object "${target}" in the workspace`)
  if (entry.error !== null) throw new RenderUsageError(`${entry.path}: ${entry.error}`)
  return entry.path
}

export async function runRender(opts: RenderOptions): Promise<RenderOutcome> {
  const preset = getRenderPreset(opts.preset)
  if (!preset) throw new RenderUsageError(`Unknown preset "${opts.preset}". Valid presets: ${presetIdList()}`)
  if (opts.camera !== undefined && !CAMERA_NAMES.includes(opts.camera)) {
    throw new RenderUsageError(`Unknown camera "${opts.camera}". Valid cameras: ${CAMERA_NAMES.join(', ')}`)
  }
  const ws = resolveWorkspace(opts.cwd, opts.workspace)
  const index = await buildIndex(ws)
  const objectPath = resolveRenderTarget(ws, index, opts.target, opts.cwd)
  const entry = index.objects.find((o) => o.path === objectPath)!
  const out = opts.out
    ? path.resolve(opts.cwd, opts.out)
    : path.join(ws.renders, renderFileName(entry.id!, preset.id, preset.format))

  const port = await findFreePort()
  const dev = await runDev({ cwd: opts.cwd, workspace: opts.workspace, port, open: false })
  let browser: Awaited<ReturnType<typeof launchChromium>> | undefined
  try {
    browser = await launchChromium({ chromiumPath: opts.chromiumPath, software: opts.software })
    const page = await browser.newPage()
    const query = new URLSearchParams({ render: objectPath, preset: preset.id })
    if (opts.camera) query.set('camera', opts.camera)
    await page.goto(`${dev.url.replace(/\/$/, '')}/?${query.toString()}`)
    await page.waitForFunction(
      () => {
        const s = (globalThis as unknown as { __zeeRender?: { status: string } }).__zeeRender
        return s?.status !== undefined && s.status !== 'pending'
      },
      undefined,
      { timeout: 60_000 },
    )
    const state = (await page.evaluate(
      () => (globalThis as unknown as { __zeeRender?: unknown }).__zeeRender,
    )) as ZeeRenderState
    if (state.status !== 'done') {
      throw new Error(state.status === 'error' ? state.message : 'Render did not finish')
    }
    const base64 = state.dataUrl.slice(state.dataUrl.indexOf(',') + 1)
    await fsp.mkdir(path.dirname(out), { recursive: true })
    await fsp.writeFile(out, Buffer.from(base64, 'base64'))
    return { file: out, width: state.width, height: state.height }
  } finally {
    await browser?.close().catch(() => {})
    await dev.close().catch(() => {})
  }
}
